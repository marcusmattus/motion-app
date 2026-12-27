// src/auth/AppClerkProvider.tsx
// Wraps the app in Clerk's provider. If no publishable key is configured
// (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY), it renders children unwrapped so the app
// still boots in development — the auth gate then treats the user as a guest.

import React from 'react';
import { ClerkProvider } from '@clerk/clerk-expo';
import { tokenCache } from '../lib/clerkTokenCache';

export const CLERK_PUBLISHABLE_KEY =
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';

export const clerkConfigured = CLERK_PUBLISHABLE_KEY.length > 0;

export function AppClerkProvider({ children }: { children: React.ReactNode }) {
  if (!clerkConfigured) {
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.warn(
        '[Motion] EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is not set — auth is disabled. ' +
          'Set it in .env to enable Clerk sign-in.',
      );
    }
    return <>{children}</>;
  }
  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
      {children}
    </ClerkProvider>
  );
}
