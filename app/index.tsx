import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { BrandSplash } from '../src/components/BrandSplash';
import { useMotionStore } from '../src/state/store';
import { useSubscription } from '../src/state/subscription';
import { useAuthState } from '../src/auth/useAuthState';

export default function LaunchRouter() {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuthState();
  const hasCompletedOnboarding = useMotionStore((s) => s.hasCompletedOnboarding);
  const isPro = useSubscription((s) => s.isPro);
  const paywallSeen = useSubscription((s) => s.paywallSeen);

  useEffect(() => {
    if (!isLoaded) return;
    const timer = setTimeout(() => {
      if (!isSignedIn) {
        router.replace('/(auth)/sign-in');
      } else if (!hasCompletedOnboarding) {
        router.replace('/onboarding');
      } else if (!isPro && !paywallSeen) {
        router.replace('/paywall');
      } else {
        router.replace('/(tabs)/today');
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [isLoaded, isSignedIn, hasCompletedOnboarding, isPro, paywallSeen, router]);

  return <BrandSplash caption={isLoaded ? 'Starting your session…' : 'Signing you in…'} />;
}
