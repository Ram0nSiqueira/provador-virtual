export type V3 = [number, number, number];

export interface GlassesAnchors {
  noseRestM: V3;
  earRestLeftM: V3;
  earRestRightM: V3;
  hingeLeftM: V3;
  hingeRightM: V3;
  templeThicknessM: number;
  lensBackZM: number;
}

export interface SeatingConfig {
  pupilDropCm: number;
  earBelowEyeCm: number;
  noseGapCm: number;
  maxPitchDeg: number;
  maxSplayDeg: number;
  warnSplayDeg: number;
  headMarginCm: number;
  corneaAheadOfEyeCm: number;
}

export interface SeatingResult {
  positionCm: V3;
  pitchDeg: number;
  nodeScale: number;
  splayLeftDeg: number;
  splayRightDeg: number;
  splayNeededDeg: number;
  splayLimited: boolean;
  narrowFrameWarning: boolean;
  vertexDistanceMm: number;
  noseContact: V3;
}

interface FaceRefs {
  eyeY: number;
  eyeZ: number;
  noseProfile: { y: number; z: number }[];
  headHalfWidth: (y: number, z: number) => number;
}

export function faceRefs(canonical: Float32Array): FaceRefs {
  const v = (i: number): V3 => [canonical[i * 3] ?? 0, canonical[i * 3 + 1] ?? 0, canonical[i * 3 + 2] ?? 0];
  const olhos = [33, 133, 362, 263].map(v);
  const eyeY = olhos.reduce((s, p) => s + p[1], 0) / 4;
  const eyeZ = olhos.reduce((s, p) => s + p[2], 0) / 4;
  const total = Math.floor(canonical.length / 3);
  const perfil: { y: number; z: number }[] = [];
  for (let i = 0; i < total; i++) {
    const p = v(i);
    if (Math.abs(p[0]) < 0.05) perfil.push({ y: p[1], z: p[2] });
  }
  perfil.sort((a, b) => a.y - b.y);
  const headHalfWidth = (y: number, z: number) => {
    let maior = 0;
    for (let i = 0; i < total; i++) {
      const p = v(i);
      if (Math.abs(p[1] - y) < 1.2 && p[2] <= z + 1.5) maior = Math.max(maior, Math.abs(p[0]));
    }
    return maior;
  };
  return { eyeY, eyeZ, noseProfile: perfil, headHalfWidth };
}

export function noseZAt(perfil: { y: number; z: number }[], y: number): number {
  if (perfil.length === 0) return 0;
  const primeiro = perfil[0] as { y: number; z: number };
  const ultimo = perfil[perfil.length - 1] as { y: number; z: number };
  if (y <= primeiro.y) return primeiro.z;
  if (y >= ultimo.y) return ultimo.z;
  for (let i = 1; i < perfil.length; i++) {
    const a = perfil[i - 1] as { y: number; z: number };
    const b = perfil[i] as { y: number; z: number };
    if (y <= b.y) {
      const t = (y - a.y) / (b.y - a.y || 1);
      return a.z + (b.z - a.z) * t;
    }
  }
  return ultimo.z;
}

function rotX(p: V3, graus: number): V3 {
  const a = (graus * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}

function scaled(p: V3, k: number): V3 {
  return [p[0] * k, p[1] * k, p[2] * k];
}

export function seatGlasses(anchors: GlassesAnchors, refs: FaceRefs, s: number, cfg: SeatingConfig): SeatingResult {
  const k = 100 / s;
  const ty = refs.eyeY - cfg.pupilDropCm;
  const orelha = scaled([0, (anchors.earRestLeftM[1] + anchors.earRestRightM[1]) / 2, (anchors.earRestLeftM[2] + anchors.earRestRightM[2]) / 2], k);
  const alvoOrelha = refs.eyeY - cfg.earBelowEyeCm;
  let pitch = 0;
  let melhor = Infinity;
  for (let a = -cfg.maxPitchDeg; a <= cfg.maxPitchDeg + 1e-9; a += 0.1) {
    const erro = Math.abs(rotX(orelha, a)[1] + ty - alvoOrelha);
    if (erro < melhor) {
      melhor = erro;
      pitch = a;
    }
  }
  const nariz = rotX(scaled(anchors.noseRestM, k), pitch);
  const yNariz = nariz[1] + ty;
  const zContato = noseZAt(refs.noseProfile, yNariz) + cfg.noseGapCm;
  const tz = zContato - nariz[2];

  const dob = rotX(scaled(anchors.hingeLeftM, k), pitch);
  const hx = dob[0];
  const hy = dob[1] + ty;
  const hz = dob[2] + tz;
  const zLado = Math.min(hz - 3, -1.5);
  const metadeCabeca = refs.headHalfWidth(hy, zLado);
  const espessura = anchors.templeThicknessM * k;
  const folga = metadeCabeca + cfg.headMarginCm + espessura / 2 - hx;
  const necessario = folga <= 0 ? 0 : (Math.atan2(folga, hz - zLado) * 180) / Math.PI;
  const aplicado = Math.min(necessario, cfg.maxSplayDeg);

  const lenteZ = rotX([0, 0, anchors.lensBackZM * k], pitch)[2] + tz;
  const cornea = refs.eyeZ + cfg.corneaAheadOfEyeCm;

  return {
    positionCm: [0, ty, tz],
    pitchDeg: pitch,
    nodeScale: k,
    splayLeftDeg: aplicado,
    splayRightDeg: aplicado,
    splayNeededDeg: necessario,
    splayLimited: necessario > cfg.maxSplayDeg,
    narrowFrameWarning: necessario > cfg.warnSplayDeg,
    vertexDistanceMm: (lenteZ - cornea) * 10 * s,
    noseContact: [0, yNariz, zContato],
  };
}
