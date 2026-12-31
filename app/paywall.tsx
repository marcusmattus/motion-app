import React, { useCallback, useState } from 'react';
import {
  View, Text, Pressable, ScrollView, StyleSheet, ActivityIndicator, Alert, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useStripe } from '@stripe/stripe-react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, spacing, radius, typography } from '../src/lib/theme';
import { PLANS, PlanId, stripeConfigured, createSubscriptionSheet, fetchSubscriptionStatus } from '../src/lib/stripe';
import { useSubscription } from '../src/state/subscription';
import { useAuthState } from '../src/auth/useAuthState';

const FEATURES = [
  { icon: 'camera-outline', title: 'Real-time form coaching', body: 'On-device pose tracking calls out depth, tempo and alignment as you move.' },
  { icon: 'chart-line-variant', title: 'Rep & fatigue analytics', body: 'Per-rep scoring, fatigue trend and a post-set debrief with drills.' },
  { icon: 'microphone-outline', title: 'AI voice coach', body: 'Hands-free cues and answers during your set.' },
  { icon: 'infinity', title: 'Unlimited sessions', body: 'Every exercise, every workout, no caps.' },
];

export default function PaywallScreen() {
  const router = useRouter();
  const stripe = useStripe();
  const { email, getToken } = useAuthState();
  const { setPro, markPaywallSeen } = useSubscription();

  const [selected, setSelected] = useState<PlanId>('annual');
  const [busy, setBusy] = useState(false);

  const finish = useCallback(() => {
    markPaywallSeen();
    router.replace('/(tabs)/today');
  }, [markPaywallSeen, router]);

  const purchase = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!stripeConfigured) {
        // Demo mode — no Stripe keys configured. Simulate a successful unlock.
        await new Promise((r) => setTimeout(r, 700));
        setPro(selected);
        markPaywallSeen();
        Alert.alert('Demo unlock', 'Stripe is not configured, so Pro was unlocked in demo mode.', [
          { text: 'Start training', onPress: () => router.replace('/(tabs)/today') },
        ]);
        return;
      }

      const params = await createSubscriptionSheet(selected, { email, authToken: await getToken() });
      const init = await stripe.initPaymentSheet({
        merchantDisplayName: 'Motion',
        customerId: params.customer,
        customerEphemeralKeySecret: params.ephemeralKey,
        ...(params.setupIntent
          ? { setupIntentClientSecret: params.setupIntent }
          : { paymentIntentClientSecret: params.paymentIntent ?? '' }),
        allowsDelayedPaymentMethods: false,
        applePay: Platform.OS === 'ios' ? { merchantCountryCode: 'US' } : undefined,
        googlePay: Platform.OS === 'android' ? { merchantCountryCode: 'US', testEnv: __DEV__ } : undefined,
        returnURL: 'motion://stripe-redirect',
      });
      if (init.error) throw new Error(init.error.message);

      const { error } = await stripe.presentPaymentSheet();
      if (error) {
        if (error.code !== 'Canceled') Alert.alert('Payment failed', error.message);
        return;
      }
      // Reconcile with Stripe (webhook is the real source of truth).
      try {
        const status = await fetchSubscriptionStatus({ authToken: await getToken() });
        if (status.active) setPro(status.plan ?? selected, status.currentPeriodEnd);
        else setPro(selected);
      } catch {
        setPro(selected);
      }
      markPaywallSeen();
      router.replace('/(tabs)/today');
    } catch (e: any) {
      Alert.alert('Something went wrong', e?.message ?? 'Please try again.');
    } finally {
      setBusy(false);
    }
  }, [busy, email, getToken, markPaywallSeen, router, selected, setPro, stripe]);

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#0A1A2F', colors.background]} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Pressable style={styles.close} onPress={finish} hitSlop={12}>
          <Icon name="close" size={24} color={colors.textMuted} />
        </Pressable>

        <View style={styles.hero}>
          <LinearGradient colors={['#1E90FF', '#00FF7F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroBadge}>
            <Icon name="star-four-points" size={28} color="#fff" />
          </LinearGradient>
          <Text style={styles.heroTitle}>Motion Pro</Text>
          <Text style={styles.heroSub}>Unlock your AI form coach and train with precision.</Text>
        </View>

        <View style={styles.features}>
          {FEATURES.map((f) => (
            <View key={f.title} style={styles.feature}>
              <View style={styles.featureIcon}>
                <Icon name={f.icon} size={20} color={colors.primaryGreen} />
              </View>
              <View style={styles.featureText}>
                <Text style={styles.featureTitle}>{f.title}</Text>
                <Text style={styles.featureBody}>{f.body}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.plans}>
          {PLANS.map((p) => {
            const active = selected === p.id;
            return (
              <Pressable key={p.id} onPress={() => setSelected(p.id)} style={[styles.plan, active && styles.planActive]}>
                {p.badge ? (
                  <View style={styles.planBadge}><Text style={styles.planBadgeText}>{p.badge}</Text></View>
                ) : null}
                <View style={styles.planRow}>
                  <View style={[styles.radio, active && styles.radioActive]}>
                    {active ? <View style={styles.radioDot} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.planLabel}>{p.label}</Text>
                    <Text style={styles.planSubtitle}>{p.subtitle}</Text>
                  </View>
                  <View style={styles.planPriceCol}>
                    <Text style={styles.planPrice}>{p.price}</Text>
                    <Text style={styles.planCadence}>{p.cadence}</Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Pressable style={styles.cta} onPress={purchase} disabled={busy}>
          <LinearGradient colors={['#00FF7F', '#1E90FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaInner}>
            {busy ? <ActivityIndicator color="#06240F" /> : (
              <Text style={styles.ctaText}>Start 7-day free trial</Text>
            )}
          </LinearGradient>
        </Pressable>
        <Text style={styles.ctaNote}>
          {selected === 'annual' ? 'Then $59.99/year' : 'Then $9.99/month'} · cancel anytime
        </Text>

        <Pressable style={styles.restore} onPress={finish}>
          <Text style={styles.restoreText}>Maybe later</Text>
        </Pressable>

        <Text style={styles.legal}>
          Payment is charged to your card via Stripe. Subscription renews automatically unless cancelled at least 24h before the period ends.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.xl, paddingTop: spacing.xxl * 1.5, paddingBottom: spacing.xxl },
  close: { position: 'absolute', top: spacing.lg, right: spacing.lg, zIndex: 2, padding: spacing.xs },
  hero: { alignItems: 'center', marginBottom: spacing.xl },
  heroBadge: { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  heroTitle: { fontFamily: typography.headline, fontWeight: '800', fontSize: 32, color: colors.textPrimary, letterSpacing: 1 },
  heroSub: { fontSize: 15, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm, paddingHorizontal: spacing.lg },
  features: { marginBottom: spacing.xl },
  feature: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.lg },
  featureIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(0,255,127,0.1)',
    alignItems: 'center', justifyContent: 'center', marginRight: spacing.md,
  },
  featureText: { flex: 1 },
  featureTitle: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  featureBody: { color: colors.textSecondary, fontSize: 13, marginTop: 2, lineHeight: 18 },
  plans: { marginBottom: spacing.xl },
  plan: {
    borderWidth: 1.5, borderColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg,
    marginBottom: spacing.md, backgroundColor: colors.card,
  },
  planActive: { borderColor: colors.primaryGreen, backgroundColor: 'rgba(0,255,127,0.06)' },
  planBadge: {
    position: 'absolute', top: -10, left: spacing.lg, backgroundColor: colors.primaryGreen,
    borderRadius: 6, paddingHorizontal: spacing.sm, paddingVertical: 2,
  },
  planBadgeText: { color: '#06240F', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  planRow: { flexDirection: 'row', alignItems: 'center' },
  radio: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.textMuted,
    marginRight: spacing.md, alignItems: 'center', justifyContent: 'center',
  },
  radioActive: { borderColor: colors.primaryGreen },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primaryGreen },
  planLabel: { color: colors.textPrimary, fontSize: 17, fontWeight: '700' },
  planSubtitle: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  planPriceCol: { alignItems: 'flex-end' },
  planPrice: { color: colors.textPrimary, fontSize: 18, fontWeight: '800' },
  planCadence: { color: colors.textMuted, fontSize: 12 },
  cta: { borderRadius: radius.md, overflow: 'hidden' },
  ctaInner: { paddingVertical: spacing.lg, alignItems: 'center' },
  ctaText: { color: '#06240F', fontSize: 17, fontWeight: '800', letterSpacing: 0.5 },
  ctaNote: { color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: spacing.md },
  restore: { alignItems: 'center', marginTop: spacing.lg },
  restoreText: { color: colors.textSecondary, fontSize: 15, fontWeight: '600' },
  legal: { color: colors.textMuted, fontSize: 11, textAlign: 'center', marginTop: spacing.xl, lineHeight: 16 },
});
