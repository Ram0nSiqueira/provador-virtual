import { describe, expect, it } from 'vitest';
import { bendPoint } from '../../tools/generator/geometry';
import { defaultParams, parseParamArgs } from '../../tools/generator/params';
import {
  components,
  convexHull,
  count,
  dilate,
  erode,
  fillHoles,
  iou,
  newMask,
  polygonArea,
  rasterizePolygons,
  simplify,
  traceOuter,
  type Rgb,
} from '../../tools/generator/raster';
import { segmentFront } from '../../tools/generator/segment';
import { validateManifest } from '../../src/products/manifest';

function rect(w: number, h: number, x0: number, y0: number, x1: number, y1: number) {
  const m = newMask(w, h);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.data[y * w + x] = 1;
  return m;
}

function synthetic(): Rgb {
  const width = 400;
  const height = 200;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let cor = [245, 238, 230];
      if (x >= 20 && x <= 380 && y >= 60 && y <= 140) cor = [20, 20, 22];
      for (const cx of [120, 280]) {
        if (((x - cx) / 50) ** 2 + ((y - 100) / 30) ** 2 <= 1) cor = [75, 84, 95];
      }
      const i = (y * width + x) * 4;
      data[i] = cor[0] ?? 0;
      data[i + 1] = cor[1] ?? 0;
      data[i + 2] = cor[2] ?? 0;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

describe('raster', () => {
  it('erosão e dilatação', () => {
    const m = rect(20, 20, 5, 5, 14, 14);
    expect(count(dilate(m, 1))).toBe(144);
    expect(count(erode(m, 1))).toBe(64);
  });

  it('componentes ordenados por tamanho', () => {
    const m = rect(30, 10, 0, 0, 4, 4);
    for (let y = 0; y < 3; y++) for (let x = 20; x < 23; x++) m.data[y * 30 + x] = 1;
    const c = components(m);
    expect(c.map(count)).toEqual([25, 9]);
  });

  it('preenche buracos', () => {
    const m = rect(20, 20, 2, 2, 17, 17);
    for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) m.data[y * 20 + x] = 0;
    expect(count(fillHoles(m))).toBe(256);
  });

  it('casco convexo e área', () => {
    const casco = convexHull([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
      { x: 5, y: 5 },
    ]);
    expect(casco.length).toBe(4);
    expect(Math.abs(polygonArea(casco))).toBe(100);
  });

  it('contorno de um retângulo e simplificação', () => {
    const contorno = traceOuter(rect(20, 20, 3, 4, 12, 9));
    expect(contorno.length).toBeGreaterThan(20);
    expect(simplify(contorno, 0.5).length).toBeLessThanOrEqual(5);
  });

  it('rasteriza polígono e calcula IoU', () => {
    const p = rasterizePolygons([[{ x: 3, y: 4 }, { x: 13, y: 4 }, { x: 13, y: 10 }, { x: 3, y: 10 }]], 20, 20);
    const r = rect(20, 20, 3, 4, 12, 9);
    expect(iou(p, r)).toBe(1);
    expect(iou(newMask(5, 5), newMask(5, 5))).toBe(0);
  });
});

describe('segmentação da foto frontal', () => {
  const seg = segmentFront(synthetic());

  it('acha o eixo de simetria no meio da ponte', () => {
    expect(seg.axisX).toBeCloseTo(200.5, 1);
  });

  it('mede lente, ponte e frente em pixels', () => {
    expect(seg.lensWidthPx).toBeCloseTo(100, -1);
    expect(seg.lensHeightPx).toBeCloseTo(60, -1);
    expect(seg.bridgePx).toBeCloseTo(60, -1);
    expect(seg.frontWidthPx).toBeCloseTo(361, -1);
    expect(seg.touchesLeft || seg.touchesRight).toBe(false);
  });

  it('lê as cores', () => {
    expect(seg.frameColor[0]).toBeLessThan(40);
    expect(seg.lensColor[2]).toBeGreaterThan(seg.lensColor[0]);
  });
});

describe('parâmetros e curvatura', () => {
  it('lê parâmetros da linha de comando', () => {
    const p = parseParamArgs(['--frontWidthMm=150', '--outra=3', '--wrapAngleDeg=0'], defaultParams);
    expect(p.frontWidthMm).toBe(150);
    expect(p.wrapAngleDeg).toBe(0);
    expect(p.templeLengthMm).toBe(defaultParams.templeLengthMm);
  });

  it('dobra a frente para trás nas pontas', () => {
    const raio = 70 / ((6 * Math.PI) / 180);
    const centro = bendPoint(0, 0, raio);
    const ponta = bendPoint(70, 0, raio);
    expect(centro).toEqual({ x: 0, z: 0 });
    expect(ponta.z).toBeLessThan(0);
    expect(Math.atan2(-ponta.z, ponta.x) * (180 / Math.PI)).toBeCloseTo(3, 0);
    expect(bendPoint(10, 1, Infinity)).toEqual({ x: 10, z: 1 });
  });
});

describe('manifesto', () => {
  const base = {
    schemaVersion: 1,
    sku: 'OC-1',
    name: 'Teste',
    category: 'glasses',
    version: '1.0.0',
    assets: { model: 'model.glb' },
    dimensionsSource: 'provisional',
    provisionalFields: ['dimensionsMm.*'],
    anchoring: {
      origin: 'o',
      nodes: {
        front: 'a', lensLeft: 'a', lensRight: 'a', hingeLeft: 'a', hingeRight: 'a',
        templeLeft: 'a', templeRight: 'a', noseRest: 'a', earRestLeft: 'a', earRestRight: 'a',
      },
    },
  };

  it('aceita um manifesto válido', () => {
    expect(validateManifest(base)).toEqual([]);
  });

  it('aponta os erros', () => {
    expect(validateManifest(null)).toEqual(['manifesto não é um objeto']);
    const ruim = { ...base, sku: '', dimensionsSource: 'measured', anchoring: { origin: 'o', nodes: {} } };
    const erros = validateManifest(ruim);
    expect(erros).toContain('sku obrigatório');
    expect(erros).toContain('dimensionsMm obrigatório quando measured');
    expect(erros.some((e) => e.includes('noseRest'))).toBe(true);
    expect(validateManifest({ ...base, provisionalFields: [] })).toContain('provisionalFields obrigatório quando provisional');
  });
});
