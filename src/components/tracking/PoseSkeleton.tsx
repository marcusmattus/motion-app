// src/components/tracking/PoseSkeleton.tsx
// Lightweight 2D stick-figure overlay rendered with react-native-svg. It
// animates a squat through `depth` (0 = standing, 1 = bottom) so the camera HUD
// shows live tracking. Joints turn amber if depth is shallow at the bottom.
// Swap the computed joints for real BlazePose/MoveNet landmarks when wired up.

import React from 'react';
import Svg, { Circle, Line } from 'react-native-svg';
import { colors } from '../../lib/theme';

interface Pt { x: number; y: number }

function squatPose(depth: number, w: number, h: number): Record<string, Pt> {
  const cx = w / 2;
  // Vertical travel: hips/knees drop with depth; shoulders follow slightly.
  const hipY = h * (0.5 + depth * 0.14);
  const kneeY = h * (0.68 + depth * 0.06);
  const shoulderY = h * (0.3 + depth * 0.12);
  const kneeSpread = 46 + depth * 18;
  const hipSpread = 26;
  return {
    head: { x: cx, y: shoulderY - h * 0.1 },
    shoulderL: { x: cx - 40, y: shoulderY },
    shoulderR: { x: cx + 40, y: shoulderY },
    elbowL: { x: cx - 58, y: shoulderY + 46 },
    elbowR: { x: cx + 58, y: shoulderY + 46 },
    wristL: { x: cx - 50, y: shoulderY + 88 },
    wristR: { x: cx + 50, y: shoulderY + 88 },
    hipL: { x: cx - hipSpread, y: hipY },
    hipR: { x: cx + hipSpread, y: hipY },
    kneeL: { x: cx - kneeSpread, y: kneeY },
    kneeR: { x: cx + kneeSpread, y: kneeY },
    ankleL: { x: cx - hipSpread, y: h * 0.9 },
    ankleR: { x: cx + hipSpread, y: h * 0.9 },
  };
}

const BONES: [string, string][] = [
  ['shoulderL', 'shoulderR'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'],
  ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['shoulderL', 'hipL'],
  ['shoulderR', 'hipR'], ['hipL', 'hipR'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'],
  ['hipR', 'kneeR'], ['kneeR', 'ankleR'],
];

export function PoseSkeleton({
  depth, phase, width, height,
}: { depth: number; phase: 'up' | 'down'; width: number; height: number }) {
  const joints = squatPose(depth, width, height);
  // Good form = reaching depth near the bottom; shallow bottom shows amber.
  const shallow = phase === 'down' && depth < 0.7;
  const stroke = shallow ? colors.warning : colors.primaryGreen;

  return (
    <Svg width={width} height={height} style={{ position: 'absolute' }} pointerEvents="none">
      {BONES.map(([a, b]) => (
        <Line
          key={`${a}-${b}`}
          x1={joints[a].x} y1={joints[a].y} x2={joints[b].x} y2={joints[b].y}
          stroke={stroke} strokeWidth={3} strokeLinecap="round" opacity={0.9}
        />
      ))}
      {Object.entries(joints).map(([k, p]) => (
        <Circle key={k} cx={p.x} cy={p.y} r={k === 'head' ? 14 : 4.5} stroke={stroke} strokeWidth={2} fill="rgba(0,0,0,0.25)" />
      ))}
    </Svg>
  );
}
