export interface RecordedFrame {
  t: number;
  landmarks: number[];
  matrix: number[];
}

function download(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export class SessionRecorder {
  private gravador: MediaRecorder | null = null;
  private pedacos: Blob[] = [];
  private quadros: RecordedFrame[] = [];
  private inicio = 0;
  recording = false;

  static consent(): boolean {
    return window.confirm(
      'Gravar 10 segundos de vídeo do rosto e dos pontos rastreados? Os arquivos ficam só neste aparelho e nada é enviado. Grave apenas pessoas que concordaram.',
    );
  }

  start(stream: MediaStream, duracaoMs: number, aoTerminar: (ok: boolean) => void): void {
    if (this.recording || typeof MediaRecorder === 'undefined') {
      aoTerminar(false);
      return;
    }
    const tipo = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    this.pedacos = [];
    this.quadros = [];
    this.inicio = performance.now();
    this.gravador = new MediaRecorder(stream, tipo === undefined ? undefined : { mimeType: tipo });
    this.gravador.ondataavailable = (e) => {
      if (e.data.size > 0) this.pedacos.push(e.data);
    };
    this.gravador.onstop = () => {
      this.recording = false;
      const mime = this.gravador?.mimeType ?? 'video/webm';
      const extensao = mime.includes('mp4') ? 'mp4' : 'webm';
      const carimbo = new Date().toISOString().replace(/[:.]/g, '-');
      download(new Blob(this.pedacos, { type: mime }), `sessao-${carimbo}.${extensao}`);
      download(new Blob([JSON.stringify({ inicio: this.inicio, quadros: this.quadros })], { type: 'application/json' }), `sessao-${carimbo}.json`);
      aoTerminar(true);
    };
    this.recording = true;
    this.gravador.start(1000);
    setTimeout(() => this.gravador?.stop(), duracaoMs);
  }

  addFrame(t: number, landmarks: Float32Array, matrix: Float32Array): void {
    if (!this.recording) return;
    this.quadros.push({
      t: t - this.inicio,
      landmarks: Array.from(landmarks, (v) => Math.round(v * 1e5) / 1e5),
      matrix: Array.from(matrix),
    });
  }
}
