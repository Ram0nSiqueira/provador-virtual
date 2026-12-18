export type CameraErrorKind = 'negada' | 'sem-camera' | 'ocupada' | 'inseguro' | 'desconhecido';

export class CameraError extends Error {
  constructor(
    readonly kind: CameraErrorKind,
    readonly original?: unknown,
  ) {
    super(`camera: ${kind}`);
    this.name = 'CameraError';
  }
}

function errorKind(erro: unknown): CameraErrorKind {
  const nome = erro instanceof DOMException || erro instanceof Error ? erro.name : '';
  if (nome === 'NotAllowedError' || nome === 'SecurityError') {
    return 'negada';
  }
  if (nome === 'NotFoundError') {
    return 'sem-camera';
  }
  if (nome === 'NotReadableError' || nome === 'AbortError') {
    return 'ocupada';
  }
  return 'desconhecido';
}

export async function openFrontCamera(idealWidth: number, idealHeight: number): Promise<MediaStream> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('inseguro');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: idealWidth }, height: { ideal: idealHeight } },
    });
  } catch (erro) {
    const nome = erro instanceof Error ? erro.name : '';
    if (nome !== 'OverconstrainedError') {
      throw new CameraError(errorKind(erro), erro);
    }
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user' } });
  } catch (erro) {
    const nome = erro instanceof Error ? erro.name : '';
    throw new CameraError(nome === 'OverconstrainedError' ? 'desconhecido' : errorKind(erro), erro);
  }
}

export function stopStream(stream: MediaStream | null): void {
  if (stream === null) {
    return;
  }
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export function isEmbeddedBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|Instagram|Line\/|WhatsApp|TikTok|Snapchat|; wv\)/i.test(userAgent);
}
