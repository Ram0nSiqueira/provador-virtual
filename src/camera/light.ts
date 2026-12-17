export interface NormalizedBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export class LightMeter {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  private ultimo = -Infinity;
  value: number | null = null;

  constructor(private readonly intervaloMs: number) {
    this.canvas.width = 32;
    this.canvas.height = 32;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  sample(video: HTMLVideoElement, caixa: NormalizedBox, agora: number): number | null {
    if (this.ctx === null || agora - this.ultimo < this.intervaloMs) {
      return this.value;
    }
    this.ultimo = agora;
    const w = video.videoWidth;
    const h = video.videoHeight;
    const sx = Math.max(0, caixa.minX * w);
    const sy = Math.max(0, caixa.minY * h);
    const sw = Math.max(1, Math.min(w - sx, (caixa.maxX - caixa.minX) * w));
    const sh = Math.max(1, Math.min(h - sy, (caixa.maxY - caixa.minY) * h));
    this.ctx.drawImage(video, sx, sy, sw, sh, 0, 0, 32, 32);
    const dados = this.ctx.getImageData(0, 0, 32, 32).data;
    let soma = 0;
    for (let i = 0; i < dados.length; i += 4) {
      soma += 0.299 * (dados[i] ?? 0) + 0.587 * (dados[i + 1] ?? 0) + 0.114 * (dados[i + 2] ?? 0);
    }
    this.value = soma / 1024;
    return this.value;
  }
}
