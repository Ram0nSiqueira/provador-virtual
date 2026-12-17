import { getBounds, type Document, type Node } from '@gltf-transform/core';
import { newMask, type Mask } from './raster';

export interface GlbMeasures {
  frontWidthMm: number;
  frontHeightMm: number;
  frontDepthMm: number;
  lensWidthMm: number;
  lensHeightMm: number;
  bridgeMm: number;
  templeReachMm: number;
  triangles: number;
  nodes: string[];
  textures: number;
  extensions: string[];
}

function find(doc: Document, nome: string): Node | undefined {
  return doc.getRoot().listNodes().find((n) => n.getName() === nome);
}

function worldVertices(node: Node): number[][] {
  const malha = node.getMesh();
  if (malha === null) {
    return [];
  }
  const m = node.getWorldMatrix();
  const saida: number[][] = [];
  for (const prim of malha.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    if (pos === null) continue;
    for (let i = 0; i < pos.getCount(); i++) {
      const [x = 0, y = 0, z = 0] = pos.getElement(i, []);
      saida.push([
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
      ]);
    }
  }
  return saida;
}

function triangles(doc: Document): number {
  let n = 0;
  for (const malha of doc.getRoot().listMeshes()) {
    for (const prim of malha.listPrimitives()) {
      const idx = prim.getIndices();
      n += idx !== null ? idx.getCount() / 3 : (prim.getAttribute('POSITION')?.getCount() ?? 0) / 3;
    }
  }
  return n;
}

export function measureGlb(doc: Document): GlbMeasures {
  const mm = 1000;
  const frente = find(doc, 'frame_front');
  const lenteE = find(doc, 'lens_left');
  const lenteD = find(doc, 'lens_right');
  const dobE = find(doc, 'hinge_left');
  const hasteE = find(doc, 'temple_left');
  const caixa = (n: Node | undefined) => (n === undefined ? null : getBounds(n));
  const bf = caixa(frente);
  const bl = caixa(lenteE);
  const br = caixa(lenteD);

  let profundidade = 0;
  if (frente !== undefined) {
    const zs = worldVertices(frente).filter((v) => Math.abs(v[0] ?? 0) < 0.004).map((v) => v[2] ?? 0);
    profundidade = zs.length > 0 ? (Math.max(...zs) - Math.min(...zs)) * mm : 0;
  }
  let alcance = 0;
  if (dobE !== undefined && hasteE !== undefined) {
    const w = dobE.getWorldMatrix();
    for (const v of worldVertices(hasteE)) {
      alcance = Math.max(alcance, Math.hypot((v[0] ?? 0) - w[12], (v[1] ?? 0) - w[13], (v[2] ?? 0) - w[14]));
    }
    alcance *= mm;
  }
  return {
    frontWidthMm: bf === null ? 0 : (bf.max[0] - bf.min[0]) * mm,
    frontHeightMm: bf === null ? 0 : (bf.max[1] - bf.min[1]) * mm,
    frontDepthMm: profundidade,
    lensWidthMm: bl === null ? 0 : (bl.max[0] - bl.min[0]) * mm,
    lensHeightMm: bl === null ? 0 : (bl.max[1] - bl.min[1]) * mm,
    bridgeMm: bl === null || br === null ? 0 : (bl.min[0] - br.max[0]) * mm,
    templeReachMm: alcance,
    triangles: triangles(doc),
    nodes: doc.getRoot().listNodes().map((n) => n.getName()),
    textures: doc.getRoot().listTextures().length,
    extensions: doc.getRoot().listExtensionsUsed().map((e) => e.extensionName),
  };
}

export function frontSilhouette(
  doc: Document,
  nomes: string[],
  pxPerM: number,
  origemX: number,
  origemY: number,
  width: number,
  height: number,
): Mask {
  const m = newMask(width, height);
  for (const nome of nomes) {
    const no = find(doc, nome);
    if (no === undefined) continue;
    const malha = no.getMesh();
    if (malha === null) continue;
    const verts = worldVertices(no).map((v) => ({ x: origemX + (v[0] ?? 0) * pxPerM, y: origemY - (v[1] ?? 0) * pxPerM }));
    for (const prim of malha.listPrimitives()) {
      const idx = prim.getIndices();
      const total = idx !== null ? idx.getCount() : verts.length;
      for (let t = 0; t < total; t += 3) {
        const ia = idx !== null ? idx.getScalar(t) : t;
        const ib = idx !== null ? idx.getScalar(t + 1) : t + 1;
        const ic = idx !== null ? idx.getScalar(t + 2) : t + 2;
        fillTriangle(m, verts[ia], verts[ib], verts[ic]);
      }
    }
  }
  return m;
}

function fillTriangle(m: Mask, a?: { x: number; y: number }, b?: { x: number; y: number }, c?: { x: number; y: number }): void {
  if (a === undefined || b === undefined || c === undefined) return;
  const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
  const maxX = Math.min(m.width - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
  const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
  const maxY = Math.min(m.height - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
  const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(area) < 1e-9) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const w0 = ((b.x - px) * (c.y - py) - (b.y - py) * (c.x - px)) / area;
      const w1 = ((c.x - px) * (a.y - py) - (c.y - py) * (a.x - px)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
        m.data[y * m.width + x] = 1;
      }
    }
  }
}
