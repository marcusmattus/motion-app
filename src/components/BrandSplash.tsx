// src/components/BrandSplash.tsx
// Animated branded splash — logo mark pulses in over the brand gradient, with a
// subtle tagline. Used by the launch router while auth/subscription resolve.

import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, typography } from '../lib/theme';

export function BrandSplash({ caption = 'Loading…' }: { caption?: string }) {
  const scale = useRef(new Animated.Value(0.8)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 60, useNativeDriver: true }),
    ]).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    ).start();
  }, [glow, opacity, scale]);

  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] });

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.glowRing, { opacity: glowOpacity, transform: [{ scale }] }]} />
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <LinearGradient
          colors={['#1E90FF', '#00FF7F']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.logoContainer}
        >
          <View style={styles.logoMark}>
            <View style={styles.mLeft} />
            <View style={styles.mRight} />
          </View>
        </LinearGradient>
      </Animated.View>
      <Animated.Text style={[styles.wordmark, { opacity }]}>MOTION</Animated.Text>
      <Animated.Text style={[styles.tagline, { opacity }]}>Your AI form coach</Animated.Text>
      <Text style={styles.caption}>{caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  glowRing: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(30,144,255,0.18)',
  },
  logoContainer: { width: 112, height: 112, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  logoMark: { flexDirection: 'row', alignItems: 'flex-end' },
  mLeft: { width: 18, height: 46, backgroundColor: 'white', marginRight: 4, transform: [{ skewX: '-10deg' }] },
  mRight: { width: 18, height: 46, backgroundColor: 'white', marginLeft: 4, transform: [{ skewX: '10deg' }] },
  wordmark: {
    marginTop: 28,
    fontSize: 32,
    letterSpacing: 8,
    color: colors.textPrimary,
    fontFamily: typography.headline,
    fontWeight: '800',
  },
  tagline: { marginTop: 8, fontSize: 14, color: colors.textSecondary, letterSpacing: 0.5 },
  caption: { position: 'absolute', bottom: 56, fontSize: 12, color: colors.textMuted },
});
