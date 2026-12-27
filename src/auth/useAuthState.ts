// src/auth/useAuthState.ts
// Thin wrapper over Clerk's hooks that also works when Clerk isn't configured
// (dev fallback → treated as a signed-in guest so the app is still usable).

import { useAuth, useUser } from '@clerk/clerk-expo';
import { clerkConfigured } from './AppClerkProvider';

export interface AuthState {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  email: string | null;
  firstName: string | null;
  configured: boolean;
  signOut: () => Promise<void>;
}

export function useAuthState(): AuthState {
  // Hooks are always called (rules of hooks); when Clerk isn't configured the
  // provider is absent, so the hooks return their default "loaded, signed-out"
  // shape and we synthesize a guest.
  const { isLoaded, isSignedIn, userId, signOut } = useAuth();
  const { user } = useUser();

  if (!clerkConfigured) {
    return {
      isLoaded: true,
      isSignedIn: true, // guest mode in dev
      userId: 'guest',
      email: null,
      firstName: 'Athlete',
      configured: false,
      signOut: async () => {},
    };
  }

  return {
    isLoaded: !!isLoaded,
    isSignedIn: !!isSignedIn,
    userId: userId ?? null,
    email: user?.primaryEmailAddress?.emailAddress ?? null,
    firstName: user?.firstName ?? null,
    configured: true,
    signOut: async () => {
      await signOut();
    },
  };
}
