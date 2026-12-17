import { describe, expect, it } from 'vitest';
import { config } from '../../src/config/config';
import { faceRefs, noseZAt, seatGlasses, type GlassesAnchors } from '../../src/products/seating';
import { canonicalVertices } from './helpers';

const refs = faceRefs(canonicalVertices());
const anchors: GlassesAnchors = {
  noseRestM: [0, 0.0032, 0.002],
  earRestLeftM: [0.0668, -0.0092, -0.105],
  earRestRightM: [-0.0668, -0.0092, -0.105],
  hingeLeftM: [0.0668, 0.0082, -0.0036],
  hingeRightM: [-0.0668, 0.0082, -0.0036],
  templeThicknessM: 0.005,
  lensBackZM: 0.0017,
};

describe('assentamento físico', () => {
  it('referências do rosto canônico', () => {
    expect(refs.eyeY).toBeCloseTo(2.625, 2);
    expect(noseZAt(refs.noseProfile, 3.27)).toBeCloseTo(5.24, 2);
    expect(noseZAt(refs.noseProfile, 100)).toBeGreaterThan(4);
    expect(noseZAt(refs.noseProfile, -100)).toBeGreaterThan(4);
    expect(noseZAt([], 1)).toBe(0);
    expect(refs.headHalfWidth(2.4, -2)).toBeGreaterThan(7);
  });

  it('apoia a ponte no nariz, perto da altura dos olhos e com distância ao vértice plausível', () => {
    const r = seatGlasses(anchors, refs, 1, config.seating);
    expect(r.nodeScale).toBe(100);
    expect(r.positionCm[1]).toBeCloseTo(refs.eyeY - config.seating.pupilDropCm, 5);
    expect(r.noseContact[2]).toBeCloseTo(noseZAt(refs.noseProfile, r.noseContact[1]) + config.seating.noseGapCm, 5);
    expect(r.vertexDistanceMm).toBeGreaterThan(8);
    expect(r.vertexDistanceMm).toBeLessThan(20);
    expect(Math.abs(r.pitchDeg)).toBeLessThanOrEqual(config.seating.maxPitchDeg);
  });

  it('abre as hastes até 20° e avisa acima de 10°', () => {
    const r = seatGlasses(anchors, refs, 1, config.seating);
    expect(r.splayLeftDeg).toBeCloseTo(Math.min(r.splayNeededDeg, 20), 5);
    expect(r.splayLimited).toBe(r.splayNeededDeg > 20);
    expect(r.narrowFrameWarning).toBe(r.splayNeededDeg > 10);
    const apertado = seatGlasses(anchors, refs, 1.15, config.seating);
    expect(apertado.narrowFrameWarning).toBe(true);
    const travado = seatGlasses(anchors, refs, 1.15, { ...config.seating, maxSplayDeg: 6 });
    expect(travado.splayLeftDeg).toBe(6);
    expect(travado.splayLimited).toBe(true);
    const largo = seatGlasses({ ...anchors, hingeLeftM: [0.09, 0.008, -0.004], hingeRightM: [-0.09, 0.008, -0.004] }, refs, 1, config.seating);
    expect(largo.splayNeededDeg).toBe(0);
    expect(largo.splayLimited).toBe(false);
    expect(largo.narrowFrameWarning).toBe(false);
  });

  it('rosto menor deixa o óculos relativamente maior', () => {
    expect(seatGlasses(anchors, refs, 0.9, config.seating).nodeScale).toBeGreaterThan(100);
  });
});
