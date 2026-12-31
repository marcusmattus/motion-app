// supabase/functions/stripe-checkout/index.ts
// Server-side Stripe for the Motion paywall. The app never holds the secret key.
// Actions (POST JSON { action, ... }):
//   - create_subscription { plan, userId, email } -> PaymentSheet params
//   - status { userId }                            -> { active, plan, currentPeriodEnd }
//   - create_checkout_session { product, email }   -> { url }   (web app; hosted Checkout)
//       product: 'pro_monthly' | 'pro_annual' | 'camera'
//   - verify_session { sessionId }                 -> { paid, product, active, email }
//
// Deploy:  supabase functions deploy stripe-checkout
// Secrets: supabase secrets set STRIPE_SECRET_KEY=sk_live_... \
//            STRIPE_PRICE_MONTHLY=price_... STRIPE_PRICE_ANNUAL=price_... \
//            STRIPE_PRICE_CAMERA=price_... WEB_ORIGIN=https://your-web-app.example
//
// Note: this maps a Clerk userId -> Stripe customer via customer metadata
// (searched by `motion_user_id`). For production, persist that mapping in your
// database instead of searching each time.

import Stripe from 'https://esm.sh/stripe@16.2.0?target=deno';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-06-20',
  httpClient: Stripe.createFetchHttpClient(),
});

const PRICES: Record<string, string | undefined> = {
  monthly: Deno.env.get('STRIPE_PRICE_MONTHLY'),
  annual: Deno.env.get('STRIPE_PRICE_ANNUAL'),
};

// Web checkout: one-time camera price, and the only origin Checkout may return to.
const CAMERA_PRICE = Deno.env.get('STRIPE_PRICE_CAMERA');
const WEB_ORIGIN = (Deno.env.get('WEB_ORIGIN') ?? '').replace(/\/$/, '');
const SHIP_TO = (Deno.env.get('CAMERA_SHIP_COUNTRIES') ?? 'US').split(',').map((c) => c.trim());

const CORS = {
  'Access-Control-Allow-Origin': WEB_ORIGIN || '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });

async function findOrCreateCustomer(userId: string | null, email: string | null) {
  if (userId) {
    const existing = await stripe.customers.search({ query: `metadata['motion_user_id']:'${userId}'`, limit: 1 });
    if (existing.data[0]) return existing.data[0];
  }
  return stripe.customers.create({
    email: email ?? undefined,
    metadata: userId ? { motion_user_id: userId } : {},
  });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: CORS });
  try {
    const { action, plan, userId, email, product, sessionId } = await req.json();

    if (action === 'create_checkout_session') {
      // Return URLs are built from WEB_ORIGIN only, never from client input.
      if (!WEB_ORIGIN) return json({ error: 'WEB_ORIGIN is not configured' }, 500);
      const isCamera = product === 'camera';
      const price = isCamera ? CAMERA_PRICE : PRICES[String(product).replace('pro_', '')];
      if (!price) return json({ error: `unknown product ${product}` }, 400);

      const session = await stripe.checkout.sessions.create({
        mode: isCamera ? 'payment' : 'subscription',
        line_items: [{ price, quantity: 1 }],
        customer_email: email || undefined,
        allow_promotion_codes: true,
        metadata: { motion_product: String(product) },
        ...(isCamera
          ? { shipping_address_collection: { allowed_countries: SHIP_TO }, phone_number_collection: { enabled: true } }
          : { subscription_data: { trial_period_days: 7 } }),
        success_url: `${WEB_ORIGIN}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${WEB_ORIGIN}/?checkout=cancelled`,
      });
      return json({ url: session.url });
    }

    if (action === 'verify_session') {
      if (!sessionId) return json({ error: 'sessionId required' }, 400);
      const session = await stripe.checkout.sessions.retrieve(String(sessionId), { expand: ['subscription'] });
      const sub = session.subscription as Stripe.Subscription | null;
      // 'no_payment_required' is a trial start; 'unpaid' means a payment still pending.
      const paid = session.status === 'complete' && session.payment_status !== 'unpaid';
      return json({
        paid,
        product: session.metadata?.motion_product ?? null,
        // For Pro: live subscription state, so a cancelled plan stops unlocking.
        active: !!sub && ['active', 'trialing', 'past_due'].includes(sub.status),
        email: session.customer_details?.email ?? null,
      });
    }

    if (action === 'create_subscription') {
      const price = PRICES[plan];
      if (!price) return json({ error: `unknown plan ${plan}` }, 400);

      const customer = await findOrCreateCustomer(userId ?? null, email ?? null);
      const ephemeralKey = await stripe.ephemeralKeys.create(
        { customer: customer.id },
        { apiVersion: '2024-06-20' },
      );
      const subscription = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price }],
        payment_behavior: 'default_incomplete',
        payment_settings: { save_default_payment_method: 'on_subscription' },
        trial_period_days: 7,
        expand: ['latest_invoice.payment_intent', 'pending_setup_intent'],
      });

      // With a trial, the first invoice has no PaymentIntent — collect the card
      // via the SetupIntent instead. Return whichever secret applies.
      const invoice = subscription.latest_invoice as Stripe.Invoice | null;
      const pi = invoice?.payment_intent as Stripe.PaymentIntent | null;
      const si = subscription.pending_setup_intent as Stripe.SetupIntent | null;
      const clientSecret = pi?.client_secret ?? si?.client_secret;
      if (!clientSecret) return json({ error: 'no client secret' }, 500);

      return json({
        paymentIntent: clientSecret,
        ephemeralKey: ephemeralKey.secret,
        customer: customer.id,
        subscriptionId: subscription.id,
      });
    }

    if (action === 'status') {
      if (!userId) return json({ active: false, plan: null, currentPeriodEnd: null });
      const customers = await stripe.customers.search({ query: `metadata['motion_user_id']:'${userId}'`, limit: 1 });
      const customer = customers.data[0];
      if (!customer) return json({ active: false, plan: null, currentPeriodEnd: null });
      const subs = await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 1, expand: ['data.items'] });
      const sub = subs.data[0];
      const active = !!sub && ['active', 'trialing', 'past_due'].includes(sub.status);
      const priceId = sub?.items.data[0]?.price.id;
      const plan = priceId === PRICES.annual ? 'annual' : priceId === PRICES.monthly ? 'monthly' : null;
      return json({ active, plan, currentPeriodEnd: sub ? sub.current_period_end * 1000 : null });
    }

    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
