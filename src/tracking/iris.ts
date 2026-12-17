import { mad, median, trimExtremes } from '../core/stats';
import { eyeOpenRatios, irisIpd } from './faceMetrics';

export interface IpdCollectorConfig {
  irisDiameterMm: number;
  minSamples: number;
  maxYawPitchDeg: number;
  minIrisPx: number;
  minEyeOpenRatio: number;
  maxAngularSpeedDegPerS: number;
  trimFraction: number;
  highConfidenceMadRatio: number;
  minIpdMm: number;
  maxIpdMm: number;
}

export interface IpdSampleInput {
  landmarks: Float32Array;
  width: number;
  height: number;
  yawDeg: number;
  pitchDeg: number;
  angularSpeedDegPerS: number;
}

export type IpdRejectReason = 'angulo' | 'olhos-fechados' | 'iris-pequena' | 'movimento' | 'medida-invalida';

export interface IpdResult {
  samples: number;
  medianMm: number;
  madMm: number;
  madRatio: number;
  highConfidence: boolean;
  inRange: boolean;
  meanIrisPx: number;
}

export class IpdCollector {
  private amostras: number[] = [];
  private diametros: number[] = [];

  constructor(private readonly cfg: IpdCollectorConfig) {}

  add(input: IpdSampleInput): IpdRejectReason | null {
    if (Math.abs(input.yawDeg) > this.cfg.maxYawPitchDeg || Math.abs(input.pitchDeg) > this.cfg.maxYawPitchDeg) {
      return 'angulo';
    }
    if (input.angularSpeedDegPerS > this.cfg.maxAngularSpeedDegPerS) {
      return 'movimento';
    }
    const [abertoA, abertoB] = eyeOpenRatios(input.landmarks, input.width, input.height);
    if (abertoA < this.cfg.minEyeOpenRatio || abertoB < this.cfg.minEyeOpenRatio) {
      return 'olhos-fechados';
    }
    const medida = irisIpd(input.landmarks, input.width, input.height, this.cfg.irisDiameterMm);
    if (!Number.isFinite(medida.ipdMm)) {
      return 'medida-invalida';
    }
    if (medida.diameterPx < this.cfg.minIrisPx) {
      return 'iris-pequena';
    }
    this.amostras.push(medida.ipdMm);
    this.diametros.push(medida.diameterPx);
    return null;
  }

  get count(): number {
    return this.amostras.length;
  }

  get done(): boolean {
    return this.amostras.length >= this.cfg.minSamples;
  }

  reset(): void {
    this.amostras = [];
    this.diametros = [];
  }

  result(): IpdResult | null {
    if (this.amostras.length === 0) {
      return null;
    }
    const aparadas = trimExtremes(this.amostras, this.cfg.trimFraction);
    const medianMm = median(aparadas);
    const madMm = mad(aparadas);
    const madRatio = madMm / medianMm;
    return {
      samples: this.amostras.length,
      medianMm,
      madMm,
      madRatio,
      highConfidence: madRatio <= this.cfg.highConfidenceMadRatio,
      inRange: medianMm >= this.cfg.minIpdMm && medianMm <= this.cfg.maxIpdMm,
      meanIrisPx: median(this.diametros),
    };
  }
}
