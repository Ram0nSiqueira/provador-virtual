export interface FaceFrame {
  timestampMs: number;
  landmarks: Float32Array;
  faceMatrix: Float32Array;
  imageWidth: number;
  imageHeight: number;
}

export type TrackingState = 'idle' | 'starting' | 'searching' | 'acquiring' | 'tracking' | 'lost';

export type CalibrationLevel = 'aproximado' | 'estimado' | 'calibrado';

export interface ScaleCalibration {
  level: CalibrationLevel;
  ipdMm: number;
  scaleS: number;
  confidence: number;
}

export type TexSource = HTMLVideoElement | HTMLCanvasElement | ImageBitmap | OffscreenCanvas;

export interface Tracker {
  init(): Promise<void>;
  process(frame: TexSource, timestampMs: number): FaceFrame | null;
  dispose(): void;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
