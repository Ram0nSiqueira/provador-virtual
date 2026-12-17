export type Delegate = 'GPU' | 'CPU';

export const config = {
  tracking: {
    delegate: 'GPU' as Delegate,
    numFaces: 1,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  },
  camera: {
    idealWidth: 1280,
    idealHeight: 720,
  },
  calibration: {
    irisDiameterMm: 11.7,
    defaultIpdMm: 63,
    minIpdMm: 50,
    maxIpdMm: 75,
    minSamples: 60,
    maxYawPitchDeg: 15,
    minIrisPx: 15,
    minEyeOpenRatio: 0.2,
    maxAngularSpeedDegPerS: 20,
    trimFraction: 0.1,
    highConfidenceMadRatio: 0.02,
    timeoutMs: 10_000,
  },
  fovFit: {
    frames: 60,
    minDeg: 40,
    maxDeg: 90,
    stepDeg: 0.5,
    maxErrorRatio: 0.015,
  },
  render: {
    verticalFovDeg: 63,
    nearCm: 1,
    farCm: 10_000,
    maxPixelRatio: 2,
  },
  debug: {
    statsWindowMs: 10_000,
  },
  assets: {
    wasmDir: 'mediapipe/wasm',
    faceModel: 'models/face_landmarker.task',
    canonicalFace: 'models/canonical_face_model.obj',
    mediapipeVersion: '1.4.0',
    threeVersion: '0.187.0',
  },
} as const;
