import React, { useCallback, useState } from 'react';
import {
  View, Text, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, useRouter } from 'expo-router';
import { useSignIn, useOAuth } from '@clerk/clerk-expo';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { authStyles as s } from '../../src/auth/authStyles';
import { clerkConfigured } from '../../src/auth/AppClerkProvider';
import { colors } from '../../src/lib/theme';

export default function SignInScreen() {
  const router = useRouter();
  const { signIn, setActive, isLoaded } = useSignIn();
  const googleOAuth = useOAuth({ strategy: 'oauth_google' });
  const appleOAuth = useOAuth({ strategy: 'oauth_apple' });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSignIn = useCallback(async () => {
    if (!clerkConfigured) { router.replace('/'); return; }
    if (!isLoaded || busy) return;
    setError(null);
    setBusy(true);
    try {
      const attempt = await signIn.create({ identifier: email.trim(), password });
      if (attempt.status === 'complete') {
        await setActive({ session: attempt.createdSessionId });
        router.replace('/');
      } else {
        setError('Additional verification required. Check your email.');
      }
    } catch (e: any) {
      setError(e?.errors?.[0]?.message ?? 'Could not sign in. Check your details.');
    } finally {
      setBusy(false);
    }
  }, [busy, email, isLoaded, password, router, setActive, signIn]);

  const onOAuth = useCallback(async (flow: typeof googleOAuth) => {
    if (!clerkConfigured) { router.replace('/'); return; }
    try {
      const { createdSessionId, setActive: setActiveOAuth } = await flow.startOAuthFlow();
      if (createdSessionId && setActiveOAuth) {
        await setActiveOAuth({ session: createdSessionId });
        router.replace('/');
      }
    } catch (e: any) {
      setError(e?.errors?.[0]?.message ?? 'Sign-in was cancelled.');
    }
  }, [router]);

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.logoRow}>
          <LinearGradient colors={['#1E90FF', '#00FF7F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.logoBadge}>
            <Icon name="lightning-bolt" size={24} color="#fff" />
          </LinearGradient>
          <Text style={s.wordmark}>MOTION</Text>
        </View>

        <Text style={s.title}>Welcome back</Text>
        <Text style={s.subtitle}>Sign in to track your form and pick up your streak.</Text>

        <Text style={s.label}>Email</Text>
        <TextInput
          style={[s.input, error ? s.inputError : null]}
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
        />
        <Text style={s.label}>Password</Text>
        <TextInput
          style={[s.input, error ? s.inputError : null]}
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          placeholderTextColor={colors.textMuted}
          secureTextEntry
          autoComplete="password"
        />
        {error ? <Text style={s.error}>{error}</Text> : null}

        <Pressable style={s.primaryBtn} onPress={onSignIn} disabled={busy}>
          <LinearGradient colors={['#00FF7F', '#1E90FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.primaryBtnInner}>
            {busy ? <ActivityIndicator color="#06240F" /> : <Text style={s.primaryBtnText}>Sign In</Text>}
          </LinearGradient>
        </Pressable>

        <View style={s.dividerRow}>
          <View style={s.divider} /><Text style={s.dividerText}>or continue with</Text><View style={s.divider} />
        </View>

        <Pressable style={s.oauthBtn} onPress={() => onOAuth(googleOAuth)}>
          <Icon name="google" size={20} color={colors.textPrimary} />
          <Text style={s.oauthText}>Google</Text>
        </Pressable>
        {Platform.OS === 'ios' ? (
          <Pressable style={s.oauthBtn} onPress={() => onOAuth(appleOAuth)}>
            <Icon name="apple" size={22} color={colors.textPrimary} />
            <Text style={s.oauthText}>Apple</Text>
          </Pressable>
        ) : null}

        <View style={s.footerRow}>
          <Text style={s.footerText}>New here? </Text>
          <Link href="/(auth)/sign-up" style={s.footerLink}>Create an account</Link>
        </View>

        {!clerkConfigured ? (
          <Pressable style={s.guestBtn} onPress={() => router.replace('/')}>
            <Text style={s.guestText}>Continue as guest (auth not configured)</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
