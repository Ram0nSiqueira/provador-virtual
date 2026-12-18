import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { Delegate } from '../config/config';
import { isValidMatrix, toColumnMajor } from '../core/matrix';
import type { FaceFrame, TexSource, Tracker } from '../core/types';

export interface FaceTrackerOptions {
  wasmUrl: string;
  modelUrl: string;
  delegate: Delegate;
  rowMajorMatrix: boolean;
  minFaceDetectionConfidence: number;
  minFacePresenceConfidence: number;
  minTrackingConfidence: number;
  numFaces: number;
}

const LANDMARK_COUNT = 478;

export class MediaPipeFaceTracker implements Tracker {
  private landmarker: FaceLandmarker | null = null;
  private ultimoTimestamp = -1;
  private invalidosSeguidos = 0;
  private readonly frame: FaceFrame = {
    timestampMs: 0,
    landmarks: new Float32Array(LANDMARK_COUNT * 3),
    faceMatrix: new Float32Array(16),
    imageWidth: 0,
    imageHeight: 0,
  };

  readonly rawMatrix = new Float32Array(16);
  delegate: Delegate;
  fellBackToCpu = false;
  lastInferenceMs = 0;
  faceCount = 0;
  gpuError: string | null = null;

  constructor(private readonly options: FaceTrackerOptions) {
    this.delegate = options.delegate;
  }

  async init(): Promise<void> {
    const fileset = await FilesetResolver.forVisionTasks(this.options.wasmUrl);
    try {
      this.landmarker = await this.create(fileset, this.delegate);
    } catch (erro) {
      if (this.delegate !== 'GPU') {
        throw erro;
      }
      this.gpuError = erro instanceof Error ? erro.message : String(erro);
      this.delegate = 'CPU';
      this.fellBackToCpu = true;
      this.landmarker = await this.create(fileset, 'CPU');
    }
  }

  private create(fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>, delegate: Delegate) {
    return FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: this.options.modelUrl, delegate },
      runningMode: 'VIDEO',
      numFaces: this.options.numFaces,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: false,
      minFaceDetectionConfidence: this.options.minFaceDetectionConfidence,
      minFacePresenceConfidence: this.options.minFacePresenceConfidence,
      minTrackingConfidence: this.options.minTrackingConfidence,
    });
  }

  get needsCpuFallback(): boolean {
    return this.delegate === 'GPU' && this.invalidosSeguidos >= 3;
  }

  async switchToCpu(): Promise<void> {
    this.dispose();
    this.delegate = 'CPU';
    this.fellBackToCpu = true;
    this.invalidosSeguidos = 0;
    this.ultimoTimestamp = -1;
    await this.init();
  }

  process(source: TexSource, timestampMs: number): FaceFrame | null {
    if (this.landmarker === null) {
      return null;
    }
    const ts = timestampMs <= this.ultimoTimestamp ? this.ultimoTimestamp + 1 : timestampMs;
    this.ultimoTimestamp = ts;
    const inicio = performance.now();
    const resultado = this.landmarker.detectForVideo(source, ts);
    this.lastInferenceMs = performance.now() - inicio;

    this.faceCount = resultado.faceLandmarks.length;
    let escolhido = 0;
    let maior = -1;
    resultado.faceLandmarks.forEach((lm, i) => {
      const a = lm[234];
      const b = lm[454];
      const largura = a === undefined || b === undefined ? 0 : Math.abs(a.x - b.x);
      if (largura > maior) {
        maior = largura;
        escolhido = i;
      }
    });
    const pontos = resultado.faceLandmarks[escolhido];
    const matriz = resultado.facialTransformationMatrixes[escolhido];
    if (pontos === undefined || matriz === undefined) {
      return null;
    }
    let valido = pontos.length >= LANDMARK_COUNT;
    for (let i = 0; i < LANDMARK_COUNT && valido; i++) {
      const p = pontos[i];
      if (p === undefined || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
        valido = false;
        break;
      }
      this.frame.landmarks[i * 3] = p.x;
      this.frame.landmarks[i * 3 + 1] = p.y;
      this.frame.landmarks[i * 3 + 2] = p.z;
    }
    for (let i = 0; i < 16; i++) {
      this.rawMatrix[i] = matriz.data[i] ?? Number.NaN;
    }
    toColumnMajor(this.rawMatrix, this.options.rowMajorMatrix, this.frame.faceMatrix);
    if (!valido || !isValidMatrix(this.frame.faceMatrix)) {
      this.invalidosSeguidos++;
      return null;
    }
    this.invalidosSeguidos = 0;
    this.frame.timestampMs = ts;
    this.frame.imageWidth = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
    this.frame.imageHeight = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
    return this.frame;
  }

  dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
