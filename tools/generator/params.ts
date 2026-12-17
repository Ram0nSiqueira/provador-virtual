export interface GeneratorParams {
  frontWidthMm: number;
  frontThicknessMm: number;
  wrapAngleDeg: number;
  lensBaseCurve: number;
  lensGrooveMm: number;
  templeLengthMm: number;
  templeThicknessMm: number;
  templeHeightRatio: number;
  templeMidHeightMm: number;
  templeTipHeightMm: number;
  templeBendStartRatio: number;
  templeBendDeg: number;
  pantoscopicDeg: number;
  bevelMm: number;
}

export const defaultParams: GeneratorParams = {
  frontWidthMm: 140,
  frontThicknessMm: 6.5,
  wrapAngleDeg: 6,
  lensBaseCurve: 4,
  lensGrooveMm: 0.6,
  templeLengthMm: 145,
  templeThicknessMm: 5,
  templeHeightRatio: 1.0,
  templeMidHeightMm: 13,
  templeTipHeightMm: 6,
  templeBendStartRatio: 0.7,
  templeBendDeg: 25,
  pantoscopicDeg: 8,
  bevelMm: 0.8,
};

export const provisionalParams: (keyof GeneratorParams)[] = [
  'frontWidthMm',
  'frontThicknessMm',
  'wrapAngleDeg',
  'lensBaseCurve',
  'templeLengthMm',
  'templeThicknessMm',
  'templeHeightRatio',
  'templeMidHeightMm',
  'templeTipHeightMm',
  'templeBendStartRatio',
  'templeBendDeg',
  'pantoscopicDeg',
];

export function parseParamArgs(args: string[], base: GeneratorParams): GeneratorParams {
  const saida = { ...base };
  for (const arg of args) {
    const m = /^--(\w+)=(-?[\d.]+)$/.exec(arg);
    if (m === null) {
      continue;
    }
    const chave = m[1] as keyof GeneratorParams;
    if (chave in saida) {
      saida[chave] = Number(m[2]);
    }
  }
  return saida;
}
