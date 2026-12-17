import { readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import type { Mask, Point, Rgb } from './raster';

export function readImage(path: string): Rgb {
  const bytes = readFileSync(path);
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const png = PNG.sync.read(bytes);
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  }
  const img = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
  return { width: img.width, height: img.height, data: img.data };
}

export function writeOverlay(path: string, img: Rgb, mask: Mask | null, linhas: { pontos: Point[]; cor: [number, number, number] }[]): void {
  const png = new PNG({ width: img.width, height: img.height });
  png.data.set(img.data);
  if (mask !== null) {
    for (let i = 0; i < mask.data.length; i++) {
      if (mask.data[i] === 1) {
        png.data[i * 4] = Math.round((png.data[i * 4] ?? 0) * 0.6 + 255 * 0.4);
      }
    }
  }
  for (const linha of linhas) {
    const n = linha.pontos.length;
    for (let k = 0; k < n; k++) {
      const a = linha.pontos[k] as Point;
      const b = linha.pontos[(k + 1) % n] as Point;
      const passos = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)) + 1;
      for (let s = 0; s <= passos; s++) {
        const x = Math.round(a.x + ((b.x - a.x) * s) / passos);
        const y = Math.round(a.y + ((b.y - a.y) * s) / passos);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < img.width && yy < img.height) {
              const i = (yy * img.width + xx) * 4;
              png.data[i] = linha.cor[0];
              png.data[i + 1] = linha.cor[1];
              png.data[i + 2] = linha.cor[2];
            }
          }
        }
      }
    }
  }
  writeFileSync(path, PNG.sync.write(png));
}
