import { projectToPixels, transformPoint } from '../core/matrix';
import type { Vec2, Vec3 } from '../core/types';

export const RIGID_EYE_POINTS = [33, 133, 362, 263, 168, 6] as const;

export function canonicalCentroid(canonical: ArrayLike<number>, indices: readonly number[]): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const i of indices) {
    x += canonical[i * 3] ?? 0;
    y += canonical[i * 3 + 1] ?? 0;
    z += canonical[i * 3 + 2] ?? 0;
  }
  const n = indices.length || 1;
  return { x: x / n, y: y / n, z: z / n };
}

export function landmarkCentroidPx(landmarks: ArrayLike<number>, indices: readonly number[], w: number, h: number): Vec2 {
  let x = 0;
  let y = 0;
  for (const i of indices) {
    x += landmarks[i * 3] ?? 0;
    y += landmarks[i * 3 + 1] ?? 0;
  }
  const n = indices.length || 1;
  return { x: (x / n) * w, y: (y / n) * h };
}

export function unprojectAtDepth(px: Vec2, z: number, verticalFovDeg: number, width: number, height: number): Vec3 {
  const f = 1 / Math.tan((verticalFovDeg * Math.PI) / 360);
  const aspect = width / height;
  const ndcX = (px.x / width) * 2 - 1;
  const ndcY = 1 - (px.y / height) * 2;
  return {
    x: (ndcX * -z * aspect) / f,
    y: (ndcY * -z) / f,
    z,
  };
}

export function snapToPixel(
  matrix: Float32Array,
  canonicalPoint: Vec3,
  alvoPx: Vec2,
  verticalFovDeg: number,
  width: number,
  height: number,
): void {
  const atual = transformPoint(matrix, canonicalPoint.x, canonicalPoint.y, canonicalPoint.z);
  if (atual.z >= -1e-3) return;
  const novo = unprojectAtDepth(alvoPx, atual.z, verticalFovDeg, width, height);
  matrix[12] = (matrix[12] ?? 0) + novo.x - atual.x;
  matrix[13] = (matrix[13] ?? 0) + novo.y - atual.y;
}

export function projectAnchorPoint(matrix: ArrayLike<number>, p: Vec3, fov: number, w: number, h: number): Vec2 {
  return projectToPixels(transformPoint(matrix, p.x, p.y, p.z), fov, w, h);
}

export interface AlignmentInput {
  bridgePx: Vec2;
  noseTopPx: Vec2;
  noseLowPx: Vec2;
  lensAPx: Vec2;
  lensBPx: Vec2;
  pupilAPx: Vec2;
  pupilBPx: Vec2;
  ipdMm: number;
}

export interface Alignment {
  lateralMm: number;
  lensAsymmetryMm: number;
  mmPerPx: number;
}

export function measureAlignment(a: AlignmentInput): Alignment | null {
  const dpPx = Math.hypot(a.pupilBPx.x - a.pupilAPx.x, a.pupilBPx.y - a.pupilAPx.y);
  const nx = a.noseLowPx.x - a.noseTopPx.x;
  const ny = a.noseLowPx.y - a.noseTopPx.y;
  const linha = Math.hypot(nx, ny);
  if (dpPx < 1 || linha < 1) return null;
  const mmPerPx = a.ipdMm / dpPx;
  const lateralPx = Math.abs((a.bridgePx.x - a.noseTopPx.x) * ny - (a.bridgePx.y - a.noseTopPx.y) * nx) / linha;
  const pares = Math.abs(a.lensAPx.x - a.pupilAPx.x) < Math.abs(a.lensAPx.x - a.pupilBPx.x)
    ? [[a.lensAPx, a.pupilAPx], [a.lensBPx, a.pupilBPx]]
    : [[a.lensAPx, a.pupilBPx], [a.lensBPx, a.pupilAPx]];
  const dist = pares.map(([l, p]) => Math.abs((l?.x ?? 0) - (p?.x ?? 0)));
  return {
    lateralMm: lateralPx * mmPerPx,
    lensAsymmetryMm: Math.abs((dist[0] ?? 0) - (dist[1] ?? 0)) * mmPerPx,
    mmPerPx,
  };
}

export class RelativeJitter {
  private readonly xs: number[] = [];
  private readonly ys: number[] = [];
  private readonly ts: number[] = [];
  private readonly historico: number[] = [];
  private ultimaAmostra = -Infinity;

  constructor(
    private readonly janelaMs: number,
    private readonly maxHistorico = 600,
  ) {}

  push(t: number, dx: number, dy: number): void {
    this.ts.push(t);
    this.xs.push(dx);
    this.ys.push(dy);
    while (this.ts.length > 0 && t - (this.ts[0] ?? t) > this.janelaMs) {
      this.ts.shift();
      this.xs.shift();
      this.ys.shift();
    }
    const cobertura = t - (this.ts[0] ?? t);
    if (t - this.ultimaAmostra >= this.janelaMs && cobertura >= this.janelaMs * 0.9) {
      const v = this.rms();
      if (v !== null) {
        this.historico.push(v);
        if (this.historico.length > this.maxHistorico) this.historico.shift();
        this.ultimaAmostra = t;
      }
    }
  }

  resetHistory(): void {
    this.historico.length = 0;
    this.ultimaAmostra = -Infinity;
    this.clear();
  }

  get historyCount(): number {
    return this.historico.length;
  }

  historyMedian(): number | null {
    if (this.historico.length === 0) return null;
    const ord = [...this.historico].sort((a, b) => a - b);
    const meio = Math.floor(ord.length / 2);
    return ord.length % 2 === 1 ? (ord[meio] ?? null) : ((ord[meio - 1] ?? 0) + (ord[meio] ?? 0)) / 2;
  }

  clear(): void {
    this.ts.length = 0;
    this.xs.length = 0;
    this.ys.length = 0;
  }

  get count(): number {
    return this.ts.length;
  }

  rms(): number | null {
    if (this.ts.length < 10) return null;
    const desvio = (v: number[]) => {
      const m = v.reduce((s, x) => s + x, 0) / v.length;
      return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length);
    };
    return Math.hypot(desvio(this.xs), desvio(this.ys));
  }

  meanOffset(): Vec2 | null {
    if (this.ts.length < 10) return null;
    const m = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
    return { x: m(this.xs), y: m(this.ys) };
  }
}
