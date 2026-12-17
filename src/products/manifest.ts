export type DimensionsSource = 'measured' | 'reference-object' | 'temple-marking' | 'provisional';

export interface ProductManifest {
  schemaVersion: number;
  sku: string;
  name: string;
  category: 'glasses' | 'watch' | 'bracelet';
  version: string;
  assets: { model: string; images?: string[] };
  dimensionsSource: DimensionsSource;
  dimensionsNote?: string;
  provisionalFields?: string[];
  provisionalGeometry?: Record<string, { status: string; source?: string; note?: string; params?: string[] }>;
  dimensionsMm?: Record<string, number>;
  tolerancesMm?: Record<string, number>;
  anchoring: { origin: string; nodes: Record<string, string> };
  fit?: { method: string; templeSpreadMaxDeg?: number; templeSpreadWarnDeg?: number };
  materials?: Record<string, unknown>;
  generation?: {
    generatorVersion: string;
    params?: Record<string, number>;
    mmPerPx?: number;
    photoAlignment?: { image: string; widthPx: number; heightPx: number; axisXPx: number; lensCenterYPx: number };
  };
}

const NOS_OBRIGATORIOS = [
  'front',
  'lensLeft',
  'lensRight',
  'hingeLeft',
  'hingeRight',
  'templeLeft',
  'templeRight',
  'noseRest',
  'earRestLeft',
  'earRestRight',
];

const FONTES: DimensionsSource[] = ['measured', 'reference-object', 'temple-marking', 'provisional'];

export function validateManifest(valor: unknown): string[] {
  const erros: string[] = [];
  if (typeof valor !== 'object' || valor === null) {
    return ['manifesto não é um objeto'];
  }
  const m = valor as Partial<ProductManifest>;
  if (m.schemaVersion !== 1) erros.push('schemaVersion deve ser 1');
  if (typeof m.sku !== 'string' || m.sku.length === 0) erros.push('sku obrigatório');
  if (typeof m.name !== 'string' || m.name.length === 0) erros.push('name obrigatório');
  if (m.category !== 'glasses' && m.category !== 'watch' && m.category !== 'bracelet') erros.push('category inválida');
  if (typeof m.assets?.model !== 'string') erros.push('assets.model obrigatório');
  if (m.dimensionsSource === undefined || !FONTES.includes(m.dimensionsSource)) erros.push('dimensionsSource inválido');
  if (m.dimensionsSource === 'measured' && m.dimensionsMm === undefined) erros.push('dimensionsMm obrigatório quando measured');
  if (m.dimensionsSource === 'provisional' && (m.provisionalFields === undefined || m.provisionalFields.length === 0)) {
    erros.push('provisionalFields obrigatório quando provisional');
  }
  const nos = m.anchoring?.nodes;
  if (nos === undefined) {
    erros.push('anchoring.nodes obrigatório');
  } else if (m.category === 'glasses') {
    for (const chave of NOS_OBRIGATORIOS) {
      if (typeof nos[chave] !== 'string') erros.push(`anchoring.nodes.${chave} obrigatório`);
    }
  }
  return erros;
}

export function isProvisional(m: ProductManifest): boolean {
  return m.dimensionsSource !== 'measured';
}
