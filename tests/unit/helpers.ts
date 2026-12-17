import { readFileSync } from 'node:fs';
import { projectToPixels, transformPoint } from '../../src/core/matrix';
import { parseObjVertices } from '../../src/tracking/fovFit';

export function poseMatrix(yawDeg: number, pitchDeg: number, rollDeg: number, tx: number, ty: number, tz: number) {
  const r = Math.PI / 180;
  const [cy, sy] = [Math.cos(yawDeg * r), Math.sin(yawDeg * r)];
  const [cx, sx] = [Math.cos(pitchDeg * r), Math.sin(pitchDeg * r)];
  const [cz, sz] = [Math.cos(rollDeg * r), Math.sin(rollDeg * r)];
  const m11 = cy * cz + sy * sx * sz;
  const m12 = -cy * sz + sy * sx * cz;
  const m13 = sy * cx;
  const m21 = cx * sz;
  const m22 = cx * cz;
  const m23 = -sx;
  const m31 = -sy * cz + cy * sx * sz;
  const m32 = sy * sz + cy * sx * cz;
  const m33 = cy * cx;
  return new Float32Array([m11, m21, m31, 0, m12, m22, m32, 0, m13, m23, m33, 0, tx, ty, tz, 1]);
}

export function canonicalVertices(): Float32Array {
  return parseObjVertices(readFileSync('public/models/canonical_face_model.obj', 'utf8'));
}

export function syntheticLandmarks(
  canonical: Float32Array,
  matrix: Float32Array,
  fovDeg: number,
  width: number,
  height: number,
): Float32Array {
  const n = canonical.length / 3;
  const saida = new Float32Array(478 * 3);
  for (let i = 0; i < n; i++) {
    const p = transformPoint(matrix, canonical[i * 3] ?? 0, canonical[i * 3 + 1] ?? 0, canonical[i * 3 + 2] ?? 0);
    const px = projectToPixels(p, fovDeg, width, height);
    saida[i * 3] = px.x / width;
    saida[i * 3 + 1] = px.y / height;
    saida[i * 3 + 2] = 0;
  }
  return saida;
}

export function setPoint(landmarks: Float32Array, index: number, xPx: number, yPx: number, width: number, height: number) {
  landmarks[index * 3] = xPx / width;
  landmarks[index * 3 + 1] = yPx / height;
}

export function eyeLandmarks(opts: {
  width: number;
  height: number;
  centersPx: number;
  irisPx: number;
  eyeOpen?: number;
  verticalContour?: boolean;
}): Float32Array {
  const { width, height, centersPx, irisPx } = opts;
  const lm = new Float32Array(478 * 3);
  const cx = width / 2;
  const cy = height / 2;
  const ax = cx - centersPx / 2;
  const bx = cx + centersPx / 2;
  const raio = irisPx / 2;
  setPoint(lm, 468, ax, cy, width, height);
  setPoint(lm, 473, bx, cy, width, height);
  const contorno = (base: number, x: number) => {
    if (opts.verticalContour === true) {
      setPoint(lm, base, x, cy - raio, width, height);
      setPoint(lm, base + 1, x + raio, cy, width, height);
      setPoint(lm, base + 2, x, cy + raio, width, height);
      setPoint(lm, base + 3, x - raio, cy, width, height);
    } else {
      setPoint(lm, base, x + raio, cy, width, height);
      setPoint(lm, base + 1, x, cy - raio, width, height);
      setPoint(lm, base + 2, x - raio, cy, width, height);
      setPoint(lm, base + 3, x, cy + raio, width, height);
    }
  };
  contorno(469, ax);
  contorno(474, bx);
  const larguraOlho = irisPx * 2.5;
  const abertura = (opts.eyeOpen ?? 0.35) * larguraOlho;
  setPoint(lm, 33, ax - larguraOlho / 2, cy, width, height);
  setPoint(lm, 133, ax + larguraOlho / 2, cy, width, height);
  setPoint(lm, 362, bx - larguraOlho / 2, cy, width, height);
  setPoint(lm, 263, bx + larguraOlho / 2, cy, width, height);
  setPoint(lm, 159, ax, cy - abertura / 2, width, height);
  setPoint(lm, 145, ax, cy + abertura / 2, width, height);
  setPoint(lm, 386, bx, cy - abertura / 2, width, height);
  setPoint(lm, 374, bx, cy + abertura / 2, width, height);
  return lm;
}
