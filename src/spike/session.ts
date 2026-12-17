import { config, type Delegate } from '../config/config';
import { CameraError, isEmbeddedBrowser, openFrontCamera, stopStream } from '../camera/camera';
import { eulerYXZDeg, toColumnMajor, type EulerDeg } from '../core/matrix';
import { percentile, RollingWindow } from '../core/stats';
import { NetworkWatch } from '../debug/network';
import { DebugPanel } from '../debug/panel';
import { FaceScene } from '../render/scene';
import { MediaPipeFaceTracker } from '../tracking/faceTracker';
import {
  fitFov,
  parseObjTriangles,
  parseObjVertices,
  RIGID_LANDMARKS,
  type FovFitResult,
  type FovSample,
} from '../tracking/fovFit';
import { IpdCollector, type IpdRejectReason, type IpdResult } from '../tracking/iris';
import { msg } from '../ui/messages';
import { el, setMessage, showError, showScreen } from '../ui/screens';

interface FovReport {
  melhorOrdem: 'colunas' | 'linhas';
  colunas: Omit<FovFitResult, 'curve'> | null;
  linhas: Omit<FovFitResult, 'curve'> | null;
  curvaResumo: { fovDeg: number; errorRatio: number }[];
  rigidos: Omit<FovFitResult, 'curve'> | null;
  quadros: number;
  passa: boolean;
}

interface DpReport extends IpdResult {
  tempoMs: number;
  dpInformadaMm: number | null;
  erroMm: number | null;
}

const params = new URLSearchParams(location.search);
const DEBUG = params.get('debug') === '1';
const DELEGATE: Delegate = params.get('delegate')?.toUpperCase() === 'CPU' ? 'CPU' : 'GPU';
const ROW_MAJOR = params.get('matriz') === 'linha';
const FOV_INICIAL = Number(params.get('fov')) || config.render.verticalFovDeg;
const DP_INFORMADA = Number(params.get('dp')) || null;
const BASE = import.meta.env.BASE_URL;
const RES = Number(params.get('res')) === 640 ? { w: 640, h: 480 } : { w: config.camera.idealWidth, h: config.camera.idealHeight };

function since(nome: string): number | null {
  const inicio = performance.getEntriesByName('tryon:toque')[0];
  const fim = performance.getEntriesByName(nome)[0];
  if (inicio === undefined || fim === undefined) {
    return null;
  }
  return Math.round(fim.startTime - inicio.startTime);
}

function mark(nome: string): void {
  if (performance.getEntriesByName(nome).length === 0) {
    performance.mark(nome);
  }
}

function round(v: number | null | undefined, casas = 1): number | null {
  if (v === null || v === undefined || !Number.isFinite(v)) {
    return null;
  }
  const f = 10 ** casas;
  return Math.round(v * f) / f;
}

class Session {
  private readonly video = el<HTMLVideoElement>('video');
  private readonly canvas = el<HTMLCanvasElement>('canvas');
  private readonly contorno = el('contorno');
  private stream: MediaStream | null = null;
  private tracker: MediaPipeFaceTracker;
  private scene: FaceScene | null = null;
  private canonical: Float32Array = new Float32Array(0);
  private panel: DebugPanel | null = null;
  private wakeLock: WakeLockSentinel | null = null;

  private rodando = false;
  private trocandoDelegate = false;
  private handleRvfc = 0;
  private handleRaf = 0;
  private ultimoTempoVideo = -1;
  private ultimoAgora = 0;
  private ultimoApresentado = -1;
  private quadrosCamera = 0;
  private quadrosProcessados = 0;
  private timerOculto: number | undefined;
  private timerPainel: number | undefined;

  private readonly janelaFrame = new RollingWindow(config.debug.statsWindowMs);
  private readonly janelaInferencia = new RollingWindow(config.debug.statsWindowMs);

  private rostoPresente = false;
  private euler: EulerDeg = { yaw: 0, pitch: 0, roll: 0 };
  private velocidadeAngular = 0;
  private ultimoEulerT = 0;

  private coletandoFov = false;
  private amostrasFov: { landmarks: Float32Array; raw: Float32Array; w: number; h: number }[] = [];
  private fov: FovReport | null = null;

  private readonly coletorDp = new IpdCollector({ ...config.calibration });
  private coletandoDp = false;
  private inicioDp = 0;
  private ultimaRejeicaoDp: IpdRejectReason | null = null;
  private dp: DpReport | null = null;
  private wasmContentType = 'não verificado';
  private readonly rede = new NetworkWatch();
  private inicioSessao = 0;

  private readonly aoRedimensionar = () => this.resize();
  private readonly aoMudarVisibilidade = () => this.onVisibility();

  constructor() {
    this.tracker = this.newTracker(DELEGATE);
  }

  private newTracker(delegate: Delegate): MediaPipeFaceTracker {
    return new MediaPipeFaceTracker({
      wasmUrl: BASE + config.assets.wasmDir,
      modelUrl: BASE + config.assets.faceModel,
      delegate,
      rowMajorMatrix: ROW_MAJOR,
      minFaceDetectionConfidence: config.tracking.minFaceDetectionConfidence,
      minFacePresenceConfidence: config.tracking.minFacePresenceConfidence,
      minTrackingConfidence: config.tracking.minTrackingConfidence,
    });
  }

  async start(): Promise<void> {
    this.rede.start();
    this.inicioSessao = performance.now();
    showScreen('prova');
    el('selo').textContent = msg.seloAproximado;
    el('btn-fechar').onclick = () => this.close();
    el('pausa').hidden = true;
    this.contorno.classList.remove('oculto');

    let passos = 0;
    const passo = () => {
      passos++;
      setMessage(msg.preparando(Math.round((passos / 4) * 100)));
    };
    setMessage(msg.preparando(0));

    const camera = openFrontCamera(RES.w, RES.h).then((s) => {
      mark('tryon:camera');
      passo();
      return s;
    });
    const ia = this.tracker.init().then(() => {
      mark('tryon:ia');
      passo();
    });
    const malha = fetch(BASE + config.assets.canonicalFace)
      .then((r) => {
        if (!r.ok) {
          throw new Error(`malha HTTP ${r.status}`);
        }
        return r.text();
      })
      .then((t) => {
        passo();
        return t;
      });

    let textoMalha: string;
    try {
      [this.stream, , textoMalha] = await Promise.all([camera, ia, malha]);
    } catch (erro) {
      camera.then(stopStream, () => undefined);
      this.tracker.dispose();
      this.handleStartError(erro);
      return;
    }

    this.canonical = parseObjVertices(textoMalha);
    this.video.srcObject = this.stream;
    await this.video.play();
    await this.waitForVideoSize();
    passo();

    this.scene = new FaceScene({
      canvas: this.canvas,
      video: this.video,
      canonicalVertices: this.canonical,
      canonicalTriangles: parseObjTriangles(textoMalha),
      verticalFovDeg: FOV_INICIAL,
      nearCm: config.render.nearCm,
      farCm: config.render.farCm,
      maxPixelRatio: config.render.maxPixelRatio,
      debug: DEBUG,
    });
    this.resize();
    window.addEventListener('resize', this.aoRedimensionar);
    this.video.addEventListener('resize', this.aoRedimensionar);
    document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
    void this.requestWakeLock();
    if (DEBUG) {
      this.createPanel();
      void this.checkWasmType();
    }
    setMessage(msg.semRosto);
    this.rodando = true;
    this.schedule();
  }

  private handleStartError(erro: unknown): void {
    console.error(erro);
    const recomecar = () => location.reload();
    if (erro instanceof CameraError) {
      if (isEmbeddedBrowser(navigator.userAgent) && erro.kind !== 'ocupada') {
        showError(msg.erro.embutido, '', msg.copiarLink, () => {
          void navigator.clipboard?.writeText(location.href).then(() => {
            el('erro-ajuda').textContent = msg.linkCopiado;
          });
        });
        return;
      }
      if (erro.kind === 'negada') {
        showError(msg.erro.negada, msg.erro.negadaAjuda, msg.tentarDeNovo, recomecar);
        return;
      }
      showError(msg.erro[erro.kind], '', msg.tentarDeNovo, recomecar);
      return;
    }
    showError(msg.erro.carregar, '', msg.tentarDeNovo, recomecar);
  }

  private waitForVideoSize(): Promise<void> {
    if (this.video.videoWidth > 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.video.addEventListener('loadedmetadata', () => resolve(), { once: true });
    });
  }

  private resize(): void {
    if (this.scene === null || this.video.videoWidth === 0) {
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    this.scene.resize(rect.width, rect.height, this.video.videoWidth, this.video.videoHeight);
  }

  private schedule(): void {
    if (!this.rodando) {
      return;
    }
    if ('requestVideoFrameCallback' in this.video) {
      this.handleRvfc = this.video.requestVideoFrameCallback((agora, meta) => {
        this.processFrame(agora, meta.presentedFrames);
        this.schedule();
      });
    } else {
      this.handleRaf = requestAnimationFrame((agora) => {
        const v = this.video as HTMLVideoElement;
        if (v.currentTime !== this.ultimoTempoVideo) {
          this.ultimoTempoVideo = v.currentTime;
          this.processFrame(agora, -1);
        }
        this.schedule();
      });
    }
  }

  private cancelSchedule(): void {
    if ('cancelVideoFrameCallback' in this.video) {
      this.video.cancelVideoFrameCallback(this.handleRvfc);
    }
    cancelAnimationFrame(this.handleRaf);
  }

  private processFrame(agora: number, apresentados: number): void {
    if (this.scene === null || this.trocandoDelegate) {
      return;
    }
    if (this.ultimoAgora > 0) {
      this.janelaFrame.push(agora, agora - this.ultimoAgora);
    }
    this.ultimoAgora = agora;
    if (apresentados >= 0) {
      if (this.ultimoApresentado >= 0) {
        this.quadrosCamera += apresentados - this.ultimoApresentado;
        this.quadrosProcessados += 1;
      }
      this.ultimoApresentado = apresentados;
    }

    const rosto = this.tracker.process(this.video, agora);
    this.janelaInferencia.push(agora, this.tracker.lastInferenceMs);
    if (this.tracker.needsCpuFallback) {
      void this.fallbackToCpu();
      return;
    }

    if (rosto === null) {
      this.rostoPresente = false;
      this.scene.setFace(null);
      this.scene.setLandmarks(null);
      this.contorno.classList.remove('oculto');
      if (!this.coletandoFov && !this.coletandoDp) {
        setMessage(msg.semRosto);
      }
    } else {
      mark('tryon:primeiro-rosto');
      this.updateAngles(rosto.faceMatrix, agora);
      this.rostoPresente = true;
      this.scene.setFace(rosto.faceMatrix);
      this.scene.setLandmarks(rosto.landmarks);
      this.contorno.classList.add('oculto');
      if (!this.coletandoFov && !this.coletandoDp) {
        setMessage('');
      }
      if (this.coletandoFov) {
        this.collectFov(rosto.landmarks, rosto.imageWidth, rosto.imageHeight);
      }
      if (this.coletandoDp) {
        this.collectDp(rosto.landmarks, rosto.imageWidth, rosto.imageHeight, agora);
      }
    }
    this.scene.render();
  }

  private updateAngles(matriz: Float32Array, agora: number): void {
    const novo = eulerYXZDeg(matriz);
    const dt = (agora - this.ultimoEulerT) / 1000;
    if (this.ultimoEulerT > 0 && dt > 0) {
      const delta = Math.hypot(novo.yaw - this.euler.yaw, novo.pitch - this.euler.pitch, novo.roll - this.euler.roll);
      this.velocidadeAngular = delta / dt;
    }
    this.euler = novo;
    this.ultimoEulerT = agora;
  }

  private async fallbackToCpu(): Promise<void> {
    if (this.trocandoDelegate) {
      return;
    }
    this.trocandoDelegate = true;
    try {
      await this.tracker.switchToCpu();
    } finally {
      this.trocandoDelegate = false;
    }
  }

  private startFov(): void {
    this.amostrasFov = [];
    this.fov = null;
    this.coletandoFov = true;
    setMessage(msg.mexaDevagar);
  }

  private collectFov(landmarks: Float32Array, w: number, h: number): void {
    this.amostrasFov.push({ landmarks: landmarks.slice(), raw: this.tracker.rawMatrix.slice(), w, h });
    if (this.amostrasFov.length < config.fovFit.frames) {
      return;
    }
    this.coletandoFov = false;
    setMessage('Calculando a FOV…');
    window.setTimeout(() => this.finishFov(), 30);
  }

  private finishFov(): void {
    const montar = (rowMajor: boolean): FovSample[] =>
      this.amostrasFov.map((a) => ({
        landmarks: a.landmarks,
        matrixColumnMajor: toColumnMajor(a.raw, rowMajor),
        width: a.w,
        height: a.h,
      }));
    const { minDeg, maxDeg, stepDeg, maxErrorRatio } = config.fovFit;
    const colunas = fitFov(montar(false), this.canonical, minDeg, maxDeg, stepDeg);
    const linhas = fitFov(montar(true), this.canonical, minDeg, maxDeg, stepDeg);
    const erroColunas = colunas?.errorRatio ?? Number.POSITIVE_INFINITY;
    const erroLinhas = linhas?.errorRatio ?? Number.POSITIVE_INFINITY;
    const melhorOrdem = erroColunas <= erroLinhas ? 'colunas' : 'linhas';
    const melhor = melhorOrdem === 'colunas' ? colunas : linhas;
    const resumir = (r: FovFitResult | null) =>
      r === null ? null : { bestFovDeg: r.bestFovDeg, meanErrorPx: round(r.meanErrorPx, 2) ?? 0, errorRatio: round(r.errorRatio, 4) ?? 0 };
    const rigidos = fitFov(montar(melhorOrdem === 'linhas'), this.canonical, minDeg, maxDeg, stepDeg, RIGID_LANDMARKS);
    this.fov = {
      rigidos: resumir(rigidos),
      melhorOrdem,
      colunas: resumir(colunas),
      linhas: resumir(linhas),
      curvaResumo: (melhor?.curve ?? [])
        .filter((_, i) => i % 10 === 0)
        .map((c) => ({ fovDeg: c.fovDeg, errorRatio: round(c.errorRatio, 4) ?? 0 })),
      quadros: this.amostrasFov.length,
      passa: (melhor?.errorRatio ?? Number.POSITIVE_INFINITY) <= maxErrorRatio,
    };
    if (melhor !== null && melhorOrdem === (ROW_MAJOR ? 'linhas' : 'colunas')) {
      this.scene?.setFov(melhor.bestFovDeg);
    }
    this.amostrasFov = [];
    setMessage(this.fov.passa ? 'FOV medida: passou' : 'FOV medida: não passou');
  }

  private startDp(): void {
    this.coletorDp.reset();
    this.dp = null;
    this.coletandoDp = true;
    this.inicioDp = performance.now();
    setMessage(msg.calibrando);
  }

  private collectDp(landmarks: Float32Array, w: number, h: number, agora: number): void {
    this.ultimaRejeicaoDp = this.coletorDp.add({
      landmarks,
      width: w,
      height: h,
      yawDeg: this.euler.yaw,
      pitchDeg: this.euler.pitch,
      angularSpeedDegPerS: this.velocidadeAngular,
    });
    const tempo = agora - this.inicioDp;
    if (!this.coletorDp.done && tempo < config.calibration.timeoutMs) {
      return;
    }
    this.coletandoDp = false;
    const r = this.coletorDp.result();
    if (r === null) {
      setMessage('DP: nenhuma amostra válida');
      return;
    }
    this.dp = {
      ...r,
      tempoMs: Math.round(tempo),
      dpInformadaMm: DP_INFORMADA,
      erroMm: DP_INFORMADA === null ? null : r.medianMm - DP_INFORMADA,
    };
    el('selo').textContent = r.highConfidence && r.inRange ? msg.seloEstimado : msg.seloAproximado;
    setMessage(`DP estimada: ${r.medianMm.toFixed(1)} mm`);
  }

  private createPanel(): void {
    const trocar = DELEGATE === 'GPU' ? 'CPU' : 'GPU';
    let malhaVisivel = true;
    this.panel = new DebugPanel(el('tela-prova'), [
      { label: 'Medir FOV', onClick: () => this.startFov() },
      { label: 'Medir DP', onClick: () => this.startDp() },
      {
        label: `Usar ${trocar}`,
        onClick: () => {
          const novo = new URLSearchParams(location.search);
          novo.set('delegate', trocar.toLowerCase());
          location.search = novo.toString();
        },
      },
      {
        label: 'Malha',
        onClick: () => {
          malhaVisivel = !malhaVisivel;
          this.scene?.setDebug(malhaVisivel);
        },
      },
      { label: 'Relatório', onClick: () => void this.copyReport() },
      { label: 'Recolher', onClick: () => this.panel?.toggleCompact() },
    ]);
    this.timerPainel = window.setInterval(() => this.panel?.update(this.panelText()), 500);
  }

  private async checkWasmType(): Promise<void> {
    try {
      const r = await fetch(`${BASE}${config.assets.wasmDir}/vision_wasm_internal.wasm`, { method: 'HEAD' });
      this.wasmContentType = r.headers.get('content-type') ?? 'sem cabeçalho';
    } catch {
      this.wasmContentType = 'falha ao verificar';
    }
  }

  private stats() {
    const frames = this.janelaFrame.values();
    const inferencias = this.janelaInferencia.values();
    const frameP50 = percentile(frames, 50);
    return {
      fpsP50: round(1000 / frameP50),
      frameMsP50: round(frameP50),
      frameMsP95: round(percentile(frames, 95)),
      inferenciaMsP50: round(percentile(inferencias, 50)),
      inferenciaMsP95: round(percentile(inferencias, 95)),
      quadrosProcessadosPct:
        this.quadrosCamera > 0 ? round((this.quadrosProcessados / this.quadrosCamera) * 100) : null,
    };
  }

  private panelText(): string {
    const s = this.stats();
    const fovAtual = this.scene?.fov ?? FOV_INICIAL;
    const linhas = [
      `Delegate ${this.tracker.delegate}${this.tracker.fellBackToCpu ? ' (caiu p/ CPU)' : ''} | matriz ${ROW_MAJOR ? 'linhas' : 'colunas'}`,
      `Vídeo ${this.video.videoWidth}x${this.video.videoHeight} | tela ${innerWidth}x${innerHeight} @${devicePixelRatio}`,
      `FPS p50 ${s.fpsP50} | frame p50 ${s.frameMsP50} ms p95 ${s.frameMsP95} ms`,
      `Inferência p50 ${s.inferenciaMsP50} ms p95 ${s.inferenciaMsP95} ms`,
      `Quadros da câmera processados: ${s.quadrosProcessadosPct ?? '—'}%`,
      `Rosto: ${this.rostoPresente ? 'sim' : 'não'} | giro ${round(this.euler.yaw)}° incl ${round(this.euler.pitch)}° rol ${round(this.euler.roll)}°`,
      `FOV em uso: ${round(fovAtual)}°`,
    ];
    if (this.coletandoFov) {
      linhas.push(`FOV: coletando ${this.amostrasFov.length}/${config.fovFit.frames}`);
    } else if (this.fov !== null) {
      const m = this.fov.melhorOrdem === 'colunas' ? this.fov.colunas : this.fov.linhas;
      linhas.push(
        `FOV: ${m?.bestFovDeg}° erro ${round((m?.errorRatio ?? 0) * 100, 2)}% (${this.fov.melhorOrdem}) ${this.fov.passa ? 'PASSA' : 'NÃO PASSA'}`,
      );
      const r = this.fov.rigidos;
      linhas.push(`FOV rígidos: ${r?.bestFovDeg}° erro ${round((r?.errorRatio ?? 0) * 100, 2)}%`);
    }
    if (this.coletandoDp) {
      linhas.push(`DP: ${this.coletorDp.count}/${config.calibration.minSamples} | recusa: ${this.ultimaRejeicaoDp ?? '—'}`);
    } else if (this.dp !== null) {
      linhas.push(
        `DP: ${round(this.dp.medianMm)} mm | MAD ${round(this.dp.madRatio * 100, 2)}% | íris ${round(this.dp.meanIrisPx)} px${this.dp.erroMm === null ? '' : ` | erro ${round(this.dp.erroMm)} mm`}`,
      );
    }
    const rede = this.rede.report();
    linhas.push(`Rede: ${rede.origens.length} origem(ns) | bloqueios CSP: ${rede.bloqueiosCsp.length}`);
    linhas.push(
      `Tempos: câmera ${since('tryon:camera')} ms | IA ${since('tryon:ia')} ms | 1º rosto ${since('tryon:primeiro-rosto')} ms`,
    );
    return linhas.join('\n');
  }

  private report(): string {
    return JSON.stringify(
      {
        data: new Date().toISOString(),
        url: location.href,
        userAgent: navigator.userAgent,
        tela: { largura: innerWidth, altura: innerHeight, dpr: devicePixelRatio },
        video: { largura: this.video.videoWidth, altura: this.video.videoHeight, pedida: RES },
        versoes: { mediapipe: config.assets.mediapipeVersion, three: config.assets.threeVersion },
        delegate: this.tracker.delegate,
        caiuParaCpu: this.tracker.fellBackToCpu,
        erroGpu: this.tracker.gpuError,
        ordemMatriz: ROW_MAJOR ? 'linhas' : 'colunas',
        rvfc: 'requestVideoFrameCallback' in this.video,
        wasmContentType: this.wasmContentType,
        tempos: {
          cameraMs: since('tryon:camera'),
          iaMs: since('tryon:ia'),
          primeiroRostoMs: since('tryon:primeiro-rosto'),
        },
        desempenho: this.stats(),
        fovEmUso: this.scene?.fov ?? FOV_INICIAL,
        fov: this.fov,
        dp: this.dp,
        sessaoSegundos: Math.round((performance.now() - this.inicioSessao) / 1000),
        rede: this.rede.report(),
      },
      null,
      2,
    );
  }

  private async copyReport(): Promise<void> {
    const texto = this.report();
    this.panel?.showReport(texto);
    try {
      await navigator.clipboard.writeText(texto);
      setMessage('Relatório copiado');
    } catch {
      setMessage('Copie o relatório da caixa de texto');
    }
  }

  private async requestWakeLock(): Promise<void> {
    try {
      this.wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
    } catch {
      this.wakeLock = null;
    }
  }

  private onVisibility(): void {
    if (document.hidden) {
      this.rodando = false;
      this.cancelSchedule();
      this.timerOculto = window.setTimeout(() => {
        stopStream(this.stream);
        this.stream = null;
      }, 30_000);
      return;
    }
    window.clearTimeout(this.timerOculto);
    if (this.stream !== null) {
      this.rodando = true;
      void this.requestWakeLock();
      this.schedule();
      return;
    }
    el('pausa-texto').textContent = msg.cameraPausada;
    const botao = el<HTMLButtonElement>('btn-continuar');
    botao.textContent = msg.continuar;
    botao.onclick = () => void this.resumeCamera();
    el('pausa').hidden = false;
  }

  private async resumeCamera(): Promise<void> {
    try {
      this.stream = await openFrontCamera(RES.w, RES.h);
    } catch (erro) {
      this.close();
      this.handleStartError(erro);
      return;
    }
    this.video.srcObject = this.stream;
    await this.video.play();
    el('pausa').hidden = true;
    this.rodando = true;
    void this.requestWakeLock();
    this.schedule();
  }

  close(): void {
    this.rodando = false;
    this.cancelSchedule();
    window.clearTimeout(this.timerOculto);
    window.clearInterval(this.timerPainel);
    window.removeEventListener('resize', this.aoRedimensionar);
    this.video.removeEventListener('resize', this.aoRedimensionar);
    document.removeEventListener('visibilitychange', this.aoMudarVisibilidade);
    stopStream(this.stream);
    this.stream = null;
    this.video.srcObject = null;
    this.tracker.dispose();
    this.rede.stop();
    this.scene?.dispose();
    this.scene = null;
    this.panel?.remove();
    this.panel = null;
    void this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
    showScreen('aviso');
  }
}

let atual: Session | null = null;

export async function startSession(): Promise<void> {
  atual?.close();
  atual = new Session();
  await atual.start();
}
