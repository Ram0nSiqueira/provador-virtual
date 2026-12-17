export interface Rgb {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Point {
  x: number;
  y: number;
}

export function newMask(width: number, height: number): Mask {
  return { width, height, data: new Uint8Array(width * height) };
}

export function luminance(img: Rgb): Float32Array {
  const saida = new Float32Array(img.width * img.height);
  for (let i = 0; i < saida.length; i++) {
    const r = img.data[i * 4] ?? 0;
    const g = img.data[i * 4 + 1] ?? 0;
    const b = img.data[i * 4 + 2] ?? 0;
    saida[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return saida;
}

export function threshold(lum: Float32Array, width: number, height: number, min: number, max: number): Mask {
  const m = newMask(width, height);
  for (let i = 0; i < lum.length; i++) {
    const v = lum[i] ?? 0;
    m.data[i] = v >= min && v < max ? 1 : 0;
  }
  return m;
}

export function and(a: Mask, b: Mask): Mask {
  const m = newMask(a.width, a.height);
  for (let i = 0; i < m.data.length; i++) {
    m.data[i] = (a.data[i] ?? 0) & (b.data[i] ?? 0);
  }
  return m;
}

export function count(m: Mask): number {
  let n = 0;
  for (const v of m.data) {
    n += v;
  }
  return n;
}

export function dilate(m: Mask, raio: number): Mask {
  return morph(m, raio, true);
}

export function erode(m: Mask, raio: number): Mask {
  return morph(m, raio, false);
}

function morph(m: Mask, raio: number, dilatar: boolean): Mask {
  const { width, height } = m;
  const horizontal = newMask(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let valor = dilatar ? 0 : 1;
      for (let k = -raio; k <= raio; k++) {
        const xx = x + k;
        const v = xx < 0 || xx >= width ? 0 : (m.data[y * width + xx] ?? 0);
        valor = dilatar ? Math.max(valor, v) : Math.min(valor, v);
      }
      horizontal.data[y * width + x] = valor;
    }
  }
  const saida = newMask(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let valor = dilatar ? 0 : 1;
      for (let k = -raio; k <= raio; k++) {
        const yy = y + k;
        const v = yy < 0 || yy >= height ? 0 : (horizontal.data[yy * width + x] ?? 0);
        valor = dilatar ? Math.max(valor, v) : Math.min(valor, v);
      }
      saida.data[y * width + x] = valor;
    }
  }
  return saida;
}

export function components(m: Mask): Mask[] {
  const { width, height } = m;
  const rotulo = new Int32Array(width * height).fill(-1);
  const grupos: number[][] = [];
  const pilha: number[] = [];
  for (let inicio = 0; inicio < m.data.length; inicio++) {
    if (m.data[inicio] !== 1 || rotulo[inicio] !== -1) {
      continue;
    }
    const id = grupos.length;
    const pixels: number[] = [];
    rotulo[inicio] = id;
    pilha.push(inicio);
    while (pilha.length > 0) {
      const i = pilha.pop() ?? 0;
      pixels.push(i);
      const x = i % width;
      const y = Math.floor(i / width);
      const vizinhos = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1];
      for (const v of vizinhos) {
        if (v >= 0 && m.data[v] === 1 && rotulo[v] === -1) {
          rotulo[v] = id;
          pilha.push(v);
        }
      }
    }
    grupos.push(pixels);
  }
  grupos.sort((a, b) => b.length - a.length);
  return grupos.map((pixels) => {
    const c = newMask(width, height);
    for (const i of pixels) {
      c.data[i] = 1;
    }
    return c;
  });
}

export function fillHoles(m: Mask): Mask {
  const { width, height } = m;
  const fora = newMask(width, height);
  const pilha: number[] = [];
  const empurrar = (i: number) => {
    if (m.data[i] === 0 && fora.data[i] === 0) {
      fora.data[i] = 1;
      pilha.push(i);
    }
  };
  for (let x = 0; x < width; x++) {
    empurrar(x);
    empurrar((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    empurrar(y * width);
    empurrar(y * width + width - 1);
  }
  while (pilha.length > 0) {
    const i = pilha.pop() ?? 0;
    const x = i % width;
    const y = Math.floor(i / width);
    if (x > 0) empurrar(i - 1);
    if (x < width - 1) empurrar(i + 1);
    if (y > 0) empurrar(i - width);
    if (y < height - 1) empurrar(i + width);
  }
  const saida = newMask(width, height);
  for (let i = 0; i < saida.data.length; i++) {
    saida.data[i] = fora.data[i] === 1 ? 0 : 1;
  }
  return saida;
}

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function boundingBox(m: Mask): Box {
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (let i = 0; i < m.data.length; i++) {
    if (m.data[i] === 1) {
      const x = i % m.width;
      const y = Math.floor(i / m.width);
      box.minX = Math.min(box.minX, x);
      box.maxX = Math.max(box.maxX, x);
      box.minY = Math.min(box.minY, y);
      box.maxY = Math.max(box.maxY, y);
    }
  }
  return box;
}

export function maskPoints(m: Mask): Point[] {
  const pontos: Point[] = [];
  for (let y = 0; y < m.height; y++) {
    let primeiro = -1;
    let ultimo = -1;
    for (let x = 0; x < m.width; x++) {
      if (m.data[y * m.width + x] === 1) {
        if (primeiro < 0) primeiro = x;
        ultimo = x;
      }
    }
    if (primeiro >= 0) {
      pontos.push({ x: primeiro, y }, { x: ultimo + 1, y }, { x: primeiro, y: y + 1 }, { x: ultimo + 1, y: y + 1 });
    }
  }
  return pontos;
}

export function convexHull(pontos: Point[]): Point[] {
  const p = pontos.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cruz = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const baixo: Point[] = [];
  for (const q of p) {
    while (baixo.length >= 2 && cruz(baixo[baixo.length - 2] as Point, baixo[baixo.length - 1] as Point, q) <= 0) {
      baixo.pop();
    }
    baixo.push(q);
  }
  const cima: Point[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i] as Point;
    while (cima.length >= 2 && cruz(cima[cima.length - 2] as Point, cima[cima.length - 1] as Point, q) <= 0) {
      cima.pop();
    }
    cima.push(q);
  }
  cima.pop();
  baixo.pop();
  return baixo.concat(cima);
}

export function traceOuter(m: Mask): Point[] {
  const { width, height } = m;
  const dentro = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && m.data[y * width + x] === 1;
  let inicio: Point | null = null;
  for (let y = 0; y < height && inicio === null; y++) {
    for (let x = 0; x < width; x++) {
      if (dentro(x, y)) {
        inicio = { x, y };
        break;
      }
    }
  }
  if (inicio === null) {
    return [];
  }
  const dirs = [
    [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
  ] as const;
  const contorno: Point[] = [inicio];
  let atual = inicio;
  let entrada = 4;
  for (let passo = 0; passo < width * height * 4; passo++) {
    let achou = false;
    for (let k = 0; k < 8; k++) {
      const d = (entrada + 1 + k) % 8;
      const [dx, dy] = dirs[d] ?? [0, 0];
      const nx = atual.x + dx;
      const ny = atual.y + dy;
      if (dentro(nx, ny)) {
        atual = { x: nx, y: ny };
        entrada = (d + 4) % 8;
        achou = true;
        break;
      }
    }
    if (!achou || (atual.x === inicio.x && atual.y === inicio.y)) {
      break;
    }
    contorno.push(atual);
  }
  return contorno;
}

export function smooth(pontos: Point[], janela: number): Point[] {
  const n = pontos.length;
  return pontos.map((_, i) => {
    let sx = 0;
    let sy = 0;
    for (let k = -janela; k <= janela; k++) {
      const p = pontos[(i + k + n) % n] as Point;
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / (2 * janela + 1), y: sy / (2 * janela + 1) };
  });
}

export function simplify(pontos: Point[], tolerancia: number): Point[] {
  if (pontos.length < 3) {
    return pontos;
  }
  const manter = new Uint8Array(pontos.length);
  manter[0] = 1;
  manter[pontos.length - 1] = 1;
  const pilha: [number, number][] = [[0, pontos.length - 1]];
  while (pilha.length > 0) {
    const [a, b] = pilha.pop() ?? [0, 0];
    const pa = pontos[a] as Point;
    const pb = pontos[b] as Point;
    let maior = 0;
    let indice = -1;
    for (let i = a + 1; i < b; i++) {
      const p = pontos[i] as Point;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const comprimento = Math.hypot(dx, dy) || 1;
      const dist = Math.abs(dy * p.x - dx * p.y + pb.x * pa.y - pb.y * pa.x) / comprimento;
      if (dist > maior) {
        maior = dist;
        indice = i;
      }
    }
    if (indice >= 0 && maior > tolerancia) {
      manter[indice] = 1;
      pilha.push([a, indice], [indice, b]);
    }
  }
  return pontos.filter((_, i) => manter[i] === 1);
}

export function polygonArea(pontos: Point[]): number {
  let soma = 0;
  for (let i = 0; i < pontos.length; i++) {
    const a = pontos[i] as Point;
    const b = pontos[(i + 1) % pontos.length] as Point;
    soma += a.x * b.y - b.x * a.y;
  }
  return soma / 2;
}

export function centroid(pontos: Point[]): Point {
  let sx = 0;
  let sy = 0;
  for (const p of pontos) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / pontos.length, y: sy / pontos.length };
}

export function rasterizePolygons(polys: Point[][], width: number, height: number): Mask {
  const m = newMask(width, height);
  for (let y = 0; y < height; y++) {
    const cy = y + 0.5;
    const cortes: number[] = [];
    for (const poly of polys) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i] as Point;
        const b = poly[(i + 1) % poly.length] as Point;
        if ((a.y <= cy && b.y > cy) || (b.y <= cy && a.y > cy)) {
          cortes.push(a.x + ((cy - a.y) / (b.y - a.y)) * (b.x - a.x));
        }
      }
    }
    cortes.sort((p, q) => p - q);
    for (let k = 0; k + 1 < cortes.length; k += 2) {
      const x0 = Math.max(0, Math.ceil((cortes[k] ?? 0) - 0.5));
      const x1 = Math.min(width - 1, Math.floor((cortes[k + 1] ?? 0) - 0.5));
      for (let x = x0; x <= x1; x++) {
        m.data[y * width + x] = 1;
      }
    }
  }
  return m;
}

export function iou(a: Mask, b: Mask, filtro?: (x: number, y: number) => boolean): number {
  let inter = 0;
  let uniao = 0;
  for (let i = 0; i < a.data.length; i++) {
    const x = i % a.width;
    const y = Math.floor(i / a.width);
    if (filtro !== undefined && !filtro(x, y)) {
      continue;
    }
    const va = a.data[i] ?? 0;
    const vb = b.data[i] ?? 0;
    inter += va & vb;
    uniao += va | vb;
  }
  return uniao === 0 ? 0 : inter / uniao;
}
