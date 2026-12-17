import { distance2 } from '../core/matrix';
import type { Vec2 } from '../core/types';

export const LM = {
  irisCenterA: 468,
  irisContourA: [469, 470, 471, 472],
  irisCenterB: 473,
  irisContourB: [474, 475, 476, 477],
  eyeAOuter: 33,
  eyeAInner: 133,
  eyeBInner: 362,
  eyeBOuter: 263,
  lidAUpper: 159,
  lidALower: 145,
  lidBUpper: 386,
  lidBLower: 374,
  noseBridgeTop: 168,
  noseBridge: 6,
  noseTip: 1,
  faceSideA: 234,
  faceSideB: 454,
  forehead: 10,
  chin: 152,
} as const;

export function pixel(landmarks: Float32Array, index: number, width: number, height: number): Vec2 {
  return {
    x: (landmarks[index * 3] ?? Number.NaN) * width,
    y: (landmarks[index * 3 + 1] ?? Number.NaN) * height,
  };
}

export function eyeCornerDistancePx(landmarks: Float32Array, width: number, height: number): number {
  return distance2(pixel(landmarks, LM.eyeAOuter, width, height), pixel(landmarks, LM.eyeBOuter, width, height));
}

export function eyeOpenRatios(landmarks: Float32Array, width: number, height: number): [number, number] {
  const p = (i: number) => pixel(landmarks, i, width, height);
  const aberturaA = distance2(p(LM.lidAUpper), p(LM.lidALower)) / distance2(p(LM.eyeAOuter), p(LM.eyeAInner));
  const aberturaB = distance2(p(LM.lidBUpper), p(LM.lidBLower)) / distance2(p(LM.eyeBInner), p(LM.eyeBOuter));
  return [aberturaA, aberturaB];
}

export function horizontalIrisDiameterPx(
  landmarks: Float32Array,
  contour: readonly number[],
  width: number,
  height: number,
): number {
  const p = (i: number) => pixel(landmarks, contour[i] ?? 0, width, height);
  const par1a = p(0);
  const par1b = p(2);
  const par2a = p(1);
  const par2b = p(3);
  const horizontal1 = Math.abs(par1a.x - par1b.x) >= Math.abs(par1a.y - par1b.y);
  if (horizontal1) {
    return distance2(par1a, par1b);
  }
  return distance2(par2a, par2b);
}

export interface IrisMeasure {
  centersPx: number;
  diameterPx: number;
  ipdMm: number;
}

export function irisIpd(landmarks: Float32Array, width: number, height: number, irisMm: number): IrisMeasure {
  const centroA = pixel(landmarks, LM.irisCenterA, width, height);
  const centroB = pixel(landmarks, LM.irisCenterB, width, height);
  const centersPx = distance2(centroA, centroB);
  const diametroA = horizontalIrisDiameterPx(landmarks, LM.irisContourA, width, height);
  const diametroB = horizontalIrisDiameterPx(landmarks, LM.irisContourB, width, height);
  const diameterPx = (diametroA + diametroB) / 2;
  return { centersPx, diameterPx, ipdMm: (centersPx / diameterPx) * irisMm };
}

export function relativeFaceSize(landmarks: Float32Array, width: number, height: number): number {
  return eyeCornerDistancePx(landmarks, width, height) / width;
}

const PONTOS_ESSENCIAIS = [33, 263, 168, 234, 454, 10, 152];

export function isPartialFace(landmarks: Float32Array, margem: number): boolean {
  for (const i of PONTOS_ESSENCIAIS) {
    const x = landmarks[i * 3] ?? -1;
    const y = landmarks[i * 3 + 1] ?? -1;
    if (x < margem || x > 1 - margem || y < margem || y > 1 - margem) {
      return true;
    }
  }
  return false;
}

export function faceBoxNormalized(landmarks: Float32Array): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < 468; i++) {
    const x = landmarks[i * 3] ?? 0;
    const y = landmarks[i * 3 + 1] ?? 0;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}
