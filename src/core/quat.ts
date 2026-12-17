export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface Pose {
  px: number;
  py: number;
  pz: number;
  q: Quat;
  scale: number;
}

export function quatFromMatrix(m: ArrayLike<number>): { q: Quat; scale: number } {
  const e = (i: number) => m[i] ?? 0;
  const sx = Math.hypot(e(0), e(1), e(2)) || 1;
  const sy = Math.hypot(e(4), e(5), e(6)) || 1;
  const sz = Math.hypot(e(8), e(9), e(10)) || 1;
  const m11 = e(0) / sx;
  const m21 = e(1) / sx;
  const m31 = e(2) / sx;
  const m12 = e(4) / sy;
  const m22 = e(5) / sy;
  const m32 = e(6) / sy;
  const m13 = e(8) / sz;
  const m23 = e(9) / sz;
  const m33 = e(10) / sz;
  const traco = m11 + m22 + m33;
  let q: Quat;
  if (traco > 0) {
    const s = 0.5 / Math.sqrt(traco + 1);
    q = { w: 0.25 / s, x: (m32 - m23) * s, y: (m13 - m31) * s, z: (m21 - m12) * s };
  } else if (m11 > m22 && m11 > m33) {
    const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
    q = { w: (m32 - m23) / s, x: 0.25 * s, y: (m12 + m21) / s, z: (m13 + m31) / s };
  } else if (m22 > m33) {
    const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
    q = { w: (m13 - m31) / s, x: (m12 + m21) / s, y: 0.25 * s, z: (m23 + m32) / s };
  } else {
    const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
    q = { w: (m21 - m12) / s, x: (m13 + m31) / s, y: (m23 + m32) / s, z: 0.25 * s };
  }
  return { q: normalize(q), scale: (sx + sy + sz) / 3 };
}

export function normalize(q: Quat): Quat {
  const n = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / n, y: q.y / n, z: q.z / n, w: q.w / n };
}

export function dot(a: Quat, b: Quat): number {
  return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
}

export function angleBetweenDeg(a: Quat, b: Quat): number {
  const d = Math.min(1, Math.abs(dot(normalize(a), normalize(b))));
  return (2 * Math.acos(d) * 180) / Math.PI;
}

export function poseFromMatrix(m: ArrayLike<number>): Pose {
  const { q, scale } = quatFromMatrix(m);
  return { px: m[12] ?? 0, py: m[13] ?? 0, pz: m[14] ?? 0, q, scale };
}

export function poseToMatrix(p: Pose, out: Float32Array = new Float32Array(16)): Float32Array {
  const { x, y, z, w } = p.q;
  const s = p.scale;
  out[0] = (1 - 2 * (y * y + z * z)) * s;
  out[1] = 2 * (x * y + z * w) * s;
  out[2] = 2 * (x * z - y * w) * s;
  out[3] = 0;
  out[4] = 2 * (x * y - z * w) * s;
  out[5] = (1 - 2 * (x * x + z * z)) * s;
  out[6] = 2 * (y * z + x * w) * s;
  out[7] = 0;
  out[8] = 2 * (x * z + y * w) * s;
  out[9] = 2 * (y * z - x * w) * s;
  out[10] = (1 - 2 * (x * x + y * y)) * s;
  out[11] = 0;
  out[12] = p.px;
  out[13] = p.py;
  out[14] = p.pz;
  out[15] = 1;
  return out;
}
