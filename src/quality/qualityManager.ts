import { percentile } from '../core/stats';

export type QualityTier = 'baixo' | 'medio';

export interface QualityConfig {
  windowMs: number;
  downP90Ms: number;
  downWindows: number;
  minProcessedRatio: number;
  upP90Ms: number;
  upAfterMs: number;
  minMsBetweenUps: number;
}

export interface QualityWindow {
  p90Ms: number;
  processedRatio: number;
  bad: boolean;
}

export class QualityManager {
  tier: QualityTier;
  private inicioJanela = -1;
  private tempos: number[] = [];
  private quadrosCamera = 0;
  private quadrosProcessados = 0;
  private ruinsSeguidas = 0;
  private bomDesde = -1;
  private ultimaSubida = -Infinity;
  lastWindow: QualityWindow | null = null;

  constructor(
    private readonly cfg: QualityConfig,
    inicial: QualityTier = 'medio',
  ) {
    this.tier = inicial;
  }

  push(agora: number, trabalhoMs: number, quadrosCameraDesdeUltimo: number): QualityTier | null {
    if (this.inicioJanela < 0) {
      this.inicioJanela = agora;
    }
    this.tempos.push(trabalhoMs);
    this.quadrosCamera += Math.max(1, quadrosCameraDesdeUltimo);
    this.quadrosProcessados += 1;
    if (agora - this.inicioJanela < this.cfg.windowMs) {
      return null;
    }
    const p90 = percentile(this.tempos, 90);
    const razao = this.quadrosProcessados / this.quadrosCamera;
    const ruim = p90 > this.cfg.downP90Ms || razao < this.cfg.minProcessedRatio;
    this.lastWindow = { p90Ms: p90, processedRatio: razao, bad: ruim };
    this.inicioJanela = agora;
    this.tempos = [];
    this.quadrosCamera = 0;
    this.quadrosProcessados = 0;

    if (ruim) {
      this.ruinsSeguidas++;
      this.bomDesde = -1;
      if (this.ruinsSeguidas >= this.cfg.downWindows && this.tier === 'medio') {
        this.tier = 'baixo';
        this.ruinsSeguidas = 0;
        return 'baixo';
      }
      return null;
    }
    this.ruinsSeguidas = 0;
    if (p90 < this.cfg.upP90Ms) {
      if (this.bomDesde < 0) this.bomDesde = agora - this.cfg.windowMs;
      const podeSubir = agora - this.bomDesde >= this.cfg.upAfterMs && agora - this.ultimaSubida >= this.cfg.minMsBetweenUps;
      if (this.tier === 'baixo' && podeSubir) {
        this.tier = 'medio';
        this.ultimaSubida = agora;
        this.bomDesde = -1;
        return 'medio';
      }
    } else {
      this.bomDesde = -1;
    }
    return null;
  }

  forceTier(t: QualityTier): void {
    this.tier = t;
  }
}

export const TIER_RESOLUTION: Record<QualityTier, { width: number; height: number }> = {
  medio: { width: 1280, height: 720 },
  baixo: { width: 640, height: 480 },
};
