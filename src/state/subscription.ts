// src/state/subscription.ts
// Tracks whether the user has an active Motion Pro subscription. Persisted
// locally; the source of truth is Stripe (reconciled via the stripe-status
// backend call and webhooks). `isPro` gates the paywall.

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Plan = 'monthly' | 'annual' | null;

interface SubscriptionState {
  isPro: boolean;
  plan: Plan;
  /** Unix ms when the current period ends, if known. */
  currentPeriodEnd: number | null;
  /** Set true once the user has seen the paywall at least once this install. */
  paywallSeen: boolean;

  setPro: (plan: Plan, currentPeriodEnd?: number | null) => void;
  clearPro: () => void;
  markPaywallSeen: () => void;
}

export const useSubscription = create<SubscriptionState>()(
  persist(
    (set) => ({
      isPro: false,
      plan: null,
      currentPeriodEnd: null,
      paywallSeen: false,

      setPro: (plan, currentPeriodEnd = null) =>
        set({ isPro: true, plan, currentPeriodEnd }),
      clearPro: () => set({ isPro: false, plan: null, currentPeriodEnd: null }),
      markPaywallSeen: () => set({ paywallSeen: true }),
    }),
    {
      name: 'motion-subscription',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
