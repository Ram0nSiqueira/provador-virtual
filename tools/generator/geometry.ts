import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GeneratorParams } from './params';
import type { Point } from './raster';
import type { FrontSegmentation } from './segment';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface GeneratedModel {
  front: THREE.BufferGeometry;
  lensLeft: THREE.BufferGeometry;
  lensRight: THREE.BufferGeometry;
  templeLeft: THREE.BufferGeometry;
  templeRight: THREE.BufferGeometry;
  hingeLeft: Vec3;
  hingeRight: Vec3;
  hingePitchDeg: number;
  noseRest: Vec3;
  earRestLocal: Vec3;
  mmPerPx: number;
  outlineMm: Point[];
  lensMm: Point[];
}

export function toMm(p: Point, seg: FrontSegmentation, k: number): Point {
  return { x: (p.x - seg.axisX) * k, y: -(p.y - seg.lensCenterY) * k };
}

export function bendPoint(x: number, z: number, raio: number): { x: number; z: number } {
  if (!Number.isFinite(raio) || raio <= 0) {
    return { x, z };
  }
  const t = x / raio;
  return { x: (raio + z) * Math.sin(t), z: (raio + z) * Math.cos(t) - raio };
}

function bendGeometry(g: THREE.BufferGeometry, raio: number): void {
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const b = bendPoint(pos.getX(i), pos.getZ(i), raio);
    pos.setX(i, b.x);
    pos.setZ(i, b.z);
  }
  pos.needsUpdate = true;
}

function finish(g: THREE.BufferGeometry, creaseDeg: number): THREE.BufferGeometry {
  const semIndice = g.index === null ? g : g.toNonIndexed();
  semIndice.deleteAttribute('uv');
  const vincado = toCreasedNormals(semIndice, (creaseDeg * Math.PI) / 180);
  return mergeVertices(vincado, 1e-4);
}

function signedArea(p: Point[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i] as Point;
    const b = p[(i + 1) % p.length] as Point;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

function ccw(p: Point[]): Point[] {
  return signedArea(p) >= 0 ? p : p.slice().reverse();
}

function cw(p: Point[]): Point[] {
  return signedArea(p) < 0 ? p : p.slice().reverse();
}

function mirrorX(p: Point[]): Point[] {
  return p.map((q) => ({ x: -q.x, y: q.y }));
}

function centroidOf(p: Point[]): Point {
  let sx = 0;
  let sy = 0;
  for (const q of p) {
    sx += q.x;
    sy += q.y;
  }
  return { x: sx / p.length, y: sy / p.length };
}

function growAroundCenter(p: Point[], mm: number): Point[] {
  const c = centroidOf(p);
  return p.map((q) => {
    const dx = q.x - c.x;
    const dy = q.y - c.y;
    const r = Math.hypot(dx, dy) || 1;
    return { x: c.x + (dx * (r + mm)) / r, y: c.y + (dy * (r + mm)) / r };
  });
}

function buildFront(outline: Point[], lens: Point[], params: GeneratorParams): THREE.BufferGeometry {
  const forma = new THREE.Shape(ccw(outline).map((p) => new THREE.Vector2(p.x, p.y)));
  for (const furo of [lens, mirrorX(lens)]) {
    forma.holes.push(new THREE.Path(cw(furo).map((p) => new THREE.Vector2(p.x, p.y))));
  }
  const chanfro = params.bevelMm;
  const g = new THREE.ExtrudeGeometry(forma, {
    depth: Math.max(0.1, params.frontThicknessMm - 2 * chanfro),
    bevelEnabled: true,
    bevelThickness: chanfro,
    bevelSize: chanfro,
    bevelOffset: -chanfro,
    bevelSegments: 3,
    steps: 1,
  });
  g.translate(0, 0, chanfro);
  return g;
}

function buildLens(contorno: Point[], params: GeneratorParams): THREE.BufferGeometry {
  const borda = growAroundCenter(contorno, params.lensGrooveMm);
  const c = centroidOf(borda);
  const raioCurva = (0.53 / params.lensBaseCurve) * 1000;
  const sag = (r: number) => raioCurva - Math.sqrt(Math.max(0, raioCurva * raioCurva - r * r));
  const raioMax = Math.max(...borda.map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
  const zCentro = Math.min(params.frontThicknessMm * 0.5 + sag(raioMax) / 2, params.frontThicknessMm - 0.5);
  const aneis = 10;
  const n = borda.length;
  const posicoes: number[] = [c.x, c.y, zCentro];
  for (let a = 1; a <= aneis; a++) {
    const f = a / aneis;
    for (const p of borda) {
      const x = c.x + (p.x - c.x) * f;
      const y = c.y + (p.y - c.y) * f;
      posicoes.push(x, y, zCentro - sag(Math.hypot(x - c.x, y - c.y)));
    }
  }
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    indices.push(0, 1 + i, 1 + ((i + 1) % n));
  }
  for (let a = 1; a < aneis; a++) {
    const base = 1 + (a - 1) * n;
    const prox = 1 + a * n;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      indices.push(base + i, prox + i, prox + j, base + i, prox + j, base + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
  g.setIndex(indices);
  if (signedArea(borda) < 0) {
    const idx = g.index as THREE.BufferAttribute;
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, b);
    }
  }
  return g;
}

interface TempleShape {
  geometry: THREE.BufferGeometry;
  earRest: Vec3;
}

function buildTemple(alturaInicial: number, params: GeneratorParams): TempleShape {
  const L = params.templeLengthMm;
  const Lb = L * params.templeBendStartRatio;
  const dobra = (-params.templeBendDeg * Math.PI) / 180;
  const amostras = 48;
  const centro: { u: number; v: number; h: number; nu: number; nv: number }[] = [];
  for (let i = 0; i <= amostras; i++) {
    const s = (i / amostras) * L;
    let u: number;
    let v: number;
    let du: number;
    let dv: number;
    if (s <= Lb) {
      u = s;
      v = 0;
      du = 1;
      dv = 0;
    } else {
      const resto = s - Lb;
      const ang = dobra * Math.min(1, resto / 12);
      u = Lb + resto * Math.cos(dobra * 0.6);
      v = resto * Math.sin(dobra * 0.6) * (0.4 + 0.6 * Math.min(1, resto / 20));
      du = Math.cos(ang);
      dv = Math.sin(ang);
    }
    const f = s / L;
    let h: number;
    if (f < 0.45) {
      h = alturaInicial + (params.templeMidHeightMm - alturaInicial) * (f / 0.45);
    } else if (s <= Lb) {
      h = params.templeMidHeightMm + (params.templeTipHeightMm - params.templeMidHeightMm) * ((s - L * 0.45) / (Lb - L * 0.45));
    } else {
      h = params.templeTipHeightMm;
    }
    centro.push({ u, v, h, nu: -dv, nv: du });
  }
  const topo = centro.map((c) => new THREE.Vector2(c.u + (c.nu * c.h) / 2, c.v + (c.nv * c.h) / 2));
  const base = centro.map((c) => new THREE.Vector2(c.u - (c.nu * c.h) / 2, c.v - (c.nv * c.h) / 2)).reverse();
  const forma = new THREE.Shape([...topo, ...base]);
  const chanfro = Math.min(0.6, params.templeThicknessMm / 4);
  const g = new THREE.ExtrudeGeometry(forma, {
    depth: Math.max(0.1, params.templeThicknessMm - 2 * chanfro),
    bevelEnabled: true,
    bevelThickness: chanfro,
    bevelSize: chanfro,
    bevelOffset: -chanfro,
    bevelSegments: 2,
    steps: 1,
  });
  g.translate(0, 0, chanfro - params.templeThicknessMm / 2);
  const m = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
  g.applyMatrix4(m);
  const pontoDobra = centro.reduce((melhor, c) => (Math.abs(c.u - Lb) < Math.abs(melhor.u - Lb) ? c : melhor));
  return {
    geometry: g,
    earRest: { x: 0, y: pontoDobra.v - pontoDobra.h / 2, z: -pontoDobra.u },
  };
}

export function buildModel(seg: FrontSegmentation, params: GeneratorParams): GeneratedModel {
  const k = params.frontWidthMm / seg.frontWidthPx;
  const outlineMm = seg.outline.map((p) => toMm(p, seg, k));
  const lensMm = seg.lensOutline.map((p) => toMm(p, seg, k));
  const meiaLargura = params.frontWidthMm / 2;
  const raio = params.wrapAngleDeg > 0 ? meiaLargura / ((params.wrapAngleDeg * Math.PI) / 180) : Infinity;

  const front = buildFront(outlineMm, lensMm, params);
  bendGeometry(front, raio);

  const lensRight = buildLens(lensMm, params);
  const lensLeft = buildLens(mirrorX(lensMm), params);
  bendGeometry(lensRight, raio);
  bendGeometry(lensLeft, raio);

  const alturaPonta = seg.endPieceHeightPx * k;
  const templo = buildTemple(alturaPonta * params.templeHeightRatio, params);
  const templeLeft = templo.geometry;
  const templeRight = templo.geometry.clone();
  templeRight.scale(-1, 1, 1);
  const idx = templeRight.index;
  if (idx !== null) {
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, b);
    }
  } else {
    const pos = templeRight.getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) {
      for (const eixo of [0, 1, 2]) {
        const a = pos.getComponent(i + 1, eixo);
        pos.setComponent(i + 1, eixo, pos.getComponent(i + 2, eixo));
        pos.setComponent(i + 2, eixo, a);
      }
    }
  }

  const yDobradica = -(seg.hingeY - seg.lensCenterY) * k;
  const xDobradica = meiaLargura - params.templeThicknessMm / 2 - 0.6;
  const dob = bendPoint(xDobradica, -0.3, raio);
  const yNariz = -(seg.bridgeBottomY - seg.lensCenterY) * k;

  return {
    front: finish(front, 35),
    lensLeft: finish(lensLeft, 80),
    lensRight: finish(lensRight, 80),
    templeLeft: finish(templeLeft, 35),
    templeRight: finish(templeRight, 35),
    hingeLeft: { x: dob.x, y: yDobradica, z: dob.z },
    hingeRight: { x: -dob.x, y: yDobradica, z: dob.z },
    hingePitchDeg: -params.pantoscopicDeg,
    noseRest: { x: 0, y: yNariz, z: params.frontThicknessMm * 0.3 },
    earRestLocal: templo.earRest,
    mmPerPx: k,
    outlineMm,
    lensMm,
  };
}
