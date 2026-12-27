import React, { useCallback, useState } from 'react';
import {
  View, Text, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, useRouter } from 'expo-router';
import { useSignUp } from '@clerk/clerk-expo';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { authStyles as s } from '../../src/auth/authStyles';
import { clerkConfigured } from '../../src/auth/AppClerkProvider';
import { colors } from '../../src/lib/theme';

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp, setActive, isLoaded } = useSignUp();

  const [stage, setStage] = useState<'form' | 'verify'>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onCreate = useCallback(async () => {
    if (!clerkConfigured) { router.replace('/'); return; }
    if (!isLoaded || busy) return;
    setError(null);
    setBusy(true);
    try {
      await signUp.create({ emailAddress: email.trim(), password });
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setStage('verify');
    } catch (e: any) {
      setError(e?.errors?.[0]?.message ?? 'Could not create your account.');
    } finally {
      setBusy(false);
    }
  }, [busy, email, isLoaded, password, router, signUp]);

  const onVerify = useCallback(async () => {
    if (!isLoaded || busy) return;
    setError(null);
    setBusy(true);
    try {
      const attempt = await signUp.attemptEmailAddressVerification({ code: code.trim() });
      if (attempt.status === 'complete') {
        await setActive({ session: attempt.createdSessionId });
        router.replace('/');
      } else {
        setError('That code did not match. Try again.');
      }
    } catch (e: any) {
      setError(e?.errors?.[0]?.message ?? 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }, [busy, code, isLoaded, router, setActive, signUp]);

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.logoRow}>
          <LinearGradient colors={['#1E90FF', '#00FF7F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.logoBadge}>
            <Icon name="lightning-bolt" size={24} color="#fff" />
          </LinearGradient>
          <Text style={s.wordmark}>MOTION</Text>
        </View>

        {stage === 'form' ? (
          <>
            <Text style={s.title}>Create your account</Text>
            <Text style={s.subtitle}>Start training with real-time form coaching.</Text>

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
              placeholder="At least 8 characters"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoComplete="password-new"
            />
            {error ? <Text style={s.error}>{error}</Text> : null}

            <Pressable style={s.primaryBtn} onPress={onCreate} disabled={busy}>
              <LinearGradient colors={['#00FF7F', '#1E90FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.primaryBtnInner}>
                {busy ? <ActivityIndicator color="#06240F" /> : <Text style={s.primaryBtnText}>Create Account</Text>}
              </LinearGradient>
            </Pressable>

            <View style={s.footerRow}>
              <Text style={s.footerText}>Already have an account? </Text>
              <Link href="/(auth)/sign-in" style={s.footerLink}>Sign in</Link>
            </View>

            {!clerkConfigured ? (
              <Pressable style={s.guestBtn} onPress={() => router.replace('/')}>
                <Text style={s.guestText}>Continue as guest (auth not configured)</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <Text style={s.title}>Verify your email</Text>
            <Text style={s.subtitle}>Enter the 6-digit code we sent to {email}.</Text>

            <Text style={s.label}>Verification code</Text>
            <TextInput
              style={[s.input, error ? s.inputError : null]}
              value={code}
              onChangeText={setCode}
              placeholder="123456"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={6}
            />
            {error ? <Text style={s.error}>{error}</Text> : null}

            <Pressable style={s.primaryBtn} onPress={onVerify} disabled={busy}>
              <LinearGradient colors={['#00FF7F', '#1E90FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.primaryBtnInner}>
                {busy ? <ActivityIndicator color="#06240F" /> : <Text style={s.primaryBtnText}>Verify &amp; Continue</Text>}
              </LinearGradient>
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
