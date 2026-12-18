import { describe, expect, it } from 'vitest';
import { projectToPixels, transformPoint } from '../../src/core/matrix';
import { poseMatrix } from './helpers';
import {
  canonicalCentroid,
  projectAnchorPoint,
  landmarkCentroidPx,
  measureAlignment,
  RelativeJitter,
  snapToPixel,
  unprojectAtDepth,
} from '../../src/tracking/alignment';

describe('alinhamento', () => {
  it('unprojectAtDepth desfaz projectToPixels', () => {
    const p = { x: 3.2, y: -1.5, z: -42 };
    const px = projectToPixels(p, 63, 720, 1280);
    const volta = unprojectAtDepth(px, p.z, 63, 720, 1280);
    expect(volta.x).toBeCloseTo(p.x, 6);
    expect(volta.y).toBeCloseTo(p.y, 6);
  });

  it('snapToPixel leva o ponto até o pixel alvo sem mudar a profundidade', () => {
    const m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, -40, 1]);
    const ponto = { x: 0.5, y: 2, z: 3 };
    const alvo = { x: 400, y: 600 };
    snapToPixel(m, ponto, alvo, 63, 720, 1280);
    const depois = transformPoint(m, ponto.x, ponto.y, ponto.z);
    const px = projectToPixels(depois, 63, 720, 1280);
    expect(px.x).toBeCloseTo(400, 3);
    expect(px.y).toBeCloseTo(600, 3);
    expect(depois.z).toBeCloseTo(-37, 5);
  });

  it('snapToPixel não mexe em ponto atrás da câmera', () => {
    const m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 5, 1]);
    snapToPixel(m, { x: 0, y: 0, z: 0 }, { x: 10, y: 10 }, 63, 720, 1280);
    expect(m[12]).toBe(0);
    expect(m[13]).toBe(0);
  });

  it('centroides', () => {
    expect(canonicalCentroid([0, 0, 0, 2, 4, 6], [0, 1])).toEqual({ x: 1, y: 2, z: 3 });
    const c = landmarkCentroidPx([0.1, 0.2, 0, 0.3, 0.4, 0], [0, 1], 100, 200);
    expect(c.x).toBeCloseTo(20, 9);
    expect(c.y).toBeCloseTo(60, 9);
  });

  it('mede desvio lateral da ponte e assimetria das lentes em mm', () => {
    const r = measureAlignment({
      bridgePx: { x: 103, y: 50 },
      noseTopPx: { x: 100, y: 40 },
      noseLowPx: { x: 100, y: 80 },
      lensAPx: { x: 69, y: 50 },
      lensBPx: { x: 133, y: 50 },
      pupilAPx: { x: 70, y: 50 },
      pupilBPx: { x: 130, y: 50 },
      ipdMm: 60,
    });
    expect(r).not.toBeNull();
    expect(r?.mmPerPx).toBeCloseTo(1, 6);
    expect(r?.lateralMm).toBeCloseTo(3, 6);
    expect(r?.lensAsymmetryMm).toBeCloseTo(2, 6);
  });

  it('pareia lentes e pupilas mesmo com a ordem trocada', () => {
    const r = measureAlignment({
      bridgePx: { x: 100, y: 50 },
      noseTopPx: { x: 100, y: 40 },
      noseLowPx: { x: 100, y: 80 },
      lensAPx: { x: 132, y: 50 },
      lensBPx: { x: 68, y: 50 },
      pupilAPx: { x: 70, y: 50 },
      pupilBPx: { x: 130, y: 50 },
      ipdMm: 60,
    });
    expect(r?.lateralMm).toBeCloseTo(0, 6);
    expect(r?.lensAsymmetryMm).toBeCloseTo(0, 6);
  });

  it('recusa entrada degenerada', () => {
    const p = { x: 1, y: 1 };
    expect(measureAlignment({ bridgePx: p, noseTopPx: p, noseLowPx: p, lensAPx: p, lensBPx: p, pupilAPx: p, pupilBPx: p, ipdMm: 60 })).toBeNull();
  });
});

describe('tremor relativo', () => {
  it('mede o desvio-padrão e guarda um valor por janela', () => {
    const t = new RelativeJitter(1000);
    expect(t.rms()).toBeNull();
    for (let i = 0; i <= 90; i++) t.push(i * 33.4, i % 2 === 0 ? 1 : -1, 0);
    expect(t.rms()).toBeCloseTo(1, 1);
    expect(t.historyCount).toBe(3);
    expect(t.historyMedian()).toBeCloseTo(1, 1);
    expect(t.meanOffset()?.y).toBe(0);
    t.resetHistory();
    expect(t.historyCount).toBe(0);
    expect(t.historyMedian()).toBeNull();
  });
});

describe('paralaxe do giro', () => {
  it('lente levada à profundidade dos olhos não cria assimetria falsa com o rosto girado', () => {
    const m = poseMatrix(5, 0, 0, 0, 0, -40);
    const p = (x: number, y: number, z: number) => projectAnchorPoint(m, { x, y, z }, 63, 720, 1280);
    const zOlho = 3;
    const zLente = 4.5;
    const base = {
      bridgePx: p(0, 0, zLente),
      noseTopPx: p(0, 0.5, zLente),
      noseLowPx: p(0, -1.5, zLente),
      pupilAPx: p(-3, 0, zOlho),
      pupilBPx: p(3, 0, zOlho),
      ipdMm: 60,
    };
    const naFrente = measureAlignment({ ...base, lensAPx: p(-3.2, 0, zLente), lensBPx: p(3.2, 0, zLente) });
    const naProfundidade = measureAlignment({ ...base, lensAPx: p(-3.2, 0, zOlho), lensBPx: p(3.2, 0, zOlho) });
    expect(naFrente?.lensAsymmetryMm).toBeGreaterThan(1.5);
    expect(naProfundidade?.lensAsymmetryMm).toBeLessThan(0.2);
  });
});
