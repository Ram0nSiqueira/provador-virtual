import { distance2, projectToPixels, transformPoint } from '../core/matrix';
import { median } from '../core/stats';
import type { CalibrationLevel, ScaleCalibration, Vec2 } from '../core/types';

export const EYE_CORNERS = { aOuter: 33, aInner: 133, bInner: 362, bOuter: 263 } as const;

function vertex(canonical: Float32Array, i: number): [number, number, number] {
  return [canonical[i * 3] ?? 0, canonical[i * 3 + 1] ?? 0, canonical[i * 3 + 2] ?? 0];
}

function midpoint(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

export function canonicalEyeCenters(canonical: Float32Array): [[number, number, number], [number, number, number]] {
  const a = midpoint(vertex(canonical, EYE_CORNERS.aOuter), vertex(canonical, EYE_CORNERS.aInner));
  const b = midpoint(vertex(canonical, EYE_CORNERS.bInner), vertex(canonical, EYE_CORNERS.bOuter));
  return [a, b];
}

export function canonicalIpdMm(canonical: Float32Array): number {
  const [a, b] = canonicalEyeCenters(canonical);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 10;
}

function landmarkPx(lm: Float32Array, i: number, w: number, h: number): Vec2 {
  return { x: (lm[i * 3] ?? 0) * w, y: (lm[i * 3 + 1] ?? 0) * h };
}

export function observedEyeDistancePx(lm: Float32Array, w: number, h: number): number {
  const mid = (p: Vec2, q: Vec2): Vec2 => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const a = mid(landmarkPx(lm, EYE_CORNERS.aOuter, w, h), landmarkPx(lm, EYE_CORNERS.aInner, w, h));
  const b = mid(landmarkPx(lm, EYE_CORNERS.bInner, w, h), landmarkPx(lm, EYE_CORNERS.bOuter, w, h));
  return distance2(a, b);
}

export function projectedCanonicalEyeDistancePx(
  canonical: Float32Array,
  matrix: Float32Array,
  fovDeg: number,
  w: number,
  h: number,
): number {
  const [a, b] = canonicalEyeCenters(canonical);
  const pa = projectToPixels(transformPoint(matrix, a[0], a[1], a[2]), fovDeg, w, h);
  const pb = projectToPixels(transformPoint(matrix, b[0], b[1], b[2]), fovDeg, w, h);
  return distance2(pa, pb);
}

export function eyeFitK(
  canonical: Float32Array,
  matrix: Float32Array,
  lm: Float32Array,
  fovDeg: number,
  w: number,
  h: number,
): number {
  return projectedCanonicalEyeDistancePx(canonical, matrix, fovDeg, w, h) / observedEyeDistancePx(lm, w, h);
}

export function scaleFromIpd(ipdMm: number, canonicalIpd: number, k: number): number {
  return (ipdMm / canonicalIpd) * k;
}

export function glassesNodeScale(s: number): number {
  return 100 / s;
}

export function makeCalibration(level: CalibrationLevel, ipdMm: number, canonicalIpd: number, ks: number[], confidence: number): ScaleCalibration {
  const k = ks.length > 0 ? median(ks) : 1;
  return { level, ipdMm, scaleS: scaleFromIpd(ipdMm, canonicalIpd, k), confidence };
}

export const BADGE: Record<CalibrationLevel, string> = {
  aproximado: 'Tamanho aproximado',
  estimado: 'Tamanho estimado',
  calibrado: 'Tamanho calibrado',
};
