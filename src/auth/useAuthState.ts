// src/auth/useAuthState.ts
// Thin wrapper over Clerk's hooks. When Clerk isn't configured there is no
// ClerkProvider and Clerk's hooks throw, so a guest version is used instead.

import { useAuth, useUser } from '@clerk/clerk-expo';
import { clerkConfigured } from './AppClerkProvider';

export interface AuthState {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  email: string | null;
  firstName: string | null;
  configured: boolean;
  /** Session token for our backend, or null for a guest. */
  getToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
}

const GUEST: AuthState = {
  isLoaded: true,
  isSignedIn: true,
  userId: 'guest',
  email: null,
  firstName: 'Athlete',
  configured: false,
  getToken: async () => null,
  signOut: async () => {},
};

function useClerkAuthState(): AuthState {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useAuth();
  const { user } = useUser();
  return {
    isLoaded: !!isLoaded,
    isSignedIn: !!isSignedIn,
    userId: userId ?? null,
    email: user?.primaryEmailAddress?.emailAddress ?? null,
    firstName: user?.firstName ?? null,
    configured: true,
    getToken: () => getToken(),
    signOut: async () => {
      await signOut();
    },
  };
}

// `clerkConfigured` is fixed at build time, so the choice of hook never changes
// between renders.
export const useAuthState: () => AuthState = clerkConfigured ? useClerkAuthState : () => GUEST;
