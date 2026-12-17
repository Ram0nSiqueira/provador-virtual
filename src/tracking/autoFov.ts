import type { FovFitResult } from './fovFit';

export interface AutoFovConfig {
  defaultDeg: number;
  plausibleMinDeg: number;
  plausibleMaxDeg: number;
  sideDeg: number;
  minSharpness: number;
}

export interface FovDecision {
  fovDeg: number;
  source: 'medida' | 'padrao';
  measuredDeg: number | null;
  errorRatio: number | null;
  sharpness: number | null;
  reason: string;
}

export function decideFov(fit: FovFitResult | null, cfg: AutoFovConfig): FovDecision {
  const padrao = (reason: string, fitRes: FovFitResult | null = null, sharpness: number | null = null): FovDecision => ({
    fovDeg: cfg.defaultDeg,
    source: 'padrao',
    measuredDeg: fitRes?.bestFovDeg ?? null,
    errorRatio: fitRes?.errorRatio ?? null,
    sharpness,
    reason,
  });
  if (fit === null || !Number.isFinite(fit.bestFovDeg)) {
    return padrao('sem amostras');
  }
  const melhor = fit.bestFovDeg;
  const lados = fit.curve.filter((c) => Math.abs(Math.abs(c.fovDeg - melhor) - cfg.sideDeg) < 1e-6);
  const nitidez = lados.length === 0 ? null : Math.min(...lados.map((c) => c.errorRatio)) / fit.errorRatio;
  if (melhor < cfg.plausibleMinDeg || melhor > cfg.plausibleMaxDeg) {
    return padrao('fora da faixa plausível', fit, nitidez);
  }
  if (nitidez === null || nitidez < cfg.minSharpness) {
    return padrao('curva sem mínimo claro', fit, nitidez);
  }
  return { fovDeg: melhor, source: 'medida', measuredDeg: melhor, errorRatio: fit.errorRatio, sharpness: nitidez, reason: 'mínimo claro' };
}
