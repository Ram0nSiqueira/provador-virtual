import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { KHRMaterialsClearcoat } from '@gltf-transform/extensions';
import { exportGlb } from './export';
import { buildModel } from './geometry';
import { readImage, writeOverlay } from './io';
import { frontSilhouette, measureGlb } from './measure';
import { defaultParams, parseParamArgs, provisionalParams } from './params';
import { iou } from './raster';
import { segmentFront } from './segment';

export const GENERATOR_VERSION = '0.1.0';

function arg(nome: string): string | undefined {
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a?.slice(nome.length + 3);
}

function r(v: number, casas = 1): number {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
}

async function main(): Promise<void> {
  const frontal = arg('front');
  const lateral = arg('side');
  const sku = arg('sku') ?? 'OC-0001';
  const nome = arg('name') ?? sku;
  const saida = arg('out') ?? `public/products/${sku}`;
  const relatorios = arg('reports') ?? `docs/test-reports/fase-2-${sku}`;
  if (frontal === undefined) {
    console.error('Uso: npm run generate -- --front=foto.jpg [--side=foto.jpg] [--sku=OC-0001] [--frontWidthMm=140 ...]');
    process.exit(1);
  }
  const params = parseParamArgs(process.argv.slice(2), defaultParams);
  const img = readImage(frontal);
  const seg = segmentFront(img);
  const modelo = buildModel(seg, params);

  const lenteTransmitancia = 0.1;
  const glb = await exportGlb(
    modelo,
    {
      frameColorSrgb: seg.frameColor.map((c) => Math.round(c * 0.4)) as [number, number, number],
      frameRoughness: 0.15,
      frameClearcoat: 1,
      lensColorSrgb: seg.lensColor,
      lensOpacity: 1 - lenteTransmitancia,
    },
    GENERATOR_VERSION,
  );

  mkdirSync(join(saida, 'images'), { recursive: true });
  mkdirSync(relatorios, { recursive: true });
  writeFileSync(join(saida, 'model.glb'), glb);
  const nomeFrontal = `frontal${extname(frontal).toLowerCase()}`;
  copyFileSync(frontal, join(saida, 'images', nomeFrontal));
  const imagens = [`images/${nomeFrontal}`];
  let nomeLateral: string | null = null;
  if (lateral !== undefined) {
    nomeLateral = `lateral-45${extname(lateral).toLowerCase()}`;
    copyFileSync(lateral, join(saida, 'images', nomeLateral));
    imagens.push(`images/${nomeLateral}`);
  }

  const io = new NodeIO().registerExtensions([KHRMaterialsClearcoat]);
  const doc = await io.readBinary(glb);
  const medidas = measureGlb(doc);

  const pxPorM = 1000 / modelo.mmPerPx;
  const silhueta = frontSilhouette(doc, ['frame_front', 'lens_left', 'lens_right'], pxPorM, seg.axisX, seg.lensCenterY, img.width, img.height);
  const ladoFonte = seg.sourceSide === 'esquerda' ? (x: number) => x <= seg.axisX : (x: number) => x >= seg.axisX;
  const iouFonte = iou(silhueta, seg.object, (x) => ladoFonte(x));
  const iouOutro = iou(silhueta, seg.object, (x) => !ladoFonte(x) && x < img.width - 3 && x > 2);

  const dimensionsMm = {
    lensWidth: r(medidas.lensWidthMm),
    lensHeight: r(medidas.lensHeightMm),
    bridge: r(medidas.bridgeMm),
    templeLength: params.templeLengthMm,
    templeReach: r(medidas.templeReachMm),
    frontWidth: r(medidas.frontWidthMm),
    frontHeight: r(medidas.frontHeightMm),
    frontThickness: params.frontThicknessMm,
    templeThickness: params.templeThicknessMm,
    templeWidth: r(seg.endPieceHeightPx * modelo.mmPerPx * params.templeHeightRatio),
    wrapAngleDeg: params.wrapAngleDeg,
    pantoscopicDeg: params.pantoscopicDeg,
  };

  const manifesto = {
    schemaVersion: 1,
    sku,
    name: nome,
    category: 'glasses',
    version: '0.1.0',
    assets: { model: 'model.glb', images: imagens },
    dimensionsSource: 'provisional',
    dimensionsNote:
      'Medidas PROVISÓRIAS. Sem medida física nem objeto de referência na foto: a escala vem da largura frontal assumida (frontWidthMm). As proporções vêm da foto frontal. Não usar como dimensão real.',
    provisionalFields: ['dimensionsMm.*', ...provisionalParams.map((p) => `generation.params.${p}`), 'materials.lenses.transmittance', 'geometry.temples'],
    provisionalGeometry: {
      temples: {
        status: 'provisional',
        source: nomeLateral === null ? 'paramétrica (valores típicos)' : `paramétrica, inspirada em images/${nomeLateral}`,
        note: 'Hastes PROVISÓRIAS: a foto de 45° pode ser de outro modelo. Substituir quando houver foto lateral e medidas do produto.',
        params: ['templeLengthMm', 'templeThicknessMm', 'templeHeightRatio', 'templeMidHeightMm', 'templeTipHeightMm', 'templeBendStartRatio', 'templeBendDeg', 'pantoscopicDeg'],
      },
    },
    dimensionsMm,
    tolerancesMm: { default: 0.3, frontWidth: 0.5, templeLength: 1.0, templeReach: 1.0 },
    anchoring: {
      origin: 'boxed-centre-line-back-face',
      nodes: {
        front: 'frame_front',
        lensLeft: 'lens_left',
        lensRight: 'lens_right',
        hingeLeft: 'hinge_left',
        hingeRight: 'hinge_right',
        templeLeft: 'temple_left',
        templeRight: 'temple_right',
        noseRest: 'nose_rest',
        earRestLeft: 'ear_rest_left',
        earRestRight: 'ear_rest_right',
      },
    },
    fit: { method: 'physical-seating', templeSpreadMaxDeg: 20.0, templeSpreadWarnDeg: 10.0 },
    materials: {
      frame: { type: 'acetate', baseColor: '#' + seg.frameColor.map((c) => Math.round(c * 0.4).toString(16).padStart(2, '0')).join(''), roughness: 0.15, clearcoat: 1 },
      lenses: {
        type: 'solar',
        tint: '#' + seg.lensColor.map((c) => c.toString(16).padStart(2, '0')).join(''),
        transmittance: lenteTransmitancia,
      },
    },
    generation: {
      generatorVersion: GENERATOR_VERSION,
      inputs: { front: `images/${nomeFrontal}`, side: nomeLateral === null ? null : `images/${nomeLateral}` },
      sideUsage: 'referência visual apenas (vista em perspectiva, não ortográfica)',
      params,
      scaleResidualMm: null,
      mmPerPx: r(modelo.mmPerPx, 5),
      sourceHalf: seg.sourceSide,
      photoAlignment: {
        image: `images/${nomeFrontal}`,
        widthPx: img.width,
        heightPx: img.height,
        axisXPx: r(seg.axisX, 2),
        lensCenterYPx: r(seg.lensCenterY, 2),
      },
    },
  };
  writeFileSync(join(saida, 'manifest.json'), JSON.stringify(manifesto, null, 2) + '\n');

  const relatorio = {
    sku,
    generatorVersion: GENERATOR_VERSION,
    geradoEm: new Date().toISOString(),
    fotos: { frontal: basename(frontal), lateral: lateral === undefined ? null : basename(lateral) },
    segmentacao: {
      larguraFotoPx: img.width,
      alturaFotoPx: img.height,
      eixoSimetriaPx: r(seg.axisX),
      metadeUsada: seg.sourceSide,
      armacaoCortadaNaBorda: { esquerda: seg.touchesLeft, direita: seg.touchesRight },
      larguraFrentePx: seg.frontWidthPx,
      lentePx: { largura: seg.lensWidthPx, altura: seg.lensHeightPx },
      pontePx: r(seg.bridgePx),
    },
    escala: { origem: 'provisional', larguraFrenteAssumidaMm: params.frontWidthMm, mmPorPx: r(modelo.mmPerPx, 5), residuoMm: null },
    medidasDoGlbMm: Object.fromEntries(Object.entries(medidas).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, r(v as number, 2)])),
    triangulos: medidas.triangles,
    bytesGlb: glb.byteLength,
    iou: {
      frontalMetadeFonte: r(iouFonte, 4),
      frontalOutraMetade: r(iouOutro, 4),
      lateral: null,
      lateralMotivo: 'sem foto lateral ortográfica; a foto de 45° é só referência visual',
    },
    observacoes: [
      'A foto frontal tem perspectiva (câmera um pouco acima) e não é ortográfica: o IoU mede fidelidade à foto, não ao objeto físico.',
      'A ponta direita da armação está cortada na borda da foto; o contorno usa a metade esquerda espelhada.',
      'Profundidade, espessuras, curvatura e hastes são paramétricas e provisórias.',
      'Relevos facetados das hastes vistos na foto de 45° não foram modelados nesta versão.',
    ],
  };
  writeFileSync(join(relatorios, 'relatorio-gerador.json'), JSON.stringify(relatorio, null, 2) + '\n');
  writeOverlay(join(relatorios, 'segmentacao.png'), img, silhueta, [
    { pontos: seg.outline, cor: [255, 0, 0] },
    { pontos: seg.lensOutline, cor: [0, 200, 0] },
  ]);
  console.log(JSON.stringify({ medidas: dimensionsMm, iou: relatorio.iou, triangulos: medidas.triangles, bytes: glb.byteLength }, null, 2));
}

void main();
