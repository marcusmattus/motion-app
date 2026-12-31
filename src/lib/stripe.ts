// src/lib/stripe.ts
// Client-side Stripe helpers. The app NEVER holds a Stripe secret key — these
// call the `stripe-checkout` backend (Supabase edge function) which creates the
// Customer, ephemeral key, and subscription PaymentIntent, and reports status.

export const STRIPE_PUBLISHABLE_KEY =
  process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';

export const STRIPE_CHECKOUT_ENDPOINT =
  process.env.EXPO_PUBLIC_STRIPE_CHECKOUT_ENDPOINT ?? '';

export const stripeConfigured =
  STRIPE_PUBLISHABLE_KEY.length > 0 && STRIPE_CHECKOUT_ENDPOINT.length > 0;

export type PlanId = 'monthly' | 'annual';

export interface PlanOption {
  id: PlanId;
  label: string;
  price: string;
  cadence: string;
  subtitle: string;
  badge?: string;
}

export const PLANS: PlanOption[] = [
  {
    id: 'annual',
    label: 'Annual',
    price: '$59.99',
    cadence: '/year',
    subtitle: 'Just $5/mo · billed yearly',
    badge: 'BEST VALUE · SAVE 50%',
  },
  {
    id: 'monthly',
    label: 'Monthly',
    price: '$9.99',
    cadence: '/month',
    subtitle: 'Billed monthly · cancel anytime',
  },
];

export interface PaymentSheetParams {
  /** Set when payment is due now. */
  paymentIntent: string | null;
  /** Set for a free trial, which saves a card without charging it. */
  setupIntent: string | null;
  ephemeralKey: string;
  customer: string;
  publishableKey?: string;
}

export interface SubscriptionStatus {
  active: boolean;
  plan: PlanId | null;
  currentPeriodEnd: number | null;
}

async function post<T>(action: string, body: Record<string, unknown>, authToken?: string | null): Promise<T> {
  const res = await fetch(STRIPE_CHECKOUT_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: JSON.stringify({ action, ...body }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`stripe ${action} ${res.status}: ${text}`);
  }
  return (await res.json()) as T;
}

/** Create the PaymentSheet parameters for a subscription to the given plan. */
export function createSubscriptionSheet(
  plan: PlanId,
  opts: { email?: string | null; authToken?: string | null } = {},
): Promise<PaymentSheetParams> {
  return post<PaymentSheetParams>('create_subscription', {
    plan,
    email: opts.email ?? null,
  }, opts.authToken);
}

/** Reconcile subscription status from Stripe (source of truth). */
export function fetchSubscriptionStatus(
  opts: { authToken?: string | null } = {},
): Promise<SubscriptionStatus> {
  return post<SubscriptionStatus>('status', {}, opts.authToken);
}
