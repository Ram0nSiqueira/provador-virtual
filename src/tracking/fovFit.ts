import { projectToPixels, transformPoint } from '../core/matrix';
import { eyeCornerDistancePx } from './faceMetrics';

export interface FovSample {
  landmarks: Float32Array;
  matrixColumnMajor: Float32Array;
  width: number;
  height: number;
}

export interface FovFitResult {
  bestFovDeg: number;
  meanErrorPx: number;
  errorRatio: number;
  curve: { fovDeg: number; errorRatio: number }[];
}

interface Prepared {
  pontos: Float32Array;
  alvo: Float32Array;
  width: number;
  height: number;
  escalaOlhos: number;
}

export const RIGID_LANDMARKS = [33, 133, 362, 263, 168, 6, 197, 195, 5, 4, 1, 10, 151, 9, 234, 454, 127, 356, 70, 300];

function prepare(sample: FovSample, canonical: Float32Array, indices: readonly number[]): Prepared {
  const count = indices.length;
  const pontos = new Float32Array(count * 3);
  const alvo = new Float32Array(count * 2);
  for (let k = 0; k < count; k++) {
    const i = indices[k] ?? 0;
    const p = transformPoint(
      sample.matrixColumnMajor,
      canonical[i * 3] ?? 0,
      canonical[i * 3 + 1] ?? 0,
      canonical[i * 3 + 2] ?? 0,
    );
    pontos[k * 3] = p.x;
    pontos[k * 3 + 1] = p.y;
    pontos[k * 3 + 2] = p.z;
    alvo[k * 2] = (sample.landmarks[i * 3] ?? 0) * sample.width;
    alvo[k * 2 + 1] = (sample.landmarks[i * 3 + 1] ?? 0) * sample.height;
  }
  return {
    pontos,
    alvo,
    width: sample.width,
    height: sample.height,
    escalaOlhos: eyeCornerDistancePx(sample.landmarks, sample.width, sample.height),
  };
}

function errorFor(prep: Prepared, count: number, fovDeg: number): number {
  let soma = 0;
  for (let i = 0; i < count; i++) {
    const proj = projectToPixels(
      { x: prep.pontos[i * 3] ?? 0, y: prep.pontos[i * 3 + 1] ?? 0, z: prep.pontos[i * 3 + 2] ?? 0 },
      fovDeg,
      prep.width,
      prep.height,
    );
    soma += Math.hypot(proj.x - (prep.alvo[i * 2] ?? 0), proj.y - (prep.alvo[i * 2 + 1] ?? 0));
  }
  return soma / count;
}

export function fitFov(
  samples: readonly FovSample[],
  canonical: Float32Array,
  minDeg: number,
  maxDeg: number,
  stepDeg: number,
  indices?: readonly number[],
): FovFitResult | null {
  const todos = Math.floor(canonical.length / 3);
  const lista = indices ?? Array.from({ length: todos }, (_, i) => i);
  const count = lista.length;
  if (samples.length === 0 || count === 0) {
    return null;
  }
  const preparados = samples.map((s) => prepare(s, canonical, lista));
  const curve: { fovDeg: number; errorRatio: number }[] = [];
  let melhor = { fovDeg: Number.NaN, errorPx: Number.POSITIVE_INFINITY, errorRatio: Number.POSITIVE_INFINITY };
  const passos = Math.round((maxDeg - minDeg) / stepDeg);
  for (let k = 0; k <= passos; k++) {
    const fovDeg = minDeg + k * stepDeg;
    let somaPx = 0;
    let somaRazao = 0;
    for (const prep of preparados) {
      const erro = errorFor(prep, count, fovDeg);
      somaPx += erro;
      somaRazao += erro / prep.escalaOlhos;
    }
    const errorRatio = somaRazao / preparados.length;
    curve.push({ fovDeg, errorRatio });
    if (errorRatio < melhor.errorRatio) {
      melhor = { fovDeg, errorPx: somaPx / preparados.length, errorRatio };
    }
  }
  return { bestFovDeg: melhor.fovDeg, meanErrorPx: melhor.errorPx, errorRatio: melhor.errorRatio, curve };
}

export function parseObjVertices(text: string): Float32Array {
  const valores: number[] = [];
  for (const linha of text.split('\n')) {
    const partes = linha.trim().split(/\s+/);
    if (partes[0] === 'v' && partes.length >= 4) {
      valores.push(Number(partes[1]), Number(partes[2]), Number(partes[3]));
    }
  }
  return new Float32Array(valores);
}

export function parseObjTriangles(text: string): Uint16Array {
  const indices: number[] = [];
  for (const linha of text.split('\n')) {
    const partes = linha.trim().split(/\s+/);
    if (partes[0] === 'f' && partes.length >= 4) {
      for (let i = 1; i <= 3; i++) {
        indices.push(Number((partes[i] ?? '1').split('/')[0]) - 1);
      }
    }
  }
  return new Uint16Array(indices);
}
