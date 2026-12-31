// supabase/functions/web-checkout/index.ts
// Public endpoint for the web app (`web/`), which has no user accounts.
// It can only start a hosted Stripe Checkout, or report on one given its
// unguessable session id. It never touches customers by user id.
//
// Actions (POST JSON { action, ... }):
//   - create_checkout_session { product, email } -> { url }
//       product: 'pro_monthly' | 'pro_annual' | 'camera'
//   - verify_session { sessionId }               -> { paid, product, active, email }
//
// Deploy:  supabase functions deploy web-checkout --no-verify-jwt
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY, STRIPE_PRICE_ANNUAL,
//          STRIPE_PRICE_CAMERA, WEB_ORIGIN, CAMERA_SHIP_COUNTRIES (default US)

import Stripe from 'npm:stripe@16.2.0';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-06-20',
  httpClient: Stripe.createFetchHttpClient(),
});

const PRODUCTS: Record<string, string | undefined> = {
  pro_monthly: Deno.env.get('STRIPE_PRICE_MONTHLY'),
  pro_annual: Deno.env.get('STRIPE_PRICE_ANNUAL'),
  camera: Deno.env.get('STRIPE_PRICE_CAMERA'),
};
const WEB_ORIGIN = (Deno.env.get('WEB_ORIGIN') ?? '').replace(/\/$/, '');
type Country = Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry;
const SHIP_TO = (Deno.env.get('CAMERA_SHIP_COUNTRIES') ?? 'US').split(',').map((c) => c.trim() as Country);

const CORS = {
  'Access-Control-Allow-Origin': WEB_ORIGIN,
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });

Deno.serve(async (req) => {
  if (!WEB_ORIGIN) {
    console.error('WEB_ORIGIN is not set');
    return new Response('{"error":"server not configured"}', { status: 500 });
  }
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  try {
    const { action, product, email, sessionId } = await req.json();

    if (action === 'create_checkout_session') {
      const price = Object.hasOwn(PRODUCTS, product) ? PRODUCTS[product] : undefined;
      if (!price) return json({ error: 'unknown product' }, 400);
      const isCamera = product === 'camera';
      const session = await stripe.checkout.sessions.create({
        mode: isCamera ? 'payment' : 'subscription',
        line_items: [{ price, quantity: 1 }],
        customer_email: typeof email === 'string' && email ? email : undefined,
        allow_promotion_codes: true,
        metadata: { motion_product: product },
        ...(isCamera
          ? { shipping_address_collection: { allowed_countries: SHIP_TO }, phone_number_collection: { enabled: true } }
          : { subscription_data: { trial_period_days: 7 } }),
        // Built from WEB_ORIGIN only, never from client input.
        success_url: `${WEB_ORIGIN}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${WEB_ORIGIN}/?checkout=cancelled`,
      });
      return json({ url: session.url });
    }

    if (action === 'verify_session') {
      if (typeof sessionId !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
        return json({ error: 'invalid sessionId' }, 400);
      }
      const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription'] });
      const sub = session.subscription as Stripe.Subscription | null;
      return json({
        // 'no_payment_required' is a trial start; 'unpaid' is still pending.
        paid: session.status === 'complete' && session.payment_status !== 'unpaid',
        product: session.metadata?.motion_product ?? null,
        // Live subscription state, so a cancelled plan stops unlocking.
        active: !!sub && ['active', 'trialing', 'past_due'].includes(sub.status),
        email: session.customer_details?.email ?? null,
      });
    }

    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    console.error(e); // details stay in the server log
    return json({ error: 'request failed' }, 500);
  }
});
