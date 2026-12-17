import { angleBetweenDeg, dot, normalize, type Pose, type Quat } from '../core/quat';

export interface OneEuroParams {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

function alpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export class OneEuroFilter {
  private x: number | null = null;
  private dx = 0;
  private t = 0;

  constructor(private params: OneEuroParams) {}

  setParams(p: OneEuroParams): void {
    this.params = p;
  }

  reset(): void {
    this.x = null;
    this.dx = 0;
  }

  filter(valor: number, tSeg: number): number {
    if (this.x === null) {
      this.x = valor;
      this.t = tSeg;
      return valor;
    }
    const dt = Math.max(1e-3, tSeg - this.t);
    this.t = tSeg;
    const derivada = (valor - this.x) / dt;
    this.dx = this.dx + alpha(this.params.dCutoff, dt) * (derivada - this.dx);
    const corte = this.params.minCutoff + this.params.beta * Math.abs(this.dx);
    this.x = this.x + alpha(corte, dt) * (valor - this.x);
    return this.x;
  }
}

export interface PoseFilterConfig {
  position: OneEuroParams;
  rotation: OneEuroParams;
  maxJumpCm: number;
  maxJumpDeg: number;
  acceptAfter: number;
}

export type PoseFilterEvent = 'ok' | 'outlier' | 'reset';

export class PoseFilter {
  private readonly pos: OneEuroFilter[];
  private readonly rot: OneEuroFilter[];
  private ultima: Pose | null = null;
  private ultimaBruta: Pose | null = null;
  private saltos = 0;
  lastEvent: PoseFilterEvent = 'reset';

  constructor(private readonly cfg: PoseFilterConfig) {
    this.pos = [0, 1, 2].map(() => new OneEuroFilter(cfg.position));
    this.rot = [0, 1, 2, 3].map(() => new OneEuroFilter(cfg.rotation));
  }

  setParams(position: OneEuroParams, rotation: OneEuroParams): void {
    for (const f of this.pos) f.setParams(position);
    for (const f of this.rot) f.setParams(rotation);
  }

  reset(): void {
    for (const f of [...this.pos, ...this.rot]) f.reset();
    this.ultima = null;
    this.ultimaBruta = null;
    this.saltos = 0;
    this.lastEvent = 'reset';
  }

  filter(bruta: Pose, tSeg: number): Pose {
    if (this.ultimaBruta !== null && this.ultima !== null) {
      const salto = Math.hypot(bruta.px - this.ultimaBruta.px, bruta.py - this.ultimaBruta.py, bruta.pz - this.ultimaBruta.pz);
      const giro = angleBetweenDeg(bruta.q, this.ultimaBruta.q);
      if (salto > this.cfg.maxJumpCm || giro > this.cfg.maxJumpDeg) {
        this.saltos++;
        if (this.saltos < this.cfg.acceptAfter) {
          this.lastEvent = 'outlier';
          return this.ultima;
        }
        this.reset();
      } else {
        this.saltos = 0;
      }
    }
    const resetou = this.ultima === null;
    this.ultimaBruta = bruta;
    let q: Quat = bruta.q;
    if (this.ultima !== null && dot(q, this.ultima.q) < 0) {
      q = { x: -q.x, y: -q.y, z: -q.z, w: -q.w };
    }
    const [fx, fy, fz] = this.pos;
    const [qx, qy, qz, qw] = this.rot;
    const saida: Pose = {
      px: fx?.filter(bruta.px, tSeg) ?? bruta.px,
      py: fy?.filter(bruta.py, tSeg) ?? bruta.py,
      pz: fz?.filter(bruta.pz, tSeg) ?? bruta.pz,
      q: normalize({
        x: qx?.filter(q.x, tSeg) ?? q.x,
        y: qy?.filter(q.y, tSeg) ?? q.y,
        z: qz?.filter(q.z, tSeg) ?? q.z,
        w: qw?.filter(q.w, tSeg) ?? q.w,
      }),
      scale: bruta.scale,
    };
    this.ultima = saida;
    this.lastEvent = resetou ? 'reset' : 'ok';
    return saida;
  }
}
