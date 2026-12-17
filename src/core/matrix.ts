import type { Vec2, Vec3 } from './types';

export function toColumnMajor(
  data: ArrayLike<number>,
  rowMajor: boolean,
  saida: Float32Array = new Float32Array(16),
): Float32Array {
  for (let linha = 0; linha < 4; linha++) {
    for (let coluna = 0; coluna < 4; coluna++) {
      const indiceColuna = coluna * 4 + linha;
      const indiceOrigem = rowMajor ? linha * 4 + coluna : indiceColuna;
      saida[indiceColuna] = data[indiceOrigem] ?? 0;
    }
  }
  return saida;
}

export function transformPoint(m: ArrayLike<number>, x: number, y: number, z: number): Vec3 {
  const e = (i: number) => m[i] ?? 0;
  return {
    x: e(0) * x + e(4) * y + e(8) * z + e(12),
    y: e(1) * x + e(5) * y + e(9) * z + e(13),
    z: e(2) * x + e(6) * y + e(10) * z + e(14),
  };
}

export function projectToPixels(p: Vec3, verticalFovDeg: number, width: number, height: number): Vec2 {
  const f = 1 / Math.tan((verticalFovDeg * Math.PI) / 360);
  const aspect = width / height;
  const ndcX = ((f / aspect) * p.x) / -p.z;
  const ndcY = (f * p.y) / -p.z;
  return {
    x: ((ndcX + 1) / 2) * width,
    y: ((1 - ndcY) / 2) * height,
  };
}

export interface EulerDeg {
  yaw: number;
  pitch: number;
  roll: number;
}

export function eulerYXZDeg(m: ArrayLike<number>): EulerDeg {
  const e = (i: number) => m[i] ?? 0;
  const sx = Math.hypot(e(0), e(1), e(2)) || 1;
  const sy = Math.hypot(e(4), e(5), e(6)) || 1;
  const sz = Math.hypot(e(8), e(9), e(10)) || 1;
  const m11 = e(0) / sx;
  const m13 = e(8) / sz;
  const m21 = e(1) / sx;
  const m22 = e(5) / sy;
  const m23 = e(9) / sz;
  const m31 = e(2) / sx;
  const m33 = e(10) / sz;
  const grau = 180 / Math.PI;
  const pitch = Math.asin(-Math.max(-1, Math.min(1, m23)));
  let yaw: number;
  let roll: number;
  if (Math.abs(m23) < 0.9999999) {
    yaw = Math.atan2(m13, m33);
    roll = Math.atan2(m21, m22);
  } else {
    yaw = Math.atan2(-m31, m11);
    roll = 0;
  }
  return { yaw: yaw * grau, pitch: pitch * grau, roll: roll * grau };
}

export function isValidMatrix(m: ArrayLike<number>): boolean {
  if (m.length !== 16) {
    return false;
  }
  for (let i = 0; i < 16; i++) {
    if (!Number.isFinite(m[i] ?? Number.NaN)) {
      return false;
    }
  }
  const sx = Math.hypot(m[0] ?? 0, m[1] ?? 0, m[2] ?? 0);
  return sx > 1e-6;
}

export function distance2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
