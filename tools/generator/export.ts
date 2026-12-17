import { Document, NodeIO, type Material, type Node } from '@gltf-transform/core';
import { KHRMaterialsClearcoat } from '@gltf-transform/extensions';
import type * as THREE from 'three';
import type { GeneratedModel, Vec3 } from './geometry';

export function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export interface MaterialSpec {
  frameColorSrgb: [number, number, number];
  frameRoughness: number;
  frameClearcoat: number;
  lensColorSrgb: [number, number, number];
  lensOpacity: number;
}

const MM = 0.001;

function addMesh(doc: Document, nome: string, g: THREE.BufferGeometry, material: Material): Node {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const posicoes = new Float32Array(pos.count * 3);
  const normais = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    posicoes[i * 3] = pos.getX(i) * MM;
    posicoes[i * 3 + 1] = pos.getY(i) * MM;
    posicoes[i * 3 + 2] = pos.getZ(i) * MM;
    normais[i * 3] = nor.getX(i);
    normais[i * 3 + 1] = nor.getY(i);
    normais[i * 3 + 2] = nor.getZ(i);
  }
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(posicoes).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normais).setBuffer(buffer))
    .setMaterial(material);
  const idx = g.index;
  if (idx !== null) {
    const arr = pos.count > 65535 ? new Uint32Array(idx.count) : new Uint16Array(idx.count);
    for (let i = 0; i < idx.count; i++) {
      arr[i] = idx.getX(i);
    }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(arr).setBuffer(buffer));
  }
  const mesh = doc.createMesh(nome).addPrimitive(prim);
  return doc.createNode(nome).setMesh(mesh);
}

function t(v: Vec3): [number, number, number] {
  return [v.x * MM, v.y * MM, v.z * MM];
}

function quatX(graus: number): [number, number, number, number] {
  const a = (graus * Math.PI) / 360;
  return [Math.sin(a), 0, 0, Math.cos(a)];
}

export async function exportGlb(model: GeneratedModel, mat: MaterialSpec, generatorVersion: string): Promise<Uint8Array> {
  const doc = new Document();
  doc.createBuffer();
  doc.getRoot().getAsset().generator = `provador-virtual gerador ${generatorVersion}`;

  const clearcoatExt = doc.createExtension(KHRMaterialsClearcoat);
  const armacao = doc
    .createMaterial('acetato_preto')
    .setBaseColorFactor([...mat.frameColorSrgb.map(srgbToLinear), 1] as [number, number, number, number])
    .setMetallicFactor(0)
    .setRoughnessFactor(mat.frameRoughness);
  armacao.setExtension(
    'KHR_materials_clearcoat',
    clearcoatExt.createClearcoat().setClearcoatFactor(mat.frameClearcoat).setClearcoatRoughnessFactor(0.05),
  );
  const lente = doc
    .createMaterial('lente_solar')
    .setBaseColorFactor([...mat.lensColorSrgb.map(srgbToLinear), mat.lensOpacity] as [number, number, number, number])
    .setMetallicFactor(0)
    .setRoughnessFactor(0.05)
    .setAlphaMode('BLEND')
    .setDoubleSided(true);

  const raiz = doc.createNode('glasses');
  raiz.addChild(addMesh(doc, 'frame_front', model.front, armacao));
  raiz.addChild(addMesh(doc, 'lens_left', model.lensLeft, lente));
  raiz.addChild(addMesh(doc, 'lens_right', model.lensRight, lente));
  raiz.addChild(doc.createNode('nose_rest').setTranslation(t(model.noseRest)));

  const lados = [
    { lado: 'left', dobradica: model.hingeLeft, geometria: model.templeLeft },
    { lado: 'right', dobradica: model.hingeRight, geometria: model.templeRight },
  ];
  for (const l of lados) {
    const dob = doc.createNode(`hinge_${l.lado}`).setTranslation(t(l.dobradica)).setRotation(quatX(model.hingePitchDeg));
    const haste = addMesh(doc, `temple_${l.lado}`, l.geometria, armacao);
    haste.addChild(doc.createNode(`ear_rest_${l.lado}`).setTranslation(t(model.earRestLocal)));
    dob.addChild(haste);
    raiz.addChild(dob);
  }
  doc.createScene('cena').addChild(raiz);
  const io = new NodeIO().registerExtensions([KHRMaterialsClearcoat]);
  return io.writeBinary(doc);
}
