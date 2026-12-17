import { coverCrop } from '../render/scene';

export const LABELED_LANDMARKS = [468, 473, 469, 471, 474, 476, 33, 133, 362, 263, 159, 145, 386, 374, 168, 6, 1, 234, 454, 10, 152];

export class LandmarkLabels {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  visible = false;

  constructor(parent: HTMLElement) {
    this.canvas.className = 'rotulos';
    this.canvas.setAttribute('aria-hidden', 'true');
    parent.append(this.canvas);
    this.ctx = this.canvas.getContext('2d');
  }

  toggle(): void {
    this.visible = !this.visible;
    if (!this.visible) this.clear();
  }

  clear(): void {
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(landmarks: Float32Array | null, videoW: number, videoH: number): void {
    if (!this.visible || this.ctx === null) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.clear();
    if (landmarks === null) return;
    const corte = coverCrop(videoW, videoH, rect.width, rect.height);
    const escala = rect.width / corte.visibleWidth;
    this.ctx.font = `${10 * dpr}px ui-monospace, monospace`;
    this.ctx.textBaseline = 'middle';
    for (const i of LABELED_LANDMARKS) {
      const xv = ((landmarks[i * 3] ?? 0) * videoW - corte.offsetX) * escala;
      const yv = ((landmarks[i * 3 + 1] ?? 0) * videoH - corte.offsetY) * escala;
      const x = (rect.width - xv) * dpr;
      const y = yv * dpr;
      this.ctx.fillStyle = '#ffeb3b';
      this.ctx.fillRect(x - 2, y - 2, 4, 4);
      this.ctx.fillStyle = '#000';
      this.ctx.fillText(String(i), x + 4 * dpr + 1, y + 1);
      this.ctx.fillStyle = '#fff';
      this.ctx.fillText(String(i), x + 4 * dpr, y);
    }
  }

  remove(): void {
    this.canvas.remove();
  }
}
