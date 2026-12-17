import { describe, expect, it } from 'vitest';
import { config } from '../../src/config/config';
import { eyeCornerDistancePx, eyeOpenRatios, irisIpd, relativeFaceSize } from '../../src/tracking/faceMetrics';
import { IpdCollector, type IpdSampleInput } from '../../src/tracking/iris';
import { eyeLandmarks } from './helpers';

const W = 1280;
const H = 720;

function sample(over: Partial<IpdSampleInput> = {}, centersPx = 200, irisPx = 37.14): IpdSampleInput {
  return {
    landmarks: eyeLandmarks({ width: W, height: H, centersPx, irisPx }),
    width: W,
    height: H,
    yawDeg: 0,
    pitchDeg: 0,
    angularSpeedDegPerS: 0,
    ...over,
  };
}

describe('métricas do rosto', () => {
  it('DP pela íris: razão vezes 11,7 mm', () => {
    const lm = eyeLandmarks({ width: W, height: H, centersPx: 200, irisPx: 40 });
    const r = irisIpd(lm, W, H, 11.7);
    expect(r.centersPx).toBeCloseTo(200, 3);
    expect(r.diameterPx).toBeCloseTo(40, 3);
    expect(r.ipdMm).toBeCloseTo(58.5, 3);
  });

  it('acha o diâmetro horizontal com qualquer ordem do contorno', () => {
    const lm = eyeLandmarks({ width: W, height: H, centersPx: 200, irisPx: 40, verticalContour: true });
    expect(irisIpd(lm, W, H, 11.7).diameterPx).toBeCloseTo(40, 3);
  });

  it('abertura dos olhos e tamanho do rosto', () => {
    const lm = eyeLandmarks({ width: W, height: H, centersPx: 200, irisPx: 40, eyeOpen: 0.3 });
    const [a, b] = eyeOpenRatios(lm, W, H);
    expect(a).toBeCloseTo(0.3, 3);
    expect(b).toBeCloseTo(0.3, 3);
    expect(eyeCornerDistancePx(lm, W, H)).toBeCloseTo(300, 3);
    expect(relativeFaceSize(lm, W, H)).toBeCloseTo(300 / W, 5);
  });
});

describe('coleta da DP', () => {
  it('recusa amostras ruins com o motivo certo', () => {
    const c = new IpdCollector({ ...config.calibration });
    expect(c.add(sample({ yawDeg: 20 }))).toBe('angulo');
    expect(c.add(sample({ pitchDeg: -16 }))).toBe('angulo');
    expect(c.add(sample({ angularSpeedDegPerS: 30 }))).toBe('movimento');
    expect(
      c.add({ ...sample(), landmarks: eyeLandmarks({ width: W, height: H, centersPx: 200, irisPx: 40, eyeOpen: 0.1 }) }),
    ).toBe('olhos-fechados');
    expect(c.add(sample({}, 60, 10))).toBe('iris-pequena');
    expect(c.add({ ...sample(), landmarks: new Float32Array(478 * 3).fill(Number.NaN) })).toBe('medida-invalida');
    expect(c.count).toBe(0);
    expect(c.result()).toBeNull();
  });

  it('chega a 60 amostras e calcula mediana e confiança', () => {
    const c = new IpdCollector({ ...config.calibration });
    for (let i = 0; i < 60; i++) {
      expect(c.add(sample({}, 200 + (i % 3) - 1))).toBeNull();
    }
    expect(c.done).toBe(true);
    const r = c.result();
    expect(r?.samples).toBe(60);
    expect(r?.medianMm).toBeCloseTo(63, 0);
    expect(r?.highConfidence).toBe(true);
    expect(r?.inRange).toBe(true);
    c.reset();
    expect(c.count).toBe(0);
  });

  it('marca fora da faixa e confiança baixa', () => {
    const c = new IpdCollector({ ...config.calibration });
    for (let i = 0; i < 60; i++) {
      c.add(sample({}, 300 + (i % 2) * 40, 37.14));
    }
    const r = c.result();
    expect(r?.inRange).toBe(false);
    expect(r?.highConfidence).toBe(false);
  });

  it('recusa medida inválida', () => {
    const c = new IpdCollector({ ...config.calibration });
    const lm = eyeLandmarks({ width: W, height: H, centersPx: 200, irisPx: 40 });
    for (const i of [469, 470, 471, 472, 474, 475, 476, 477]) {
      lm[i * 3] = 0.5;
      lm[i * 3 + 1] = 0.5;
    }
    expect(c.add({ ...sample(), landmarks: lm })).toBe('medida-invalida');
  });
});
