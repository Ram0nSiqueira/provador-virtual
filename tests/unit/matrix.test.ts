import { describe, expect, it } from 'vitest';
import {
  distance2,
  eulerYXZDeg,
  isValidMatrix,
  projectToPixels,
  toColumnMajor,
  transformPoint,
} from '../../src/core/matrix';
import { poseMatrix } from './helpers';

describe('matriz', () => {
  it('converte de linhas para colunas', () => {
    const linhas = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
    const colunas = toColumnMajor(linhas, true);
    expect(Array.from(colunas.slice(0, 4))).toEqual([1, 5, 9, 13]);
    expect(Array.from(toColumnMajor(linhas, false))).toEqual(linhas);
  });

  it('aplica rotação e translação', () => {
    const m = poseMatrix(90, 0, 0, 1, 2, 3);
    const p = transformPoint(m, 1, 0, 0);
    expect(p.x).toBeCloseTo(1);
    expect(p.y).toBeCloseTo(2);
    expect(p.z).toBeCloseTo(2);
  });

  it('projeta o centro no meio da imagem', () => {
    const p = projectToPixels({ x: 0, y: 0, z: -50 }, 63, 1280, 720);
    expect(p.x).toBeCloseTo(640);
    expect(p.y).toBeCloseTo(360);
  });

  it('ponto acima do eixo sobe na imagem', () => {
    const p = projectToPixels({ x: 0, y: 5, z: -50 }, 63, 1280, 720);
    expect(p.y).toBeLessThan(360);
  });

  it('extrai giro, inclinação e rolagem', () => {
    const e = eulerYXZDeg(poseMatrix(20, 10, -5, 0, 0, -50));
    expect(e.yaw).toBeCloseTo(20);
    expect(e.pitch).toBeCloseTo(10);
    expect(e.roll).toBeCloseTo(-5);
  });

  it('trata o caso de gimbal lock', () => {
    const e = eulerYXZDeg(poseMatrix(0, 90, 0, 0, 0, 0));
    expect(e.pitch).toBeCloseTo(90);
    expect(e.roll).toBe(0);
  });

  it('valida matriz', () => {
    expect(isValidMatrix(poseMatrix(0, 0, 0, 0, 0, -50))).toBe(true);
    expect(isValidMatrix(new Float32Array(16))).toBe(false);
    expect(isValidMatrix(new Float32Array(15))).toBe(false);
    const nan = poseMatrix(0, 0, 0, 0, 0, -50);
    nan[5] = Number.NaN;
    expect(isValidMatrix(nan)).toBe(false);
  });

  it('distância 2D', () => {
    expect(distance2({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});
