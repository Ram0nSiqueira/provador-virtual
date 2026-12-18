import { BADGE, canonicalIpdMm, eyeFitK, makeCalibration } from '../calibration/scale';
import { CameraError, isEmbeddedBrowser, openFrontCamera, stopStream } from '../camera/camera';
import { LightMeter } from '../camera/light';
import { config, type Delegate } from '../config/config';
import { eulerYXZDeg, projectToPixels, transformPoint, type EulerDeg } from '../core/matrix';
import type { Vec3 } from '../core/types';
import { poseFromMatrix, poseToMatrix } from '../core/quat';
import { percentile, RollingWindow } from '../core/stats';
import type { ScaleCalibration, TrackingState } from '../core/types';
import { LandmarkLabels } from '../debug/labels';
import { NetworkWatch } from '../debug/network';
import { DebugPanel } from '../debug/panel';
import { SessionRecorder } from '../debug/recorder';
import { isProvisional, validateManifest, type ProductManifest } from '../products/manifest';
import { faceRefs, seatGlasses, type GlassesAnchors, type SeatingResult } from '../products/seating';
import { QualityManager, TIER_RESOLUTION, type QualityTier } from '../quality/qualityManager';
import { FaceScene } from '../render/scene';
import {
  canonicalCentroid,
  landmarkCentroidPx,
  measureAlignment,
  projectAnchorPoint,
  RelativeJitter,
  RIGID_EYE_POINTS,
  snapToPixel,
} from '../tracking/alignment';
import { decideFov, type FovDecision } from '../tracking/autoFov';
import { faceBoxNormalized, isPartialFace, relativeFaceSize } from '../tracking/faceMetrics';
import { MediaPipeFaceTracker } from '../tracking/faceTracker';
import { fitFov, parseObjTriangles, parseObjVertices, type FovSample } from '../tracking/fovFit';
import { IpdCollector, type IpdRejectReason, type IpdResult } from '../tracking/iris';
import { OneEuroFilter, PoseFilter } from '../tracking/oneEuro';
import { TrackingStateMachine } from '../tracking/stateMachine';
import { msg } from '../ui/messages';
import { announce, el, setMessage, showError, showScreen } from '../ui/screens';

type CalibPhase = 'fov' | 'iris' | 'pronta';
type Anchoring = 'matriz' | 'pontos';

const params = new URLSearchParams(location.search);
const DEBUG = params.get('debug') === '1';
const DELEGATE: Delegate = params.get('delegate')?.toUpperCase() === 'CPU' ? 'CPU' : 'GPU';
const FOV_FIXA = Number(params.get('fov')) || null;
const DP_INFORMADA = Number(params.get('dp')) || null;
const SKU = params.get('sku');
const SEM_PRODUTO = params.get('produto') === 'teste';
const ABERTURA_MAX = Number(params.get('abertura')) || null;
const CHAVE_TIER = 'provador:tier';

function initialTier(): QualityTier {
  if (params.has('res')) return Number(params.get('res')) === 640 ? 'baixo' : 'medio';
  try {
    const salvo = localStorage.getItem(CHAVE_TIER);
    if (salvo === 'baixo' || salvo === 'medio') return salvo;
  } catch {
    // armazenamento indisponível: segue o padrão
  }
  return (navigator.hardwareConcurrency ?? 8) <= config.quality.weakCores ? 'baixo' : 'medio';
}

function saveTier(tier: QualityTier): void {
  try {
    localStorage.setItem(CHAVE_TIER, tier);
  } catch {
    // armazenamento indisponível
  }
}

const TIER_INICIAL: QualityTier = initialTier();
const BASE = import.meta.env.BASE_URL;
const PONTE = 168;
const ANCORA_INICIAL: Anchoring = params.get('ancora') === 'pontos' ? 'pontos' : 'matriz';
const EXPOSICAO_ADAPTATIVA = params.get('exposicao') !== '0';
const FILTRO_ANTIGO = params.get('filtro') === 'antigo';

function median(v: number[]): number | null {
  return v.length === 0 ? null : percentile(v, 50);
}

function since(nome: string): number | null {
  const inicio = performance.getEntriesByName('tryon:toque')[0];
  const fim = performance.getEntriesByName(nome)[0];
  if (inicio === undefined || fim === undefined) return null;
  return Math.round(fim.startTime - inicio.startTime);
}

function mark(nome: string): void {
  if (performance.getEntriesByName(nome).length === 0) performance.mark(nome);
}

function round(v: number | null | undefined, casas = 1): number | null {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  const f = 10 ** casas;
  return Math.round(v * f) / f;
}

function rms(valores: number[]): number {
  if (valores.length < 2) return Number.NaN;
  const media = valores.reduce((s, v) => s + v, 0) / valores.length;
  return Math.sqrt(valores.reduce((s, v) => s + (v - media) ** 2, 0) / valores.length);
}

async function loadManifest(): Promise<ProductManifest | null> {
  if (SEM_PRODUTO) return null;
  let sku = SKU;
  if (sku === null) {
    const indice = (await (await fetch(`${BASE}products/index.json`)).json()) as { products: string[] };
    sku = indice.products[0] ?? null;
  }
  if (sku === null) return null;
  const manifesto = (await (await fetch(`${BASE}products/${sku}/manifest.json`)).json()) as unknown;
  const erros = validateManifest(manifesto);
  if (erros.length > 0) throw new Error(`manifesto inválido: ${erros.join('; ')}`);
  return manifesto as ProductManifest;
}

class Session {
  private readonly video = el<HTMLVideoElement>('video');
  private readonly canvas = el<HTMLCanvasElement>('canvas');
  private readonly contorno = el('contorno');
  private stream: MediaStream | null = null;
  private tracker: MediaPipeFaceTracker;
  private scene: FaceScene | null = null;
  private canonical: Float32Array = new Float32Array(0);
  private ipdCanonica = 63;
  private refsRosto: ReturnType<typeof faceRefs> | null = null;
  private manifesto: ProductManifest | null = null;
  private anchors: GlassesAnchors | null = null;
  private assento: SeatingResult | null = null;
  private panel: DebugPanel | null = null;
  private rotulos: LandmarkLabels | null = null;
  private readonly gravador = new SessionRecorder();
  private wakeLock: WakeLockSentinel | null = null;
  private readonly rede = new NetworkWatch();
  private readonly luz = new LightMeter(config.ui.lightSampleMs);

  private rodando = false;
  private trocandoDelegate = false;
  private trocandoResolucao = false;
  private handleRvfc = 0;
  private handleRaf = 0;
  private ultimoTempoVideo = -1;
  private ultimoAgora = 0;
  private ultimoApresentado = -1;
  private timerOculto: number | undefined;
  private timerPainel: number | undefined;
  private inicioSessao = 0;

  private readonly janelaFrame = new RollingWindow(config.debug.statsWindowMs);
  private readonly janelaInferencia = new RollingWindow(config.debug.statsWindowMs);
  private readonly janelaTrabalho = new RollingWindow(config.debug.statsWindowMs);
  private readonly janelaPonteX = new RollingWindow(1000);
  private readonly janelaPonteY = new RollingWindow(1000);
  private readonly janelaRotacao = new RollingWindow(1000);
  private readonly tremorRelativo: Record<Anchoring, RelativeJitter> = { matriz: new RelativeJitter(1000), pontos: new RelativeJitter(1000) };
  private ancoragem: Anchoring = ANCORA_INICIAL;
  private readonly filtroPontoX = new OneEuroFilter(config.anchoring.pointFilter);
  private readonly filtroPontoY = new OneEuroFilter(config.anchoring.pointFilter);
  private centroideCanonico: Vec3 = { x: 0, y: 0, z: 0 };
  private pontosProduto: { bridge: Vec3; lensA: Vec3; lensB: Vec3 } | null = null;
  private readonly alinhamentoLateral: number[] = [];
  private readonly alinhamentoAssimetria: number[] = [];
  private exposicao = 1;
  private foraDoCentro = false;
  private mensagemCandidata = '';
  private mensagemDesde = 0;
  private estadoAnunciado: TrackingState = 'idle';
  private timerComparacao: number | undefined;
  private comparacaoAncora: unknown = null;
  private ultimaExposicaoT = 0;

  private readonly maquina = new TrackingStateMachine(config.stateMachine);
  private readonly filtro = new PoseFilter(FILTRO_ANTIGO ? { ...config.filters, ...config.filtersPhase3 } : { ...config.filters });
  private readonly qualidade = new QualityManager(config.quality, TIER_INICIAL);
  private readonly matrizFiltrada = new Float32Array(16);
  private temMatriz = false;
  private estado: TrackingState = 'idle';
  private parcial = false;
  private euler: EulerDeg = { yaw: 0, pitch: 0, roll: 0 };
  private velocidadeAngular = 0;
  private ultimoEulerT = 0;
  private tamanhoRosto = 0;
  private quadrosOutlier = 0;
  private ultimaTrocaResolucao: string | null = null;
  private avisoAte = 0;

  private fase: CalibPhase = 'fov';
  private fovAtual = FOV_FIXA ?? config.autoFov.defaultDeg;
  private amostrasFov: FovSample[] = [];
  private decisaoFov: FovDecision | null = null;
  private readonly coletorDp = new IpdCollector({ ...config.calibration });
  private ks: number[] = [];
  private inicioIris = 0;
  private ultimaRejeicaoDp: IpdRejectReason | null = null;
  private resultadoIris: IpdResult | null = null;
  private calibracao: ScaleCalibration = { level: 'aproximado', ipdMm: config.calibration.defaultIpdMm, scaleS: 1, confidence: 0 };

  private readonly aoRedimensionar = () => this.resize();
  private readonly aoMudarVisibilidade = () => this.onVisibility();
  private readonly aoTocarTela = () => {
    if (this.panel === null) return;
    this.panel.setHidden(!this.panel.hidden);
  };

  constructor() {
    this.tracker = new MediaPipeFaceTracker({
      wasmUrl: BASE + config.assets.wasmDir,
      modelUrl: BASE + config.assets.faceModel,
      delegate: DELEGATE,
      rowMajorMatrix: false,
      minFaceDetectionConfidence: config.tracking.minFaceDetectionConfidence,
      minFacePresenceConfidence: config.tracking.minFacePresenceConfidence,
      minTrackingConfidence: config.tracking.minTrackingConfidence,
      numFaces: config.tracking.numFaces,
    });
    if (FOV_FIXA !== null) {
      this.fase = 'iris';
    }
  }

  async start(): Promise<void> {
    this.rede.start();
    this.inicioSessao = performance.now();
    this.canvas.classList.remove('visivel');
    showScreen('prova');
    el('selo').textContent = BADGE.aproximado;
    el('btn-fechar').onclick = () => this.close();
    el('btn-cancelar-calibracao').onclick = () => this.cancelIris();
    el('btn-cancelar-calibracao').hidden = true;
    el('pausa').hidden = true;
    this.contorno.classList.remove('oculto');
    this.maquina.start();
    this.estado = 'starting';

    let passos = 0;
    const total = 5;
    const passo = () => {
      passos++;
      setMessage(msg.preparando(Math.round((passos / total) * 100)));
    };
    setMessage(msg.preparando(0));

    const res = TIER_RESOLUTION[TIER_INICIAL];
    const camera = openFrontCamera(res.width, res.height).then((s) => {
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
        if (!r.ok) throw new Error(`malha HTTP ${r.status}`);
        return r.text();
      })
      .then((t) => {
        passo();
        return t;
      });
    const produto = loadManifest().then((m) => {
      passo();
      return m;
    });

    let textoMalha: string;
    try {
      [this.stream, , textoMalha, this.manifesto] = await Promise.all([camera, ia, malha, produto]);
    } catch (erro) {
      camera.then(stopStream, () => undefined);
      this.tracker.dispose();
      this.handleStartError(erro);
      return;
    }

    this.canonical = parseObjVertices(textoMalha);
    this.ipdCanonica = canonicalIpdMm(this.canonical);
    this.refsRosto = faceRefs(this.canonical);
    this.centroideCanonico = canonicalCentroid(this.canonical, RIGID_EYE_POINTS);
    this.calibracao = makeCalibration('aproximado', config.calibration.defaultIpdMm, this.ipdCanonica, [], 0);
    this.video.srcObject = this.stream;
    await this.video.play();
    await this.waitForVideoSize();

    this.scene = new FaceScene({
      canvas: this.canvas,
      video: this.video,
      canonicalVertices: this.canonical,
      canonicalTriangles: parseObjTriangles(textoMalha),
      verticalFovDeg: this.fovAtual,
      nearCm: config.render.nearCm,
      farCm: config.render.farCm,
      maxPixelRatio: config.render.pixelRatioByTier[TIER_INICIAL],
      debug: DEBUG && params.get('malha') === '1',
      headOccluder: config.headOccluder,
      earOccluder: params.get('orelhas') === '0' ? null : config.earOccluder,
    });
    if (this.manifesto !== null) {
      try {
        this.anchors = await this.scene.loadProduct(`${BASE}products/${this.manifesto.sku}/${this.manifesto.assets.model}`);
        mark('tryon:glb');
        this.reseat();
      } catch (erro) {
        console.error(erro);
        this.anchors = null;
      }
    }
    passo();

    this.resize();
    window.addEventListener('resize', this.aoRedimensionar);
    this.video.addEventListener('resize', this.aoRedimensionar);
    document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
    void this.requestWakeLock();
    if (DEBUG) this.createPanel();
    this.maquina.ready();
    this.estado = 'searching';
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
      if (erro.kind === 'sem-camera') {
        showError(msg.erro['sem-camera'], '', msg.voltar, () => showScreen('aviso'));
        return;
      }
      showError(msg.erro[erro.kind], '', msg.tentarDeNovo, recomecar);
      return;
    }
    showError(msg.erro.carregar, '', msg.tentarDeNovo, recomecar);
  }

  private resetFilters(): void {
    this.filtro.reset();
    this.filtroPontoX.reset();
    this.filtroPontoY.reset();
  }

  private waitForVideoSize(): Promise<void> {
    if (this.video.videoWidth > 0) return Promise.resolve();
    return new Promise((resolve) => {
      this.video.addEventListener('loadedmetadata', () => resolve(), { once: true });
    });
  }

  private resize(): void {
    if (this.scene === null || this.video.videoWidth === 0) return;
    const rect = this.canvas.getBoundingClientRect();
    this.scene.resize(rect.width, rect.height, this.video.videoWidth, this.video.videoHeight);
    this.resetFilters();
  }

  private schedule(): void {
    if (!this.rodando) return;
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
    if ('cancelVideoFrameCallback' in this.video) this.video.cancelVideoFrameCallback(this.handleRvfc);
    cancelAnimationFrame(this.handleRaf);
  }

  private processFrame(agora: number, apresentados: number): void {
    if (this.scene === null || this.trocandoDelegate) return;
    const inicioTrabalho = performance.now();
    if (this.ultimoAgora > 0) this.janelaFrame.push(agora, agora - this.ultimoAgora);
    this.ultimoAgora = agora;
    let quadrosCamera = 1;
    if (apresentados >= 0) {
      if (this.ultimoApresentado >= 0) quadrosCamera = Math.max(1, apresentados - this.ultimoApresentado);
      this.ultimoApresentado = apresentados;
    }

    const rosto = this.tracker.process(this.video, agora);
    this.janelaInferencia.push(agora, this.tracker.lastInferenceMs);
    if (this.tracker.needsCpuFallback) {
      void this.fallbackToCpu();
      return;
    }

    this.parcial = rosto !== null && isPartialFace(rosto.landmarks, config.ui.partialMargin);
    const valido = rosto !== null && !this.parcial;
    const saida = this.maquina.update(valido, agora);
    this.estado = saida.state;
    if (this.estado === 'tracking') mark('tryon:primeiro-rosto');
    if (saida.resetFilter) this.resetFilters();

    if (rosto !== null && valido && saida.usePose) {
      const pose = this.filtro.filter(poseFromMatrix(rosto.faceMatrix), agora / 1000);
      if (this.filtro.lastEvent === 'outlier') this.quadrosOutlier++;
      poseToMatrix(pose, this.matrizFiltrada);
      const w = rosto.imageWidth;
      const h = rosto.imageHeight;
      const observado = landmarkCentroidPx(rosto.landmarks, RIGID_EYE_POINTS, w, h);
      if (this.ancoragem === 'pontos') {
        const alvo = { x: this.filtroPontoX.filter(observado.x, agora / 1000), y: this.filtroPontoY.filter(observado.y, agora / 1000) };
        snapToPixel(this.matrizFiltrada, this.centroideCanonico, alvo, this.fovAtual, w, h);
      }
      this.temMatriz = true;
      this.updateAngles(agora);
      this.updateJitter(agora);
      this.updateRelativeJitter(agora, observado, w, h);
      this.updateAlignment(rosto.landmarks, w, h);
      this.tamanhoRosto = relativeFaceSize(rosto.landmarks, rosto.imageWidth, rosto.imageHeight);
      const caixa = faceBoxNormalized(rosto.landmarks);
      this.foraDoCentro =
        Math.abs((caixa.minX + caixa.maxX) / 2 - 0.5) > config.ui.centerMaxOffset ||
        Math.abs((caixa.minY + caixa.maxY) / 2 - 0.45) > config.ui.centerMaxOffset;
      this.luz.sample(this.video, caixa, agora);
      this.updateExposure(agora);
      if (this.estado === 'tracking') this.calibrate(rosto.landmarks, rosto.faceMatrix, rosto.imageWidth, rosto.imageHeight, agora);
      this.gravador.addFrame(agora, rosto.landmarks, rosto.faceMatrix);
    }

    if (this.temMatriz) this.scene.setFace(this.matrizFiltrada);
    this.scene.setVisible(this.temMatriz && saida.opacity > 0);
    this.scene.setOpacity(saida.opacity);
    this.scene.setLandmarks(rosto?.landmarks ?? null);
    this.rotulos?.draw(rosto?.landmarks ?? null, this.video.videoWidth, this.video.videoHeight);
    this.contorno.classList.toggle('oculto', this.estado === 'tracking');
    this.updateMessage();
    this.updateAnnouncements();
    this.scene.render();
    if (!this.canvas.classList.contains('visivel')) this.canvas.classList.add('visivel');
    this.updateCancelButton();

    const trabalho = performance.now() - inicioTrabalho;
    this.janelaTrabalho.push(agora, trabalho);
    const decisao = this.trocandoResolucao ? null : this.qualidade.push(agora, trabalho, quadrosCamera);
    if (decisao !== null) void this.applyTier(decisao);
  }

  private notice(texto: string, ms = 2500): void {
    this.avisoAte = performance.now() + ms;
    setMessage(texto);
  }

  private guidance(): string {
    if (this.tracker.faceCount > 1) return msg.umRosto;
    if (this.parcial) return msg.centralize;
    if (this.estado === 'searching' || this.estado === 'acquiring' || this.estado === 'lost') return msg.semRosto;
    if (this.estado !== 'tracking') return '';
    if (this.tamanhoRosto > 0 && this.tamanhoRosto < config.ui.minFaceSize) return msg.aproxime;
    if (this.tamanhoRosto > config.ui.maxFaceSize) return msg.afaste;
    if (this.foraDoCentro) return msg.centralize;
    if (this.luz.value !== null && this.luz.value < config.ui.minFaceLuminance) return msg.escuro;
    if (this.fase === 'iris') return msg.calibrando;
    return '';
  }

  private updateMessage(): void {
    const agora = performance.now();
    if (agora < this.avisoAte) return;
    const alvo = this.guidance();
    if (alvo !== this.mensagemCandidata) {
      this.mensagemCandidata = alvo;
      this.mensagemDesde = agora;
    }
    if (agora - this.mensagemDesde >= config.ui.guidanceDelayMs) setMessage(alvo);
  }

  private updateAnnouncements(): void {
    const anterior = this.estadoAnunciado;
    if (this.estado === anterior) return;
    if (this.estado === 'tracking') announce(msg.anuncio.rosto);
    else if (this.estado === 'searching' && (anterior === 'tracking' || anterior === 'lost')) announce(msg.anuncio.perdido);
    this.estadoAnunciado = this.estado;
  }

  private updateCancelButton(): void {
    const mostrar = this.fase === 'iris' && this.estado === 'tracking' && DP_INFORMADA === null;
    const botao = el('btn-cancelar-calibracao');
    if (botao.hidden === mostrar) botao.hidden = !mostrar;
  }

  private cancelIris(): void {
    if (this.fase !== 'iris') return;
    this.fase = 'pronta';
    this.resultadoIris = this.coletorDp.result();
    this.calibracao = makeCalibration('aproximado', config.calibration.defaultIpdMm, this.ipdCanonica, this.ks, 0);
    el('selo').textContent = BADGE[this.calibracao.level];
    this.reseat();
    this.updateCancelButton();
    this.notice(msg.calibracaoCancelada);
  }

  private updateAngles(agora: number): void {
    const novo = eulerYXZDeg(this.matrizFiltrada);
    const dt = (agora - this.ultimoEulerT) / 1000;
    if (this.ultimoEulerT > 0 && dt > 0) {
      this.velocidadeAngular = Math.hypot(novo.yaw - this.euler.yaw, novo.pitch - this.euler.pitch, novo.roll - this.euler.roll) / dt;
    }
    this.euler = novo;
    this.ultimoEulerT = agora;
  }

  private updateJitter(agora: number): void {
    const w = this.video.videoWidth;
    const h = this.video.videoHeight;
    const p = transformPoint(this.matrizFiltrada, this.canonical[PONTE * 3] ?? 0, this.canonical[PONTE * 3 + 1] ?? 0, this.canonical[PONTE * 3 + 2] ?? 0);
    const px = projectToPixels(p, this.fovAtual, w, h);
    const para720 = 720 / Math.min(w, h);
    if (this.velocidadeAngular < 5) {
      this.janelaPonteX.push(agora, px.x * para720);
      this.janelaPonteY.push(agora, px.y * para720);
      this.janelaRotacao.push(agora, this.euler.yaw + this.euler.pitch + this.euler.roll);
    } else {
      this.janelaPonteX.clear();
      this.janelaPonteY.clear();
      this.janelaRotacao.clear();
    }
  }

  private updateRelativeJitter(agora: number, observado: { x: number; y: number }, w: number, h: number): void {
    const tremor = this.tremorRelativo[this.ancoragem];
    if (this.velocidadeAngular >= config.anchoring.stillMaxDegPerS) {
      tremor.clear();
      return;
    }
    const p = projectAnchorPoint(this.matrizFiltrada, this.centroideCanonico, this.fovAtual, w, h);
    const para720 = 720 / Math.min(w, h);
    tremor.push(agora, (p.x - observado.x) * para720, (p.y - observado.y) * para720);
  }

  private updateAlignment(landmarks: Float32Array, w: number, h: number): void {
    const pp = this.pontosProduto;
    if (pp === null || this.estado !== 'tracking') return;
    if (Math.abs(this.euler.yaw) > config.alignment.frontalMaxYawDeg || Math.abs(this.euler.pitch) > config.alignment.frontalMaxPitchDeg) return;
    const lm = (i: number) => ({ x: (landmarks[i * 3] ?? 0) * w, y: (landmarks[i * 3 + 1] ?? 0) * h });
    const proj = (p: Vec3) => projectAnchorPoint(this.matrizFiltrada, p, this.fovAtual, w, h);
    const r = measureAlignment({
      bridgePx: proj(pp.bridge),
      noseTopPx: lm(168),
      noseLowPx: lm(6),
      lensAPx: proj(pp.lensA),
      lensBPx: proj(pp.lensB),
      pupilAPx: lm(468),
      pupilBPx: lm(473),
      ipdMm: this.calibracao.ipdMm,
    });
    if (r === null) return;
    if (this.alinhamentoLateral.length >= config.alignment.maxSamples) {
      this.alinhamentoLateral.shift();
      this.alinhamentoAssimetria.shift();
    }
    this.alinhamentoLateral.push(r.lateralMm);
    this.alinhamentoAssimetria.push(r.lensAsymmetryMm);
  }

  private updateExposure(agora: number): void {
    if (!EXPOSICAO_ADAPTATIVA || this.luz.value === null || this.scene === null) return;
    const { min, max, refFaceLuminance, timeConstantS } = config.exposure;
    const alvo = Math.min(max, Math.max(min, this.luz.value / refFaceLuminance));
    const dt = this.ultimaExposicaoT > 0 ? (agora - this.ultimaExposicaoT) / 1000 : 1;
    this.ultimaExposicaoT = agora;
    this.exposicao += (alvo - this.exposicao) * (1 - Math.exp(-dt / timeConstantS));
    this.scene.setExposure(this.exposicao);
  }

  private frameWarning(): string {
    if (this.assento?.narrowFrameWarning !== true) return '';
    const pendente = this.calibracao.level === 'aproximado' ? ' (escala aproximada, aguardando medição)' : '';
    return ` ⚠ armação possivelmente estreita para este rosto${pendente}`;
  }

  private compareAnchors(): void {
    if (this.timerComparacao !== undefined) return;
    const segmento = config.anchoring.compareSegmentS;
    const resultado: Partial<Record<Anchoring, { medianaPx720: number | null; segundosMedidos: number }>> = {};
    const fases: Anchoring[] = ['matriz', 'pontos'];
    let fase = 0;
    let restante = segmento;
    const iniciar = (m: Anchoring) => {
      this.ancoragem = m;
      this.resetFilters();
      this.tremorRelativo[m].resetHistory();
    };
    iniciar('matriz');
    this.comparacaoAncora = null;
    this.timerComparacao = window.setInterval(() => {
      const atual = fases[fase] ?? 'matriz';
      restante--;
      this.notice(`Comparando âncoras: ${atual} (${restante} s). Fique de frente, sem tocar na tela.`, 1500);
      if (restante > 0) return;
      resultado[atual] = { medianaPx720: round(this.tremorRelativo[atual].historyMedian(), 2), segundosMedidos: this.tremorRelativo[atual].historyCount };
      fase++;
      const proxima = fases[fase];
      if (proxima !== undefined) {
        iniciar(proxima);
        restante = segmento;
        return;
      }
      window.clearInterval(this.timerComparacao);
      this.timerComparacao = undefined;
      const m = resultado.matriz?.medianaPx720 ?? null;
      const p = resultado.pontos?.medianaPx720 ?? null;
      const melhor = m === null || p === null ? null : m <= p ? 'matriz' : 'pontos';
      this.comparacaoAncora = { data: new Date().toISOString(), matriz: resultado.matriz ?? null, pontos: resultado.pontos ?? null, menorTremor: melhor };
      iniciar(ANCORA_INICIAL);
      this.notice(`Tremor óculos×rosto: matriz ${m ?? '—'} px, pontos ${p ?? '—'} px. Toque em Relatório.`, 8000);
    }, 1000);
  }

  private toggleAnchoring(): void {
    this.ancoragem = this.ancoragem === 'matriz' ? 'pontos' : 'matriz';
    this.resetFilters();
    this.tremorRelativo[this.ancoragem].resetHistory();
    this.alinhamentoLateral.length = 0;
    this.alinhamentoAssimetria.length = 0;
    this.notice(`Âncora: ${this.ancoragem}`);
  }

  private calibrate(landmarks: Float32Array, matrizBruta: Float32Array, w: number, h: number, agora: number): void {
    if (this.fase === 'fov') {
      this.amostrasFov.push({ landmarks: landmarks.slice(), matrixColumnMajor: matrizBruta.slice(), width: w, height: h });
      if (this.amostrasFov.length >= config.autoFov.frames) {
        const { minDeg, maxDeg, stepDeg } = config.fovFit;
        this.decisaoFov = decideFov(fitFov(this.amostrasFov, this.canonical, minDeg, maxDeg, stepDeg), config.autoFov);
        this.amostrasFov = [];
        this.fovAtual = this.decisaoFov.fovDeg;
        this.scene?.setFov(this.fovAtual);
        this.startIris(agora);
      }
      return;
    }
    if (this.fase !== 'iris') return;
    this.ultimaRejeicaoDp = this.coletorDp.add({
      landmarks,
      width: w,
      height: h,
      yawDeg: this.euler.yaw,
      pitchDeg: this.euler.pitch,
      angularSpeedDegPerS: this.velocidadeAngular,
    });
    if (this.ultimaRejeicaoDp === null) {
      this.ks.push(eyeFitK(this.canonical, matrizBruta, landmarks, this.fovAtual, w, h));
    }
    if (!this.coletorDp.done && agora - this.inicioIris < config.calibration.timeoutMs) return;
    this.finishIris();
  }

  private startIris(agora: number): void {
    this.fase = 'iris';
    this.coletorDp.reset();
    this.ks = [];
    this.inicioIris = agora;
    this.resultadoIris = null;
  }

  private finishIris(): void {
    this.fase = 'pronta';
    this.resultadoIris = this.coletorDp.result();
    const r = this.resultadoIris;
    if (DP_INFORMADA !== null) {
      this.calibracao = makeCalibration('calibrado', DP_INFORMADA, this.ipdCanonica, this.ks, 1);
    } else if (r !== null && r.highConfidence && r.inRange && r.samples >= config.calibration.minSamples) {
      this.calibracao = makeCalibration('estimado', r.medianMm, this.ipdCanonica, this.ks, 1 - r.madRatio);
    } else {
      this.calibracao = makeCalibration('aproximado', config.calibration.defaultIpdMm, this.ipdCanonica, this.ks, 0);
    }
    el('selo').textContent = BADGE[this.calibracao.level];
    if (this.calibracao.level === 'estimado') announce(msg.anuncio.estimado);
    this.reseat();
    this.updateCancelButton();
  }

  private reseat(): void {
    if (this.scene === null || this.anchors === null || this.refsRosto === null) return;
    this.assento = seatGlasses(this.anchors, this.refsRosto, this.calibracao.scaleS, {
      ...config.seating,
      maxSplayDeg: ABERTURA_MAX ?? this.manifesto?.fit?.templeSpreadMaxDeg ?? config.seating.maxSplayDeg,
      warnSplayDeg: this.manifesto?.fit?.templeSpreadWarnDeg ?? config.seating.warnSplayDeg,
    });
    this.scene.applySeating(this.assento, this.anchors);
    const pontos = this.scene.productPointsInAnchor();
    const zOlhos = canonicalCentroid(this.canonical, [33, 133, 362, 263]).z;
    this.pontosProduto =
      pontos === null
        ? null
        : {
            bridge: pontos.bridge,
            lensA: { x: pontos.lensA.x, y: pontos.lensA.y, z: zOlhos },
            lensB: { x: pontos.lensB.x, y: pontos.lensB.y, z: zOlhos },
          };
    this.alinhamentoLateral.length = 0;
    this.alinhamentoAssimetria.length = 0;
  }

  private async applyTier(tier: QualityTier): Promise<void> {
    const track = this.stream?.getVideoTracks()[0];
    if (track === undefined) return;
    this.trocandoResolucao = true;
    const alvo = TIER_RESOLUTION[tier];
    try {
      await track.applyConstraints({ width: { ideal: alvo.width }, height: { ideal: alvo.height } });
      this.ultimaTrocaResolucao = `${tier} (${alvo.width}×${alvo.height}) às ${new Date().toLocaleTimeString()}`;
      saveTier(tier);
      this.scene?.setPixelRatio(config.render.pixelRatioByTier[tier]);
    } catch (erro) {
      this.ultimaTrocaResolucao = `falhou: ${erro instanceof Error ? erro.message : String(erro)}`;
    } finally {
      this.resetFilters();
      this.trocandoResolucao = false;
    }
  }

  private async fallbackToCpu(): Promise<void> {
    if (this.trocandoDelegate) return;
    this.trocandoDelegate = true;
    try {
      await this.tracker.switchToCpu();
    } finally {
      this.trocandoDelegate = false;
    }
  }

  private createPanel(): void {
    const trocar = DELEGATE === 'GPU' ? 'CPU' : 'GPU';
    let malhaVisivel = params.get('malha') === '1';
    const tela = el('tela-prova');
    this.rotulos = new LandmarkLabels(tela);
    this.panel = new DebugPanel(tela, [
      {
        label: 'Medir FOV',
        onClick: () => {
          this.fase = 'fov';
          this.amostrasFov = [];
        },
      },
      { label: 'Medir DP', onClick: () => this.startIris(performance.now()) },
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
      { label: 'Números', onClick: () => this.rotulos?.toggle() },
      { label: 'Trocar âncora', onClick: () => this.toggleAnchoring() },
      { label: 'Comparar âncoras (30 s)', onClick: () => this.compareAnchors() },
      {
        label: 'Gravar 10 s',
        onClick: () => {
          if (this.stream === null || !SessionRecorder.consent()) return;
          this.gravador.start(this.stream, 10_000, (ok) => this.notice(ok ? 'Gravação salva no aparelho' : 'Gravação indisponível'));
        },
      },
      { label: 'Relatório', onClick: () => void this.copyReport() },
      {
        label: 'Tela limpa',
        onClick: () => {
          this.panel?.toggle();
          this.panel?.setHidden(true);
          this.notice('Toque na tela para voltar o painel');
        },
      },
    ]);
    this.canvas.addEventListener('click', this.aoTocarTela);
    this.timerPainel = window.setInterval(() => this.panel?.update(this.panelSummary(), this.panelText()), 500);
  }

  private panelSummary(): string {
    const s = this.stats();
    const a = this.assento;
    const abertura = a === null ? '' : ` | hastes ${round(a.splayLeftDeg)}°${this.frameWarning()}`;
    return `${s.fpsP50 ?? '—'} fps | ${this.estado} | ${this.calibracao.level} s ${round(this.calibracao.scaleS, 2)}${abertura}`;
  }

  private stats() {
    const frames = this.janelaFrame.values();
    const frameP50 = percentile(frames, 50);
    return {
      fpsP50: round(1000 / frameP50),
      frameMsP50: round(frameP50),
      frameMsP95: round(percentile(frames, 95)),
      inferenciaMsP50: round(percentile(this.janelaInferencia.values(), 50)),
      inferenciaMsP95: round(percentile(this.janelaInferencia.values(), 95)),
      trabalhoMsP90: round(percentile(this.janelaTrabalho.values(), 90)),
      jitterPx720: round(Math.hypot(rms(this.janelaPonteX.values()), rms(this.janelaPonteY.values())), 2),
      jitterRotDeg: round(rms(this.janelaRotacao.values()), 2),
    };
  }

  private phase4Stats() {
    const tremor = (m: Anchoring) => ({
      agoraPx720: round(this.tremorRelativo[m].rms(), 2),
      medianaPx720: round(this.tremorRelativo[m].historyMedian(), 2),
      segundosMedidos: this.tremorRelativo[m].historyCount,
    });
    const lateral = this.alinhamentoLateral;
    const assim = this.alinhamentoAssimetria;
    return {
      ancora: this.ancoragem,
      filtro: FILTRO_ANTIGO ? 'fase 3' : 'fase 4',
      comparacaoAncora: this.comparacaoAncora,
      tremorRelativo: { matriz: tremor('matriz'), pontos: tremor('pontos') },
      alinhamento: {
        escala: this.calibracao.level,
        amostrasFrontais: lateral.length,
        ponteLateralMmP50: round(median(lateral), 2),
        ponteLateralMmP90: round(lateral.length === 0 ? null : percentile(lateral, 90), 2),
        assimetriaLentesMmP50: round(median(assim), 2),
        assimetriaLentesMmP90: round(assim.length === 0 ? null : percentile(assim, 90), 2),
      },
      exposicao: EXPOSICAO_ADAPTATIVA ? round(this.exposicao, 2) : 'desligada',
      pixelRatio: config.render.pixelRatioByTier[this.qualidade.tier],
    };
  }

  private panelText(): string {
    const s = this.stats();
    const f4 = this.phase4Stats();
    const c = this.calibracao;
    const a = this.assento;
    const q = this.qualidade.lastWindow;
    const linhas = [
      `${this.tracker.delegate}${this.tracker.fellBackToCpu ? ' (caiu p/ CPU)' : ''} | vídeo ${this.video.videoWidth}x${this.video.videoHeight} | tier ${this.qualidade.tier}`,
      `FPS ${s.fpsP50} | frame p95 ${s.frameMsP95} | IA ${s.inferenciaMsP50}/${s.inferenciaMsP95} | trabalho p90 ${s.trabalhoMsP90} ms`,
      `Estado ${this.estado}${this.parcial ? ' (parcial)' : ''} | giro ${round(this.euler.yaw)}° incl ${round(this.euler.pitch)}° rol ${round(this.euler.roll)}°`,
      `Tremor (celular apoiado): ${s.jitterPx720 ?? '—'} px720 | ${s.jitterRotDeg ?? '—'}° | outliers ${this.quadrosOutlier}`,
      `Âncora ${f4.ancora} | tremor óculos×rosto: matriz ${f4.tremorRelativo.matriz.medianaPx720 ?? '—'} (${f4.tremorRelativo.matriz.segundosMedidos} s), pontos ${f4.tremorRelativo.pontos.medianaPx720 ?? '—'} (${f4.tremorRelativo.pontos.segundosMedidos} s) px720`,
      `Comparação: ${this.comparacaoAncora === null ? (this.timerComparacao === undefined ? 'não feita' : 'em andamento') : JSON.stringify(this.comparacaoAncora)}`,
      `Alinhamento frontal (escala ${f4.alinhamento.escala}): ponte ${f4.alinhamento.ponteLateralMmP50 ?? '—'} mm | lentes ${f4.alinhamento.assimetriaLentesMmP50 ?? '—'} mm | ${f4.alinhamento.amostrasFrontais} amostras | exposição ${f4.exposicao}`,
      `FOV ${round(this.fovAtual)}° ${this.decisaoFov === null ? (this.fase === 'fov' ? `(medindo ${this.amostrasFov.length}/${config.autoFov.frames})` : '(fixa)') : `(${this.decisaoFov.source}: ${this.decisaoFov.reason})`}`,
      `Escala: ${c.level} | DP ${round(c.ipdMm)} mm | s ${round(c.scaleS, 3)} | k ${round(this.ks.length > 0 ? percentile(this.ks, 50) : null, 3)} | DP de referência: ${DP_INFORMADA === null ? 'desconhecida' : `${DP_INFORMADA} mm (informada)`}`,
      this.fase === 'iris'
        ? `Íris: ${this.coletorDp.count}/${config.calibration.minSamples} | recusa ${this.ultimaRejeicaoDp ?? '—'}`
        : `Íris: ${this.resultadoIris === null ? '—' : `${round(this.resultadoIris.medianMm)} mm, MAD ${round(this.resultadoIris.madRatio * 100, 2)}%, ${this.resultadoIris.samples} amostras`}`,
      a === null
        ? `Produto: ${this.manifesto === null ? 'armação de teste' : 'erro ao carregar'}`
        : `Produto ${this.manifesto?.sku}${this.manifesto !== null && isProvisional(this.manifesto) ? ' (PROVISÓRIO)' : ''} | incl ${round(a.pitchDeg)}° | abertura ${round(a.splayLeftDeg)}°${a.splayLimited ? ` (precisa ${round(a.splayNeededDeg)}°, acima do limite!)` : ''}${this.frameWarning()} | vértice ${round(a.vertexDistanceMm)} mm`,
      `Luz ${round(this.luz.value, 0) ?? '—'} | rosto ${round(this.tamanhoRosto * 100)}% da largura | janela p90 ${round(q?.p90Ms)} ms, ${round((q?.processedRatio ?? 0) * 100)}%`,
      `Res: ${this.ultimaTrocaResolucao ?? 'sem trocas'} | Rede: ${this.rede.report().origens.length} origem, CSP ${this.rede.report().bloqueiosCsp.length}`,
      `Tempos: câmera ${since('tryon:camera')} | IA ${since('tryon:ia')} | GLB ${since('tryon:glb')} | 1º rosto ${since('tryon:primeiro-rosto')} ms`,
    ];
    return linhas.join('\n');
  }

  private report(): string {
    return JSON.stringify(
      {
        data: new Date().toISOString(),
        url: location.href,
        userAgent: navigator.userAgent,
        tela: { largura: innerWidth, altura: innerHeight, dpr: devicePixelRatio },
        video: { largura: this.video.videoWidth, altura: this.video.videoHeight, tier: this.qualidade.tier, trocas: this.ultimaTrocaResolucao },
        trackSettings: this.stream?.getVideoTracks()[0]?.getSettings() ?? null,
        versoes: { mediapipe: config.assets.mediapipeVersion, three: config.assets.threeVersion },
        delegate: this.tracker.delegate,
        caiuParaCpu: this.tracker.fellBackToCpu,
        tempos: { cameraMs: since('tryon:camera'), iaMs: since('tryon:ia'), glbMs: since('tryon:glb'), primeiroRostoMs: since('tryon:primeiro-rosto') },
        desempenho: this.stats(),
        fase4: this.phase4Stats(),
        janelaQualidade: this.qualidade.lastWindow,
        estado: this.estado,
        outliers: this.quadrosOutlier,
        fov: { emUso: this.fovAtual, decisao: this.decisaoFov },
        calibracao: this.calibracao,
        kMediana: this.ks.length > 0 ? percentile(this.ks, 50) : null,
        iris: this.resultadoIris,
        dpReferencia: DP_INFORMADA === null ? { status: 'desconhecida', mm: null } : { status: 'informada no link (confirmar se é medida física)', mm: DP_INFORMADA },
        erroDpMm: DP_INFORMADA !== null && this.resultadoIris !== null ? this.resultadoIris.medianMm - DP_INFORMADA : null,
        produto: this.manifesto === null ? null : { sku: this.manifesto.sku, fonteMedidas: this.manifesto.dimensionsSource },
        assento: this.assento,
        luz: this.luz.value,
        tamanhoRosto: this.tamanhoRosto,
        sessaoSegundos: Math.round((performance.now() - this.inicioSessao) / 1000),
        rede: this.rede.report(),
      },
      null,
      2,
    );
  }

  private async copyReport(): Promise<void> {
    const texto = this.report();
    try {
      await navigator.clipboard.writeText(texto);
      this.notice('Relatório copiado. Cole na conversa.');
    } catch {
      this.panel?.showReport(texto);
      this.notice('Copie o relatório da caixa de texto');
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
    this.resetFilters();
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
    const res = TIER_RESOLUTION[this.qualidade.tier];
    try {
      this.stream = await openFrontCamera(res.width, res.height);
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
    this.maquina.stop();
    window.clearTimeout(this.timerOculto);
    window.clearInterval(this.timerPainel);
    window.clearInterval(this.timerComparacao);
    this.timerComparacao = undefined;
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
    this.rotulos?.remove();
    this.rotulos = null;
    this.canvas.removeEventListener('click', this.aoTocarTela);
    void this.wakeLock?.release().catch(() => undefined);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    this.wakeLock = null;
    this.canvas.classList.remove('visivel');
    showScreen('aviso');
  }
}

let atual: Session | null = null;

export async function startSession(): Promise<void> {
  atual?.close();
  atual = new Session();
  await atual.start();
}
