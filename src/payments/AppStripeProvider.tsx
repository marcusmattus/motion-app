// src/payments/AppStripeProvider.tsx
// Wraps the app in Stripe's provider when a publishable key is configured.
// Without a key it renders children unwrapped (paywall then runs in demo mode).

import React from 'react';
import { StripeProvider } from '@stripe/stripe-react-native';
import { STRIPE_PUBLISHABLE_KEY, stripeConfigured } from '../lib/stripe';

export function AppStripeProvider({ children }: { children: React.ReactElement }) {
  if (!stripeConfigured) return children;
  return (
    <StripeProvider
      publishableKey={STRIPE_PUBLISHABLE_KEY}
      merchantIdentifier="merchant.com.motion.ai"
    >
      {children}
    </StripeProvider>
  );
}
