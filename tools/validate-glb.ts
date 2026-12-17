import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import validator from 'gltf-validator';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { measureGlb, type GlbMeasures } from './generator/measure';
import { validateManifest, type ProductManifest } from '../src/products/manifest';

const PASTA = 'public/products';
const MAX_TRIANGULOS = 30_000;
const MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_TEXTURAS = 4;
const EXTENSOES_PERMITIDAS = [
  'KHR_materials_clearcoat',
  'KHR_materials_transmission',
  'KHR_materials_ior',
  'KHR_materials_variants',
  'KHR_texture_basisu',
  'EXT_meshopt_compression',
];
const NOS = ['glasses', 'frame_front', 'lens_left', 'lens_right', 'nose_rest', 'hinge_left', 'hinge_right', 'temple_left', 'temple_right', 'ear_rest_left', 'ear_rest_right'];

const COMPARACOES: { chave: string; medida: keyof GlbMeasures }[] = [
  { chave: 'frontWidth', medida: 'frontWidthMm' },
  { chave: 'frontHeight', medida: 'frontHeightMm' },
  { chave: 'lensWidth', medida: 'lensWidthMm' },
  { chave: 'lensHeight', medida: 'lensHeightMm' },
  { chave: 'bridge', medida: 'bridgeMm' },
  { chave: 'templeReach', medida: 'templeReachMm' },
];

async function validar(sku: string): Promise<string[]> {
  const erros: string[] = [];
  const pasta = join(PASTA, sku);
  const manifesto = JSON.parse(readFileSync(join(pasta, 'manifest.json'), 'utf8')) as ProductManifest;
  erros.push(...validateManifest(manifesto).map((e) => `manifesto: ${e}`));
  const caminhoGlb = join(pasta, manifesto.assets.model);
  if (!existsSync(caminhoGlb)) {
    return [...erros, `GLB não encontrado: ${caminhoGlb}`];
  }
  const bytes = statSync(caminhoGlb).size;
  const khronos = await validator.validateBytes(new Uint8Array(readFileSync(caminhoGlb)));
  for (const msg of khronos.issues.messages.filter((x) => x.severity <= 1)) {
    erros.push(`glTF Validator: ${msg.code} ${msg.message} ${msg.pointer ?? ''}`);
  }
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(caminhoGlb);
  const m = measureGlb(doc);

  for (const no of NOS) {
    if (!m.nodes.includes(no)) erros.push(`nó ausente: ${no}`);
  }
  if (m.triangles > MAX_TRIANGULOS) erros.push(`triângulos: ${m.triangles} > ${MAX_TRIANGULOS}`);
  if (bytes > MAX_BYTES) erros.push(`tamanho: ${bytes} bytes > ${MAX_BYTES}`);
  if (m.textures > MAX_TEXTURAS) erros.push(`texturas: ${m.textures} > ${MAX_TEXTURAS}`);
  for (const ext of m.extensions) {
    if (!EXTENSOES_PERMITIDAS.includes(ext)) erros.push(`extensão não permitida: ${ext}`);
  }
  if (m.frontWidthMm < 100 || m.frontWidthMm > 180) erros.push(`largura da frente fora do plausível (unidade?): ${m.frontWidthMm.toFixed(1)} mm`);

  const linhas: string[] = [];
  const dims = manifesto.dimensionsMm ?? {};
  const tol = manifesto.tolerancesMm ?? {};
  for (const c of COMPARACOES) {
    const esperado = dims[c.chave];
    const medido = m[c.medida] as number;
    if (esperado === undefined) continue;
    const limite = tol[c.chave] ?? tol['default'] ?? 0.3;
    const diff = medido - esperado;
    const ok = Math.abs(diff) <= limite;
    linhas.push(`  ${c.chave.padEnd(12)} manifesto ${esperado.toFixed(1).padStart(6)}  glb ${medido.toFixed(2).padStart(7)}  dif ${diff.toFixed(2).padStart(6)}  tol ±${limite}  ${ok ? 'ok' : 'FALHA'}`);
    if (!ok) erros.push(`${c.chave}: GLB ${medido.toFixed(2)} mm, manifesto ${esperado} mm (tol ±${limite})`);
  }
  console.log(`\n${sku} — ${manifesto.name}`);
  if (manifesto.dimensionsSource !== 'measured') {
    console.log(`  AVISO: escala ${manifesto.dimensionsSource.toUpperCase()} — medidas não são reais`);
  }
  console.log(linhas.join('\n'));
  console.log(`  glTF Validator: ${khronos.issues.numErrors} erro(s), ${khronos.issues.numWarnings} aviso(s)`);
  console.log(`  triângulos ${m.triangles} | ${(bytes / 1024).toFixed(0)} KB | texturas ${m.textures} | extensões ${m.extensions.join(', ') || '—'}`);
  return erros;
}

async function main(): Promise<void> {
  const indice = JSON.parse(readFileSync(join(PASTA, 'index.json'), 'utf8')) as { products: string[] };
  let falhas = 0;
  for (const sku of indice.products) {
    const erros = await validar(sku);
    for (const e of erros) console.error(`  ERRO ${e}`);
    falhas += erros.length;
  }
  if (falhas > 0) {
    console.error(`\nvalidate:glb falhou com ${falhas} erro(s)`);
    process.exit(1);
  }
  console.log('\nvalidate:glb ok');
}

void main();
