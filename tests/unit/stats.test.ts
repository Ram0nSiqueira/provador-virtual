import { describe, expect, it } from 'vitest';
import { mad, mean, median, percentile, RollingWindow, trimExtremes } from '../../src/core/stats';

describe('estatística', () => {
  it('percentil com interpolação', () => {
    expect(percentile([1, 2, 3, 4], 50)).toBe(2.5);
    expect(percentile([10, 20, 30], 0)).toBe(10);
    expect(percentile([10, 20, 30], 100)).toBe(30);
    expect(percentile([], 50)).toBeNaN();
  });

  it('mediana não muda a entrada', () => {
    const v = [5, 1, 3];
    expect(median(v)).toBe(3);
    expect(v).toEqual([5, 1, 3]);
  });

  it('MAD', () => {
    expect(mad([1, 1, 2, 2, 4, 6, 9])).toBe(1);
  });

  it('descarta os extremos', () => {
    const v = Array.from({ length: 20 }, (_, i) => i);
    const r = trimExtremes(v, 0.1);
    expect(r.length).toBe(18);
    expect(r[0]).toBe(1);
    expect(r[17]).toBe(18);
  });

  it('média', () => {
    expect(mean([2, 4])).toBe(3);
    expect(mean([])).toBeNaN();
  });

  it('janela deslizante guarda só o período', () => {
    const j = new RollingWindow(100);
    j.push(0, 1);
    j.push(50, 2);
    j.push(160, 3);
    expect(j.values()).toEqual([3]);
    j.clear();
    expect(j.values()).toEqual([]);
  });
});
