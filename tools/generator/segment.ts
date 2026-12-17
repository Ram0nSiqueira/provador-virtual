import {
  boundingBox,
  centroid,
  components,
  convexHull,
  count,
  dilate,
  erode,
  fillHoles,
  luminance,
  maskPoints,
  newMask,
  simplify,
  smooth,
  threshold,
  traceOuter,
  and,
  type Mask,
  type Point,
  type Rgb,
} from './raster';

export interface SegmentOptions {
  objectMaxLum: number;
  lensMinLum: number;
  lensMaxLum: number;
  closeRadius: number;
  ignoreBottomRows: number;
}

export const defaultSegmentOptions: SegmentOptions = {
  objectMaxLum: 120,
  lensMinLum: 50,
  lensMaxLum: 150,
  closeRadius: 4,
  ignoreBottomRows: 4,
};

export interface FrontSegmentation {
  width: number;
  height: number;
  object: Mask;
  lensLeftImage: Point[];
  lensRightImage: Point[];
  axisX: number;
  sourceSide: 'esquerda' | 'direita';
  touchesLeft: boolean;
  touchesRight: boolean;
  outline: Point[];
  lensOutline: Point[];
  lensCenterY: number;
  frontWidthPx: number;
  frontHeightPx: number;
  lensWidthPx: number;
  lensHeightPx: number;
  bridgePx: number;
  bridgeBottomY: number;
  bridgeTopY: number;
  hingeY: number;
  endPieceHeightPx: number;
  frameColor: [number, number, number];
  lensColor: [number, number, number];
}

function median(valores: number[]): number {
  const v = valores.slice().sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)] ?? 0;
}

function colorOf(img: Rgb, m: Mask, lum: Float32Array, maxLum: number): [number, number, number] {
  const r: number[] = [];
  const g: number[] = [];
  const b: number[] = [];
  for (let i = 0; i < m.data.length; i += 3) {
    if (m.data[i] === 1 && (lum[i] ?? 0) < maxLum) {
      r.push(img.data[i * 4] ?? 0);
      g.push(img.data[i * 4 + 1] ?? 0);
      b.push(img.data[i * 4 + 2] ?? 0);
    }
  }
  return [median(r), median(g), median(b)];
}

interface MirrorCanvas {
  mask: Mask;
  offsetX: number;
}

function mirrorHalf(m: Mask, axisX: number, usarEsquerda: boolean): MirrorCanvas {
  const caixa = boundingBox(m);
  const meia = Math.ceil(Math.max(axisX - caixa.minX, caixa.maxX - axisX)) + 6;
  const largura = 2 * meia + 1;
  const offsetX = meia - axisX;
  const mask = newMask(largura, m.height);
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < largura; x++) {
      const xo = x - offsetX;
      const ladoFonte = usarEsquerda ? xo <= axisX : xo >= axisX;
      const xs = Math.round(ladoFonte ? xo : 2 * axisX - xo);
      const v = xs >= 0 && xs < m.width ? (m.data[y * m.width + xs] ?? 0) : 0;
      mask.data[y * largura + x] = v;
    }
  }
  return { mask, offsetX };
}

function mirrorPoints(pontos: Point[], axisX: number): Point[] {
  return pontos.map((p) => ({ x: 2 * axisX - p.x, y: p.y })).reverse();
}

export function segmentFront(img: Rgb, opts: SegmentOptions = defaultSegmentOptions): FrontSegmentation {
  const { width, height } = img;
  const lum = luminance(img);
  for (let y = height - opts.ignoreBottomRows; y < height; y++) {
    for (let x = 0; x < width; x++) {
      lum[y * width + x] = 255;
    }
  }
  const escuro = threshold(lum, width, height, 0, opts.objectMaxLum);
  const maior = components(escuro)[0];
  if (maior === undefined) {
    throw new Error('Nenhuma armação encontrada na foto frontal');
  }
  const fechado = erode(dilate(maior, opts.closeRadius), opts.closeRadius);
  const objeto = fillHoles(fechado);
  const caixa = boundingBox(maior);

  const interior = erode(objeto, 3);
  const candidatos = and(threshold(lum, width, height, opts.lensMinLum, opts.lensMaxLum), interior);
  const pedacos = components(candidatos);
  const maiorPedaco = count(pedacos[0] ?? newMask(width, height));
  const meio = (caixa.minX + caixa.maxX) / 2;
  const ladoEsq = newMask(width, height);
  const ladoDir = newMask(width, height);
  for (const p of pedacos) {
    if (count(p) < maiorPedaco * 0.02) {
      continue;
    }
    const alvo = centroid(maskPoints(p)).x < meio ? ladoEsq : ladoDir;
    for (let i = 0; i < p.data.length; i++) {
      if (p.data[i] === 1) alvo.data[i] = 1;
    }
  }
  if (count(ladoEsq) === 0 || count(ladoDir) === 0) {
    throw new Error('Não achei as duas lentes na foto frontal');
  }
  const esquerda = convexHull(maskPoints(ladoEsq));
  const direita = convexHull(maskPoints(ladoDir));
  const axisX = (Math.max(...esquerda.map((p) => p.x)) + Math.min(...direita.map((p) => p.x))) / 2;

  const touchesLeft = caixa.minX <= 1;
  const touchesRight = caixa.maxX >= width - 2;
  const usarEsquerda = touchesRight || !touchesLeft;
  const fonteLente = usarEsquerda ? esquerda : mirrorPoints(direita, axisX);
  const outraLente = usarEsquerda ? mirrorPoints(fonteLente, axisX) : direita;

  const espelho = mirrorHalf(objeto, axisX, usarEsquerda);
  const simetrico = espelho.mask;
  const contorno = simplify(smooth(traceOuter(simetrico), 3), 0.6).map((p) => ({ x: p.x - espelho.offsetX, y: p.y }));

  const xsLente = fonteLente.map((p) => p.x);
  const ysLente = fonteLente.map((p) => p.y);
  const lensMinX = Math.min(...xsLente);
  const lensMaxX = Math.max(...xsLente);
  const lensMinY = Math.min(...ysLente);
  const lensMaxY = Math.max(...ysLente);
  const lensCenterY = (lensMinY + lensMaxY) / 2;
  const bordaInterna = usarEsquerda ? lensMaxX : 2 * axisX - lensMinX;

  const caixaSim = boundingBox(simetrico);
  const larguraSim = simetrico.width;
  const colunaEixo = Math.round(axisX + espelho.offsetX);
  let bridgeTopY = -1;
  let bridgeBottomY = -1;
  for (let y = 0; y < height; y++) {
    const v = simetrico.data[y * larguraSim + colunaEixo];
    if (v === 1 && bridgeTopY < 0) {
      bridgeTopY = y;
    }
    if (bridgeTopY >= 0 && v === 0) {
      bridgeBottomY = y;
      break;
    }
  }

  const colunaPonta = Math.round(caixaSim.minX + (caixaSim.maxX - caixaSim.minX) * 0.03);
  let pontaTopo = -1;
  let pontaBase = -1;
  for (let y = 0; y < height; y++) {
    if (simetrico.data[y * larguraSim + colunaPonta] === 1) {
      if (pontaTopo < 0) pontaTopo = y;
      pontaBase = y;
    }
  }

  const lenteMascara = ladoEsq;
  const armacao = newMask(width, height);
  for (let i = 0; i < armacao.data.length; i++) {
    armacao.data[i] = objeto.data[i] === 1 && (lum[i] ?? 255) < 45 ? 1 : 0;
  }

  return {
    width,
    height,
    object: objeto,
    lensLeftImage: esquerda,
    lensRightImage: direita,
    axisX,
    sourceSide: usarEsquerda ? 'esquerda' : 'direita',
    touchesLeft,
    touchesRight,
    outline: contorno,
    lensOutline: usarEsquerda ? fonteLente : outraLente,
    lensCenterY,
    frontWidthPx: caixaSim.maxX - caixaSim.minX + 1,
    frontHeightPx: caixaSim.maxY - caixaSim.minY + 1,
    lensWidthPx: lensMaxX - lensMinX,
    lensHeightPx: lensMaxY - lensMinY,
    bridgePx: 2 * Math.abs(axisX - bordaInterna),
    bridgeBottomY,
    bridgeTopY,
    hingeY: (pontaTopo + pontaBase) / 2,
    endPieceHeightPx: pontaBase - pontaTopo + 1,
    frameColor: colorOf(img, armacao, lum, 45),
    lensColor: colorOf(img, lenteMascara, lum, 255),
  };
}
