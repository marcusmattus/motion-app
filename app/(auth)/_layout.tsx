import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuthState } from '../../src/auth/useAuthState';
import { BrandSplash } from '../../src/components/BrandSplash';

export default function AuthLayout() {
  const { isLoaded, isSignedIn, configured } = useAuthState();

  if (!isLoaded) return <BrandSplash caption="Signing you in…" />;
  // If Clerk is configured and the user is already signed in, skip auth.
  if (configured && isSignedIn) return <Redirect href="/" />;

  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
