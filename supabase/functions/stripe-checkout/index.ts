// supabase/functions/stripe-checkout/index.ts
// Server-side Stripe for the MOBILE paywall. The web app uses `web-checkout`.
//
// Every request must carry a Clerk session token (Authorization: Bearer ...).
// The user id is taken from the verified token, never from the request body:
// an ephemeral key gives access to a customer's saved payment methods.
//
// Actions (POST JSON { action, ... }):
//   - create_subscription { plan, email } -> PaymentSheet params
//   - status {}                           -> { active, plan, currentPeriodEnd }
//
// Deploy:  supabase functions deploy stripe-checkout --no-verify-jwt
//   (the flag only turns off Supabase's own token check, which rejects Clerk
//   tokens; this function verifies the Clerk token itself)
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY, STRIPE_PRICE_ANNUAL,
//          CLERK_ISSUER (Clerk "Frontend API URL", e.g. https://clerk.example.com)

import Stripe from 'npm:stripe@16.2.0';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';

const API_VERSION = '2024-06-20';
const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: API_VERSION,
  httpClient: Stripe.createFetchHttpClient(),
});

const PRICES: Record<string, string | undefined> = {
  monthly: Deno.env.get('STRIPE_PRICE_MONTHLY'),
  annual: Deno.env.get('STRIPE_PRICE_ANNUAL'),
};

const CLERK_ISSUER = (Deno.env.get('CLERK_ISSUER') ?? '').replace(/\/$/, '');
const jwks = CLERK_ISSUER ? createRemoteJWKSet(new URL(`${CLERK_ISSUER}/.well-known/jwks.json`)) : null;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Clerk user id from a verified session token, or null. */
async function verifiedUserId(req: Request): Promise<string | null> {
  const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token || !jwks) return null;
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: CLERK_ISSUER, algorithms: ['RS256'] });
    // The id goes into a Stripe search query, so accept only Clerk's own format.
    return payload.sub && /^user_[A-Za-z0-9]+$/.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

async function findCustomer(userId: string) {
  const found = await stripe.customers.search({ query: `metadata['motion_user_id']:'${userId}'`, limit: 1 });
  return found.data[0] ?? null;
}

/** A trial with a card still to collect has not really started. */
const isActive = (sub: Stripe.Subscription) =>
  ['active', 'past_due'].includes(sub.status) || (sub.status === 'trialing' && !sub.pending_setup_intent);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!jwks) {
    console.error('CLERK_ISSUER is not set');
    return json({ error: 'server not configured' }, 500);
  }
  const userId = await verifiedUserId(req);
  if (!userId) return json({ error: 'sign in required' }, 401);

  try {
    const { action, plan, email } = await req.json();

    if (action === 'create_subscription') {
      const price = Object.hasOwn(PRICES, plan) ? PRICES[plan] : undefined;
      if (!price) return json({ error: 'unknown plan' }, 400);

      const customer = await findCustomer(userId) ?? await stripe.customers.create(
        { email: typeof email === 'string' && email ? email : undefined, metadata: { motion_user_id: userId } },
        { idempotencyKey: `motion-customer-${userId}` },
      );

      const existing = await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 20 });
      if (existing.data.some(isActive)) return json({ error: 'already subscribed' }, 409);
      // Drop abandoned attempts so reopening the paywall never stacks trials.
      for (const sub of existing.data) {
        if (sub.status === 'trialing' || sub.status === 'incomplete') await stripe.subscriptions.cancel(sub.id);
      }

      const subscription = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price }],
        payment_behavior: 'default_incomplete',
        payment_settings: { save_default_payment_method: 'on_subscription' },
        trial_period_days: 7,
        trial_settings: { end_behavior: { missing_payment_method: 'cancel' as const } },
        expand: ['latest_invoice.payment_intent', 'pending_setup_intent'],
      });

      // A trial collects the card with a SetupIntent; otherwise a PaymentIntent.
      const invoice = subscription.latest_invoice as Stripe.Invoice | null;
      const paymentIntent = (invoice?.payment_intent as Stripe.PaymentIntent | null)?.client_secret ?? null;
      const setupIntent = (subscription.pending_setup_intent as Stripe.SetupIntent | null)?.client_secret ?? null;
      if (!paymentIntent && !setupIntent) throw new Error('subscription has no client secret');

      const ephemeralKey = await stripe.ephemeralKeys.create({ customer: customer.id }, { apiVersion: API_VERSION });
      return json({ paymentIntent, setupIntent, ephemeralKey: ephemeralKey.secret, customer: customer.id });
    }

    if (action === 'status') {
      const customer = await findCustomer(userId);
      const subs = customer
        ? await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 20 })
        : { data: [] as Stripe.Subscription[] };
      const sub = subs.data.find(isActive);
      if (!sub) return json({ active: false, plan: null, currentPeriodEnd: null });
      const priceId = sub.items.data[0]?.price.id;
      const active = priceId === PRICES.annual ? 'annual' : priceId === PRICES.monthly ? 'monthly' : null;
      return json({ active: true, plan: active, currentPeriodEnd: sub.current_period_end * 1000 });
    }

    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    console.error(e); // details stay in the server log
    return json({ error: 'request failed' }, 500);
  }
});
