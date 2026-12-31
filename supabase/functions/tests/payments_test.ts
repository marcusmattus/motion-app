// Run: npx deno test --allow-all --no-check supabase/functions/tests/
// Loads both functions with Stripe and Clerk's key endpoint faked.
import { exportJWK, generateKeyPair, SignJWT } from 'npm:jose@5.9.6';
import { strict as assert } from 'node:assert';

const ISS = 'https://clerk.test', WEB = 'https://web.test';
Object.entries({ STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_PRICE_MONTHLY: 'price_m', STRIPE_PRICE_ANNUAL: 'price_a',
  STRIPE_PRICE_CAMERA: 'price_c', CLERK_ISSUER: ISS, WEB_ORIGIN: WEB }).forEach(([k, v]) => Deno.env.set(k, v));

const good = await generateKeyPair('RS256'), evil = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(good.publicKey), kid: 'k1', alg: 'RS256' };
let subs: unknown[] = [], session: unknown = {}, calls: { m: string; path: string; body: string }[] = [];
globalThis.fetch = ((input: Request | URL | string, init?: RequestInit) => {
  const u = new URL(input instanceof Request ? input.url : String(input));
  const res = (b: unknown) => Promise.resolve(new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json' } }));
  if (u.origin === ISS) return res({ keys: [jwk] });
  assert.equal(u.hostname, 'api.stripe.com');
  const m = init?.method ?? 'GET';
  calls.push({ m, path: u.pathname, body: decodeURIComponent(String(init?.body ?? '') + u.search) });
  if (u.pathname === '/v1/customers/search') return res({ data: [{ id: 'cus_1' }] });
  if (u.pathname === '/v1/subscriptions' && m === 'GET') return res({ data: subs });
  if (u.pathname === '/v1/subscriptions') return res({ id: 'sub_n', latest_invoice: { payment_intent: null }, pending_setup_intent: { client_secret: 'seti_s' } });
  if (u.pathname === '/v1/ephemeral_keys') return res({ secret: 'ek_1' });
  if (u.pathname === '/v1/checkout/sessions') return res({ url: 'https://checkout.stripe.com/x' });
  if (u.pathname.startsWith('/v1/checkout/sessions/')) return res(session);
  return res({ id: 'ok' });
}) as typeof fetch;

const handlers: ((r: Request) => Promise<Response>)[] = [];
(Deno as unknown as { serve: unknown }).serve = (h: (r: Request) => Promise<Response>) => { handlers.push(h); };
await import('../stripe-checkout/index.ts');
await import('../web-checkout/index.ts');
const [mobile, web] = handlers;
const call = async (h: typeof mobile, body: unknown, token?: string) => {
  calls = [];
  const r = await h(new Request('https://fn.test', { method: 'POST', body: JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {} }));
  return { status: r.status, body: await r.json() };
};
const jwt = (o: { sub?: string; iss?: string; exp?: string; key?: CryptoKey } = {}) =>
  new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject(o.sub ?? 'user_Alice1').setIssuer(o.iss ?? ISS)
    .setIssuedAt().setExpirationTime(o.exp ?? '5m').sign((o.key ?? good.privateKey) as CryptoKey);

Deno.test('mobile rejects missing, forged, expired and foreign tokens before touching Stripe', async () => {
  const bad = [undefined, 'junk', await jwt({ key: evil.privateKey as CryptoKey }), await jwt({ exp: '-1m' }), await jwt({ iss: 'https://other.test' }), await jwt({ sub: "user_x' OR 'a" })];
  for (const t of bad) for (const action of ['status', 'create_subscription']) {
    assert.equal((await call(mobile, { action, plan: 'annual', userId: 'user_Victim' }, t)).status, 401);
    assert.equal(calls.length, 0);
  }
});
Deno.test('mobile uses the token user and ignores userId in the body', async () => {
  subs = [];
  await call(mobile, { action: 'status', userId: 'user_Victim' }, await jwt());
  assert.match(calls[0].body, /user_Alice1/); assert(!calls[0].body.includes('Victim'));
});
Deno.test('trial returns a setupIntent, and is not active until a card is added', async () => {
  subs = [{ id: 'sub_o', status: 'trialing', pending_setup_intent: 'seti_1', items: { data: [] } }];
  assert.equal((await call(mobile, { action: 'status' }, await jwt())).body.active, false);
  const r = await call(mobile, { action: 'create_subscription', plan: 'annual' }, await jwt());
  assert.deepEqual([r.status, r.body.setupIntent, r.body.paymentIntent], [200, 'seti_s', null]);
  assert(calls.some((c) => c.m === 'DELETE' && c.path === '/v1/subscriptions/sub_o'));
});
Deno.test('active subscriber is reported and cannot subscribe twice', async () => {
  subs = [{ id: 's', status: 'trialing', pending_setup_intent: null, current_period_end: 10, items: { data: [{ price: { id: 'price_a' } }] } }];
  assert.deepEqual((await call(mobile, { action: 'status' }, await jwt())).body, { active: true, plan: 'annual', currentPeriodEnd: 10000 });
  assert.equal((await call(mobile, { action: 'create_subscription', plan: 'annual' }, await jwt())).status, 409);
});
Deno.test('web cannot reach the mobile actions', async () => {
  for (const action of ['status', 'create_subscription']) {
    assert.equal((await call(web, { action, userId: 'user_Victim', plan: 'annual' })).status, 400);
    assert.equal(calls.length, 0);
  }
});
Deno.test('web checkout: camera ships, pro has a trial, bad input is refused', async () => {
  assert.equal((await call(web, { action: 'create_checkout_session', product: 'camera' })).status, 200);
  assert.match(calls[0].body, /mode=payment/); assert.match(calls[0].body, /shipping_address_collection/);
  await call(web, { action: 'create_checkout_session', product: 'pro_annual' });
  assert.match(calls[0].body, /price_a/); assert.match(calls[0].body, /trial_period_days/); assert(calls[0].body.includes(WEB));
  for (const product of ['nope', 'constructor']) assert.equal((await call(web, { action: 'create_checkout_session', product })).status, 400);
  assert.equal((await call(web, { action: 'verify_session', sessionId: '../customers' })).status, 400);
  session = { status: 'complete', payment_status: 'unpaid' };
  assert.equal((await call(web, { action: 'verify_session', sessionId: 'cs_1' })).body.paid, false);
});
