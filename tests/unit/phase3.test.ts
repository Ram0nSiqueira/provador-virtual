import { describe, expect, it } from 'vitest';
import {
  canonicalIpdMm,
  eyeFitK,
  glassesNodeScale,
  makeCalibration,
  observedEyeDistancePx,
  projectedCanonicalEyeDistancePx,
  scaleFromIpd,
} from '../../src/calibration/scale';
import { config } from '../../src/config/config';
import { angleBetweenDeg, poseFromMatrix, poseToMatrix, quatFromMatrix } from '../../src/core/quat';
import { QualityManager } from '../../src/quality/qualityManager';
import { decideFov } from '../../src/tracking/autoFov';
import { isPartialFace, faceBoxNormalized } from '../../src/tracking/faceMetrics';
import { fitFov } from '../../src/tracking/fovFit';
import { OneEuroFilter, PoseFilter } from '../../src/tracking/oneEuro';
import { TrackingStateMachine } from '../../src/tracking/stateMachine';
import { canonicalVertices, poseMatrix, syntheticLandmarks } from './helpers';

const canonical = canonicalVertices();

describe('quatérnio e pose', () => {
  it('ida e volta matriz → pose → matriz', () => {
    for (const [y, p, r] of [[0, 0, 0], [30, -10, 5], [170, 20, -40], [-90, 80, 10]]) {
      const m = poseMatrix(y ?? 0, p ?? 0, r ?? 0, 1, 2, -50);
      const volta = poseToMatrix(poseFromMatrix(m));
      for (let i = 0; i < 16; i++) expect(volta[i]).toBeCloseTo(m[i] ?? 0, 4);
    }
  });

  it('preserva a escala e mede o ângulo entre rotações', () => {
    const m = poseMatrix(10, 0, 0, 0, 0, -40).map((v, i) => (i < 12 && i % 4 !== 3 ? v * 2 : v));
    expect(quatFromMatrix(m).scale).toBeCloseTo(2, 5);
    const a = quatFromMatrix(poseMatrix(0, 0, 0, 0, 0, 0)).q;
    const b = quatFromMatrix(poseMatrix(30, 0, 0, 0, 0, 0)).q;
    expect(angleBetweenDeg(a, b)).toBeCloseTo(30, 3);
  });
});

describe('filtro 1€', () => {
  it('suaviza ruído com valor constante', () => {
    const f = new OneEuroFilter({ minCutoff: 1, beta: 0, dCutoff: 1 });
    let saida = 0;
    for (let i = 0; i < 300; i++) saida = f.filter(10 + (i % 2 === 0 ? 1 : -1), i / 30);
    expect(Math.abs(saida - 10)).toBeLessThan(0.3);
  });

  it('acompanha rampa rápida com beta alto', () => {
    const lento = new OneEuroFilter({ minCutoff: 1, beta: 0, dCutoff: 1 });
    const rapido = new OneEuroFilter({ minCutoff: 1, beta: 1, dCutoff: 1 });
    let a = 0;
    let b = 0;
    for (let i = 0; i < 30; i++) {
      a = lento.filter(i * 2, i / 30);
      b = rapido.filter(i * 2, i / 30);
    }
    expect(58 - b).toBeLessThan(58 - a);
    lento.reset();
    expect(lento.filter(5, 10)).toBe(5);
  });

  it('PoseFilter rejeita salto e aceita depois de 3', () => {
    const f = new PoseFilter({ ...config.filters });
    const p0 = poseFromMatrix(poseMatrix(0, 0, 0, 0, 0, -50));
    f.filter(p0, 0);
    f.filter(p0, 0.033);
    const longe = poseFromMatrix(poseMatrix(0, 0, 0, 20, 0, -50));
    expect(f.filter(longe, 0.066).px).toBeCloseTo(0, 5);
    expect(f.lastEvent).toBe('outlier');
    f.filter(longe, 0.1);
    const aceito = f.filter(longe, 0.133);
    expect(aceito.px).toBeCloseTo(20, 5);
    expect(f.lastEvent).toBe('reset');
  });

  it('PoseFilter rejeita giro grande e corrige sinal do quatérnio', () => {
    const f = new PoseFilter({ ...config.filters });
    const p0 = poseFromMatrix(poseMatrix(0, 0, 0, 0, 0, -50));
    f.filter(p0, 0);
    f.filter(poseFromMatrix(poseMatrix(40, 0, 0, 0, 0, -50)), 0.033);
    expect(f.lastEvent).toBe('outlier');
    const negado = { ...p0, q: { x: -p0.q.x, y: -p0.q.y, z: -p0.q.z, w: -p0.q.w } };
    const r = f.filter(negado, 0.066);
    expect(f.lastEvent).toBe('ok');
    expect(r.q.w).toBeGreaterThan(0.99);
    f.setParams(config.filters.position, config.filters.rotation);
  });
});

describe('máquina de estados', () => {
  const cfg = { framesToAcquire: 5, lostGraceMs: 200, fadeMs: 150 };

  it('busca → adquire em 5 quadros → rastreia com fade-in', () => {
    const m = new TrackingStateMachine(cfg);
    expect(m.update(true, 0).state).toBe('idle');
    m.start();
    expect(m.update(true, 0).opacity).toBe(0);
    m.ready();
    const primeiro = m.update(true, 0);
    expect(primeiro.state).toBe('acquiring');
    expect(primeiro.resetFilter).toBe(true);
    for (let i = 1; i < 4; i++) expect(m.update(true, i * 33).state).toBe('acquiring');
    const t = m.update(true, 132);
    expect(t.state).toBe('tracking');
    expect(t.opacity).toBe(0);
    expect(m.update(true, 132 + 75).opacity).toBeCloseTo(0.5, 2);
    expect(m.update(true, 400).opacity).toBe(1);
  });

  it('perde e volta em até 200 ms sem reiniciar o filtro', () => {
    const m = new TrackingStateMachine(cfg);
    m.ready();
    for (let i = 0; i < 5; i++) m.update(true, i);
    m.update(true, 1000);
    const perdido = m.update(false, 1000);
    expect(perdido.state).toBe('lost');
    expect(perdido.usePose).toBe(false);
    expect(m.update(false, 1075).opacity).toBeCloseTo(0.5, 2);
    const volta = m.update(true, 1100);
    expect(volta.state).toBe('tracking');
    expect(volta.resetFilter).toBe(false);
  });

  it('depois de 200 ms volta a buscar e reinicia o filtro', () => {
    const m = new TrackingStateMachine(cfg);
    m.ready();
    for (let i = 0; i < 5; i++) m.update(true, i);
    m.update(false, 1000);
    const r = m.update(false, 1250);
    expect(r.state).toBe('searching');
    expect(r.resetFilter).toBe(true);
    expect(r.opacity).toBe(0);
    m.update(true, 1300);
    expect(m.update(false, 1310).state).toBe('searching');
    m.stop();
    expect(m.state).toBe('idle');
  });
});

describe('calibração de escala', () => {
  it('DP do rosto canônico ≈ 63 mm', () => {
    expect(canonicalIpdMm(canonical)).toBeCloseTo(63.02, 1);
  });

  it('k = 1 quando os landmarks são o canônico projetado', () => {
    const m = poseMatrix(5, -3, 2, 1, 0, -45);
    const lm = syntheticLandmarks(canonical, m, 63, 720, 1280);
    expect(eyeFitK(canonical, m, lm, 63, 720, 1280)).toBeCloseTo(1, 2);
    expect(projectedCanonicalEyeDistancePx(canonical, m, 63, 720, 1280)).toBeCloseTo(observedEyeDistancePx(lm, 720, 1280), -1);
  });

  it('escala s e escala do nó do óculos', () => {
    expect(scaleFromIpd(63.02, 63.02, 1)).toBeCloseTo(1);
    expect(scaleFromIpd(56.7, 63, 1)).toBeCloseTo(0.9);
    expect(glassesNodeScale(1)).toBe(100);
    expect(glassesNodeScale(0.9)).toBeCloseTo(111.11, 1);
    const c = makeCalibration('estimado', 60, 63, [1.02, 0.98, 1.0], 0.9);
    expect(c.scaleS).toBeCloseTo(60 / 63, 4);
    expect(makeCalibration('aproximado', 63, 63, [], 0).scaleS).toBe(1);
  });
});

describe('FOV automática', () => {
  const cfg = { ...config.autoFov };
  const amostras = [poseMatrix(0, 0, 0, 0, 0, -45), poseMatrix(12, 4, 2, 2, -1, -50)].map((m) => ({
    landmarks: syntheticLandmarks(canonical, m, 58, 720, 1280),
    matrixColumnMajor: m,
    width: 720,
    height: 1280,
  }));

  it('adota a FOV medida quando o mínimo é claro', () => {
    const d = decideFov(fitFov(amostras, canonical, 40, 90, 0.5), cfg);
    expect(d.source).toBe('medida');
    expect(d.fovDeg).toBe(58);
  });

  it('fica no padrão sem amostras, fora da faixa ou sem mínimo claro', () => {
    expect(decideFov(null, cfg).fovDeg).toBe(63);
    const fit = fitFov(amostras, canonical, 40, 90, 0.5);
    if (fit === null) throw new Error('sem ajuste');
    expect(decideFov(fit, { ...cfg, plausibleMaxDeg: 55 }).reason).toBe('fora da faixa plausível');
    expect(decideFov(fit, { ...cfg, minSharpness: 1e9 }).reason).toBe('curva sem mínimo claro');
  });
});

describe('qualidade', () => {
  const cfg = { ...config.quality };

  it('desce para 480p depois de duas janelas lentas', () => {
    const q = new QualityManager(cfg);
    let decisao = null;
    for (let t = 0; t <= 4100; t += 33) decisao = q.push(t, 45, 1) ?? decisao;
    expect(decisao).toBe('baixo');
    expect(q.tier).toBe('baixo');
    expect(q.lastWindow?.bad).toBe(true);
  });

  it('desce quando perde muitos quadros', () => {
    const q = new QualityManager(cfg);
    let decisao = null;
    for (let t = 0; t <= 4100; t += 33) decisao = q.push(t, 20, 2) ?? decisao;
    expect(decisao).toBe('baixo');
  });

  it('sobe de volta só depois de 10 s bons e no máximo 1 vez por minuto', () => {
    const q = new QualityManager(cfg, 'baixo');
    let decisao = null;
    let t = 0;
    for (; t <= 8000; t += 33) decisao = q.push(t, 15, 1) ?? decisao;
    expect(decisao).toBeNull();
    for (; t <= 12100; t += 33) decisao = q.push(t, 15, 1) ?? decisao;
    expect(decisao).toBe('medio');
    q.forceTier('baixo');
    decisao = null;
    for (; t <= 40000; t += 33) decisao = q.push(t, 15, 1) ?? decisao;
    expect(decisao).toBeNull();
    for (; t <= 80000; t += 33) decisao = q.push(t, 30, 1) ?? decisao;
    expect(q.tier).toBe('baixo');
  });
});

describe('rosto parcial', () => {
  it('detecta pontos essenciais perto da borda', () => {
    const lm = syntheticLandmarks(canonical, poseMatrix(0, 0, 0, 0, 0, -45), 63, 720, 1280);
    expect(isPartialFace(lm, 0.02)).toBe(false);
    const caixa = faceBoxNormalized(lm);
    expect(caixa.minX).toBeGreaterThan(0);
    const fora = syntheticLandmarks(canonical, poseMatrix(0, 0, 0, 14, 0, -45), 63, 720, 1280);
    expect(isPartialFace(fora, 0.02)).toBe(true);
  });

  it('não esconde o óculos quando só a testa ou o queixo saem do quadro', () => {
    const perto = syntheticLandmarks(canonical, poseMatrix(0, 0, 0, 0, -9, -22), 63, 720, 1280);
    const caixa = faceBoxNormalized(perto);
    expect(caixa.minY < 0.02 || caixa.maxY > 0.98).toBe(true);
    expect(isPartialFace(perto, 0.02)).toBe(false);
  });
});
