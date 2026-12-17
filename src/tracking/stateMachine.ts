import type { TrackingState } from '../core/types';

export interface StateMachineConfig {
  framesToAcquire: number;
  lostGraceMs: number;
  fadeMs: number;
}

export interface StateOutput {
  state: TrackingState;
  opacity: number;
  resetFilter: boolean;
  usePose: boolean;
}

export class TrackingStateMachine {
  state: TrackingState = 'idle';
  private contagem = 0;
  private desde = 0;
  private opacidadeNaPerda = 1;

  constructor(private readonly cfg: StateMachineConfig) {}

  start(): void {
    this.state = 'starting';
  }

  ready(): void {
    this.state = 'searching';
    this.contagem = 0;
  }

  stop(): void {
    this.state = 'idle';
    this.contagem = 0;
  }

  update(rostoValido: boolean, agora: number): StateOutput {
    let resetFilter = false;
    switch (this.state) {
      case 'idle':
      case 'starting':
        return { state: this.state, opacity: 0, resetFilter: false, usePose: false };
      case 'searching':
        if (rostoValido) {
          this.state = 'acquiring';
          this.contagem = 1;
          resetFilter = true;
        }
        break;
      case 'acquiring':
        if (!rostoValido) {
          this.state = 'searching';
          this.contagem = 0;
        } else {
          this.contagem++;
          if (this.contagem >= this.cfg.framesToAcquire) {
            this.state = 'tracking';
            this.desde = agora;
          }
        }
        break;
      case 'tracking':
        if (!rostoValido) {
          this.opacidadeNaPerda = this.opacityTracking(agora);
          this.state = 'lost';
          this.desde = agora;
        }
        break;
      case 'lost':
        if (rostoValido) {
          this.state = 'tracking';
          this.desde = agora - this.cfg.fadeMs * this.opacidadeNaPerda;
        } else if (agora - this.desde > this.cfg.lostGraceMs) {
          this.state = 'searching';
          this.contagem = 0;
          resetFilter = true;
        }
        break;
    }
    return { state: this.state, opacity: this.opacity(agora), resetFilter, usePose: this.state === 'tracking' || this.state === 'acquiring' };
  }

  private opacityTracking(agora: number): number {
    return Math.min(1, Math.max(0, (agora - this.desde) / this.cfg.fadeMs));
  }

  private opacity(agora: number): number {
    if (this.state === 'tracking') {
      return this.opacityTracking(agora);
    }
    if (this.state === 'lost') {
      const passou = (agora - this.desde) / Math.min(this.cfg.fadeMs, this.cfg.lostGraceMs);
      return Math.max(0, this.opacidadeNaPerda * (1 - passou));
    }
    return 0;
  }
}
