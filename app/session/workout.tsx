import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, Pressable, StyleSheet, ActivityIndicator, Dimensions, Platform,
} from 'react-native';
import { Camera, CameraType } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, spacing, radius, typography } from '../../src/lib/theme';
import { useRepEngine, WORKOUT_EXERCISES, ExerciseId } from '../../src/vision/useRepEngine';
import { PoseSkeleton } from '../../src/components/tracking/PoseSkeleton';

const { width: SW, height: SH } = Dimensions.get('window');
const RING = 64;
const RING_R = 26;
const CIRC = 2 * Math.PI * RING_R;

function FormRing({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value)) / 100;
  const tone = value >= 85 ? colors.primaryGreen : value >= 70 ? colors.warning : colors.danger;
  return (
    <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={RING} height={RING} style={{ position: 'absolute' }}>
        <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke="rgba(255,255,255,0.15)" strokeWidth={5} fill="none" />
        <Circle
          cx={RING / 2} cy={RING / 2} r={RING_R} stroke={tone} strokeWidth={5} fill="none"
          strokeDasharray={`${CIRC}`} strokeDashoffset={CIRC * (1 - pct)} strokeLinecap="round"
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <Text style={styles.ringValue}>{value}</Text>
    </View>
  );
}

export default function WorkoutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ exercise?: string }>();
  const initial = (params.exercise as ExerciseId) in WORKOUT_EXERCISES ? (params.exercise as ExerciseId) : 'squat';

  const [exerciseId, setExerciseId] = useState<ExerciseId>(initial);
  const [perm, setPerm] = useState<boolean | null>(null);
  const engine = useRepEngine(exerciseId);
  const prevReps = useRef(0);

  useEffect(() => {
    (async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setPerm(status === 'granted');
    })();
  }, []);

  // Haptic tick on each completed rep.
  useEffect(() => {
    if (engine.reps > prevReps.current) {
      prevReps.current = engine.reps;
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
  }, [engine.reps]);

  const targetReached = engine.reps >= engine.exercise.targetReps;

  const endSet = () => router.replace('/debrief');

  if (perm === null) {
    return <View style={styles.center}><ActivityIndicator color={colors.primaryGreen} /></View>;
  }

  return (
    <View style={styles.root}>
      {perm ? (
        <Camera style={StyleSheet.absoluteFill} type={CameraType.front} ratio="16:9" />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.noCam]}>
          <Icon name="camera-off-outline" size={40} color={colors.textMuted} />
          <Text style={styles.noCamText}>Camera access is off. Enable it in Settings to see live tracking.</Text>
        </View>
      )}

      {/* skeleton overlay */}
      <PoseSkeleton depth={engine.depth} phase={engine.phase} width={SW} height={SH} />

      {/* legibility gradients */}
      <LinearGradient colors={['rgba(0,0,0,0.65)', 'transparent']} style={styles.topFade} pointerEvents="none" />
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.85)']} style={styles.bottomFade} pointerEvents="none" />

      {/* top bar */}
      <View style={styles.topBar}>
        <Pressable style={styles.iconBtn} onPress={() => router.back()} hitSlop={10}>
          <Icon name="close" size={22} color="#fff" />
        </Pressable>
        <View style={styles.exercisePill}>
          <View style={[styles.liveDot, { backgroundColor: engine.running ? colors.danger : colors.textMuted }]} />
          <Text style={styles.exercisePillText}>{engine.exercise.label.toUpperCase()}</Text>
        </View>
        <Pressable style={styles.iconBtn} onPress={engine.toggle} hitSlop={10}>
          <Icon name={engine.running ? 'pause' : 'play'} size={22} color="#fff" />
        </Pressable>
      </View>

      {/* exercise chips */}
      <View style={styles.chips}>
        {Object.values(WORKOUT_EXERCISES).map((e) => (
          <Pressable
            key={e.id}
            onPress={() => { setExerciseId(e.id); engine.reset(); prevReps.current = 0; }}
            style={[styles.chip, exerciseId === e.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, exerciseId === e.id && styles.chipTextActive]}>{e.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* bottom HUD */}
      <View style={styles.hud}>
        <View style={styles.repBlock}>
          <Text style={styles.repNumber}>{engine.reps}</Text>
          <Text style={styles.repTarget}>/ {engine.exercise.targetReps} reps</Text>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <FormRing value={engine.avgForm} />
            <Text style={styles.statLabel}>FORM</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{engine.phase === 'down' ? 'DOWN' : 'UP'}</Text>
            <Text style={styles.statLabel}>PHASE</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{Math.round(engine.depth * 100)}%</Text>
            <Text style={styles.statLabel}>DEPTH</Text>
          </View>
        </View>

        {targetReached ? (
          <View style={styles.doneBanner}>
            <Icon name="check-circle" size={16} color={colors.primaryGreen} />
            <Text style={styles.doneText}>Target reached — great set!</Text>
          </View>
        ) : null}

        <View style={styles.controls}>
          <Pressable style={styles.manualBtn} onPress={engine.addManualRep}>
            <Icon name="plus" size={18} color={colors.textPrimary} />
            <Text style={styles.manualText}>Rep</Text>
          </Pressable>
          <Pressable style={styles.endBtn} onPress={endSet}>
            <LinearGradient colors={['#00FF7F', '#1E90FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.endInner}>
              <Text style={styles.endText}>End Set</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  noCam: { backgroundColor: '#0A0A0A', alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  noCamText: { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md, lineHeight: 20 },
  topFade: { position: 'absolute', top: 0, left: 0, right: 0, height: 160 },
  bottomFade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 320 },
  topBar: {
    position: 'absolute', top: spacing.xxl + spacing.sm, left: spacing.lg, right: spacing.lg,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },
  exercisePill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.xl,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  exercisePillText: { color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  chips: {
    position: 'absolute', top: spacing.xxl + 64, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg,
  },
  chip: {
    backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: radius.xl, paddingHorizontal: spacing.md, paddingVertical: 6,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  chipActive: { backgroundColor: 'rgba(0,255,127,0.18)', borderColor: colors.primaryGreen },
  chipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.primaryGreen },
  hud: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.xl, paddingBottom: spacing.xxl },
  repBlock: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginBottom: spacing.lg },
  repNumber: { color: '#fff', fontSize: 92, fontWeight: '900', fontFamily: typography.headline, lineHeight: 96 },
  repTarget: { color: colors.textSecondary, fontSize: 18, fontWeight: '700', marginBottom: spacing.md, marginLeft: spacing.sm },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: spacing.lg },
  stat: { alignItems: 'center' },
  statValue: { color: '#fff', fontSize: 24, fontWeight: '800', height: RING, lineHeight: RING },
  statLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginTop: 2 },
  ringValue: { color: '#fff', fontSize: 18, fontWeight: '800' },
  doneBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: 'rgba(0,255,127,0.12)', borderRadius: radius.md, paddingVertical: spacing.sm, marginBottom: spacing.md,
  },
  doneText: { color: colors.primaryGreen, fontWeight: '700', fontSize: 13 },
  controls: { flexDirection: 'row', gap: spacing.md },
  manualBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: radius.md, paddingVertical: spacing.lg, paddingHorizontal: spacing.xl,
  },
  manualText: { color: colors.textPrimary, fontWeight: '700', fontSize: 15 },
  endBtn: { flex: 1, borderRadius: radius.md, overflow: 'hidden' },
  endInner: { paddingVertical: spacing.lg, alignItems: 'center' },
  endText: { color: '#06240F', fontWeight: '800', fontSize: 16, letterSpacing: 0.5 },
});
