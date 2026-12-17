import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const MODEL_PATH = 'public/models/face_landmarker.task';
const WASM_SRC = 'node_modules/@mediapipe/tasks-vision/wasm';
const WASM_DST = 'public/mediapipe/wasm';
const WASM_FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

mkdirSync(WASM_DST, { recursive: true });
for (const nome of WASM_FILES) {
  copyFileSync(`${WASM_SRC}/${nome}`, `${WASM_DST}/${nome}`);
}
console.log(`WASM copiado para ${WASM_DST}`);

if (!existsSync(MODEL_PATH)) {
  console.log(`Baixando o modelo: ${MODEL_URL}`);
  try {
    const resposta = await fetch(MODEL_URL);
    if (!resposta.ok) {
      throw new Error(`HTTP ${resposta.status}`);
    }
    writeFileSync(MODEL_PATH, Buffer.from(await resposta.arrayBuffer()));
  } catch (erro) {
    console.warn(`Não consegui baixar o modelo (${erro.message}). Baixe à mão e salve em ${MODEL_PATH}.`);
    if (process.env.REQUIRE_MODEL === '1') {
      process.exit(1);
    }
  }
}

if (existsSync(MODEL_PATH)) {
  const hash = createHash('sha256').update(readFileSync(MODEL_PATH)).digest('hex');
  console.log(`Modelo pronto: ${MODEL_PATH} sha256=${hash}`);
}
