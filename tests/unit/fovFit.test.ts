import { describe, expect, it } from 'vitest';
import { toColumnMajor } from '../../src/core/matrix';
import { fitFov, parseObjTriangles, parseObjVertices, RIGID_LANDMARKS, type FovSample } from '../../src/tracking/fovFit';
import { canonicalVertices, poseMatrix, syntheticLandmarks } from './helpers';

describe('ajuste de FOV', () => {
  const canonical = canonicalVertices();
  const poses = [
    poseMatrix(0, 0, 0, 0, 0, -45),
    poseMatrix(15, 5, 3, 3, -2, -50),
    poseMatrix(-12, -8, -4, -4, 3, -40),
  ];

  function samples(fov: number, w: number, h: number): FovSample[] {
    return poses.map((m) => ({ landmarks: syntheticLandmarks(canonical, m, fov, w, h), matrixColumnMajor: m, width: w, height: h }));
  }

  it('a malha canônica tem 468 vértices', () => {
    expect(canonical.length).toBe(468 * 3);
  });

  it('recupera a FOV usada para gerar os pontos', () => {
    const r = fitFov(samples(63, 1280, 720), canonical, 40, 90, 0.5);
    expect(r?.bestFovDeg).toBe(63);
    expect(r?.errorRatio).toBeLessThan(0.001);
    expect(r?.curve.length).toBe(101);
  });

  it('recupera a FOV só com os pontos rígidos', () => {
    const r = fitFov(samples(63, 1280, 720), canonical, 40, 90, 0.5, RIGID_LANDMARKS);
    expect(r?.bestFovDeg).toBe(63);
  });

  it('funciona com vídeo em retrato', () => {
    const r = fitFov(samples(55.5, 720, 1280), canonical, 40, 90, 0.5);
    expect(r?.bestFovDeg).toBe(55.5);
  });

  it('a ordem errada da matriz dá erro grande', () => {
    const certas = samples(63, 1280, 720);
    const erradas = certas.map((s) => ({ ...s, matrixColumnMajor: toColumnMajor(s.matrixColumnMajor, true) }));
    const r = fitFov(erradas, canonical, 40, 90, 0.5);
    expect(r?.errorRatio).toBeGreaterThan(0.05);
  });

  it('sem amostras devolve null', () => {
    expect(fitFov([], canonical, 40, 90, 0.5)).toBeNull();
  });

  it('lê vértices e triângulos de OBJ', () => {
    const obj = 'v 1 2 3\nv 4 5 6\nvt 0 0\nv 7 8 9\nf 1/1 2/2 3/3\n';
    expect(Array.from(parseObjVertices(obj))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(Array.from(parseObjTriangles(obj))).toEqual([0, 1, 2]);
  });
});
