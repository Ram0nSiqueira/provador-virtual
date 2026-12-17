export function sortedCopy(values: readonly number[]): number[] {
  const copia = values.slice();
  copia.sort((a, b) => a - b);
  return copia;
}

export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) {
    return Number.NaN;
  }
  const ordenados = sortedCopy(values);
  const posicao = (ordenados.length - 1) * (p / 100);
  const baixo = Math.floor(posicao);
  const alto = Math.ceil(posicao);
  const vBaixo = ordenados[baixo] ?? Number.NaN;
  const vAlto = ordenados[alto] ?? Number.NaN;
  return vBaixo + (vAlto - vBaixo) * (posicao - baixo);
}

export function median(values: readonly number[]): number {
  return percentile(values, 50);
}

export function mad(values: readonly number[]): number {
  const m = median(values);
  const desvios = values.map((v) => Math.abs(v - m));
  return median(desvios);
}

export function trimExtremes(values: readonly number[], fraction: number): number[] {
  const ordenados = sortedCopy(values);
  const cortarCadaLado = Math.floor((ordenados.length * fraction) / 2);
  return ordenados.slice(cortarCadaLado, ordenados.length - cortarCadaLado);
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) {
    return Number.NaN;
  }
  let soma = 0;
  for (const v of values) {
    soma += v;
  }
  return soma / values.length;
}

export class RollingWindow {
  private amostras: { t: number; v: number }[] = [];

  constructor(private readonly janelaMs: number) {}

  push(t: number, v: number): void {
    this.amostras.push({ t, v });
    while (this.amostras.length > 0 && (this.amostras[0]?.t ?? t) < t - this.janelaMs) {
      this.amostras.shift();
    }
  }

  values(): number[] {
    return this.amostras.map((a) => a.v);
  }

  clear(): void {
    this.amostras = [];
  }
}
