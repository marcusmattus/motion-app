// supabase/functions/stripe-checkout/index.ts
// Server-side Stripe for the Motion paywall. The app never holds the secret key.
// Actions (POST JSON { action, ... }):
//   - create_subscription { plan, userId, email } -> PaymentSheet params
//   - status { userId }                            -> { active, plan, currentPeriodEnd }
//
// Deploy:  supabase functions deploy stripe-checkout
// Secrets: supabase secrets set STRIPE_SECRET_KEY=sk_live_... \
//            STRIPE_PRICE_MONTHLY=price_... STRIPE_PRICE_ANNUAL=price_...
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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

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
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const { action, plan, userId, email } = await req.json();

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
