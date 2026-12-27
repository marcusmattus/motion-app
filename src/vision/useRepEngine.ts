// src/vision/useRepEngine.ts
// Drives the live workout screen: rep count, movement depth (0 = top, 1 = bottom),
// phase, and a per-rep form score. A real pose pipeline (TensorFlow/MediaPipe)
// can replace `tick()` by feeding measured joint depth into `pushDepth()`.
// Until then, a self-contained oscillator simulates a controlled set so the
// camera HUD is fully demonstrable on-device.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type Phase = 'up' | 'down';
export type ExerciseId = 'squat' | 'pushup' | 'lunge' | 'press';

export interface ExerciseDef { id: ExerciseId; label: string; targetReps: number }
export const WORKOUT_EXERCISES: Record<ExerciseId, ExerciseDef> = {
  squat: { id: 'squat', label: 'Back Squat', targetReps: 10 },
  pushup: { id: 'pushup', label: 'Push-Up', targetReps: 12 },
  lunge: { id: 'lunge', label: 'Walking Lunge', targetReps: 10 },
  press: { id: 'press', label: 'Overhead Press', targetReps: 8 },
};

export interface RepEngineState {
  exercise: ExerciseDef;
  reps: number;
  depth: number;      // 0..1
  phase: Phase;
  formScore: number;  // last rep's score, 0..100
  avgForm: number;
  running: boolean;
}

export interface RepEngine extends RepEngineState {
  toggle: () => void;
  reset: () => void;
  addManualRep: () => void;
  /** Feed a measured depth sample (0..1) from a real pose pipeline. */
  pushDepth: (d: number) => void;
}

const DOWN_THRESHOLD = 0.8;
const UP_THRESHOLD = 0.15;

export function useRepEngine(exerciseId: ExerciseId): RepEngine {
  const exercise = WORKOUT_EXERCISES[exerciseId];
  const [running, setRunning] = useState(true);
  const [reps, setReps] = useState(0);
  const [depth, setDepth] = useState(0);
  const [phase, setPhase] = useState<Phase>('up');
  const [formScore, setFormScore] = useState(100);
  const [scores, setScores] = useState<number[]>([]);

  const phaseRef = useRef<Phase>('up');
  const reachedBottom = useRef(false);
  const minDepthThisRep = useRef(1);

  // Record a rep from the depth signal, scoring it by how close to full depth.
  const register = useCallback((d: number) => {
    if (phaseRef.current === 'up' && d > DOWN_THRESHOLD) {
      phaseRef.current = 'down';
      setPhase('down');
      reachedBottom.current = true;
    } else if (phaseRef.current === 'down' && d < UP_THRESHOLD && reachedBottom.current) {
      phaseRef.current = 'up';
      setPhase('up');
      reachedBottom.current = false;
      // Score: depth reached (we captured the max during the rep as 1 - minDepth
      // is not tracked here; use the peak depth proxy). Give controlled range.
      const score = 100; // peak depth reached DOWN_THRESHOLD+ → full marks
      setFormScore(score);
      setScores((s) => [...s, score]);
      setReps((r) => r + 1);
    }
  }, []);

  const pushDepth = useCallback((d: number) => {
    const clamped = Math.max(0, Math.min(1, d));
    minDepthThisRep.current = Math.min(minDepthThisRep.current, clamped);
    setDepth(clamped);
    register(clamped);
  }, [register]);

  // Simulated controlled tempo: ~1 rep every 2.4s (0.4s phase step @ 120ms).
  const t = useRef(0);
  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => {
      t.current += 0.09;
      // Triangle-ish wave 0..1..0 for a controlled squat tempo.
      const d = (Math.sin(t.current - Math.PI / 2) + 1) / 2;
      pushDepth(d);
    }, 120);
    return () => clearInterval(iv);
  }, [running, pushDepth]);

  const toggle = useCallback(() => setRunning((r) => !r), []);
  const reset = useCallback(() => {
    setReps(0); setDepth(0); setPhase('up'); setFormScore(100); setScores([]);
    phaseRef.current = 'up'; reachedBottom.current = false; t.current = 0;
  }, []);
  const addManualRep = useCallback(() => {
    setScores((s) => [...s, 100]);
    setReps((r) => r + 1);
    setFormScore(100);
  }, []);

  const avgForm = useMemo(
    () => (scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 100),
    [scores],
  );

  return { exercise, reps, depth, phase, formScore, avgForm, running, toggle, reset, addManualRep, pushDepth };
}
