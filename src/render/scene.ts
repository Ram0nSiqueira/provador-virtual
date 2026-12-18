import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GlassesAnchors, SeatingResult } from '../products/seating';
import { tuneProductMaterials } from './materials';

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement;
  canonicalVertices: Float32Array;
  canonicalTriangles: Uint16Array;
  verticalFovDeg: number;
  nearCm: number;
  farCm: number;
  maxPixelRatio: number;
  debug: boolean;
  headOccluder: { center: readonly [number, number, number]; radii: readonly [number, number, number] };
  earOccluder: { offset: readonly [number, number, number]; radii: readonly [number, number, number] } | null;
}

export interface CoverCrop {
  offsetX: number;
  offsetY: number;
  visibleWidth: number;
  visibleHeight: number;
}

export function coverCrop(videoW: number, videoH: number, viewW: number, viewH: number): CoverCrop {
  const escala = Math.max(viewW / videoW, viewH / videoH);
  const visibleWidth = viewW / escala;
  const visibleHeight = viewH / escala;
  return {
    offsetX: (videoW - visibleWidth) / 2,
    offsetY: (videoH - visibleHeight) / 2,
    visibleWidth,
    visibleHeight,
  };
}

function buildTestGlasses(): THREE.Group {
  const grupo = new THREE.Group();
  const armacao = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3, metalness: 0.1 });
  const lente = new THREE.MeshStandardMaterial({
    color: 0x88aacc,
    roughness: 0.05,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  const z = 5.1;
  for (const lado of [-1, 1]) {
    const aro = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.22, 12, 48), armacao);
    aro.position.set(lado * 3.15, 2.62, z);
    aro.scale.set(1, 0.8, 1);
    grupo.add(aro);

    const vidro = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), lente);
    vidro.position.copy(aro.position);
    vidro.scale.set(1, 0.8, 1);
    vidro.renderOrder = 3;
    grupo.add(vidro);

    const inicio = new THREE.Vector3(lado * 5.6, 2.9, z);
    const fim = new THREE.Vector3(lado * 7.9, 2.2, -4.5);
    const comprimento = inicio.distanceTo(fim);
    const haste = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5, comprimento), armacao);
    haste.position.copy(inicio).lerp(fim, 0.5);
    haste.lookAt(fim);
    grupo.add(haste);
  }
  const ponte = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 0.3), armacao);
  ponte.position.set(0, 3.2, z);
  grupo.add(ponte);
  return grupo;
}

export class FaceScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly fundo = new THREE.Scene();
  private readonly mundo = new THREE.Scene();
  private readonly sobreposicao = new THREE.Scene();
  private readonly cameraFundo = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);
  private readonly camera3d: THREE.PerspectiveCamera;
  private readonly texturaVideo: THREE.VideoTexture;
  private readonly planoVideo: THREE.Mesh;
  private readonly ancora = new THREE.Group();
  private readonly mascara: THREE.Mesh;
  private readonly eixos = new THREE.AxesHelper(6);
  private readonly pontos: THREE.Points;
  private readonly posicoesPontos = new Float32Array(478 * 3);
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly oculosTeste: THREE.Group;
  private produto: THREE.Object3D | null = null;
  private readonly produtoAjuste = new THREE.Group();
  private readonly dobradicas: { no: THREE.Object3D; base: THREE.Quaternion; lado: 1 | -1 }[] = [];
  private readonly marcadores = new THREE.Group();
  private opacidade = 1;
  private readonly orelhas: THREE.Mesh[] = [];
  private apoiosOrelha: THREE.Object3D[] = [];
  private readonly configOrelha: SceneOptions['earOccluder'];
  private videoW = 1;
  private videoH = 1;
  private debug: boolean;

  constructor(opts: SceneOptions) {
    this.debug = opts.debug;
    this.renderer = new THREE.WebGLRenderer({
      canvas: opts.canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.maxPixelRatio));

    this.texturaVideo = new THREE.VideoTexture(opts.video);
    this.texturaVideo.colorSpace = THREE.SRGBColorSpace;
    this.texturaVideo.generateMipmaps = false;
    this.planoVideo = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.texturaVideo, toneMapped: false, depthWrite: false }),
    );
    this.fundo.add(this.planoVideo);

    this.camera3d = new THREE.PerspectiveCamera(opts.verticalFovDeg, 1, opts.nearCm, opts.farCm);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.mundo.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.BufferAttribute(opts.canonicalVertices, 3));
    geometria.setIndex(new THREE.BufferAttribute(opts.canonicalTriangles, 1));

    const oclusor = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({ colorWrite: false }));
    oclusor.renderOrder = 1;
    this.mascara = new THREE.Mesh(
      geometria,
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true, transparent: true, opacity: 0.35, depthTest: false }),
    );
    this.mascara.renderOrder = 4;

    const oculos = buildTestGlasses();
    oculos.traverse((o) => {
      o.renderOrder = Math.max(o.renderOrder, 2);
    });
    this.oculosTeste = oculos;

    const cabeca = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ colorWrite: false }));
    cabeca.scale.set(...opts.headOccluder.radii);
    cabeca.position.set(...opts.headOccluder.center);
    cabeca.renderOrder = 1;

    this.configOrelha = opts.earOccluder;
    if (opts.earOccluder !== null) {
      for (let i = 0; i < 2; i++) {
        const orelha = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ colorWrite: false }));
        orelha.scale.set(...opts.earOccluder.radii);
        orelha.renderOrder = 1;
        orelha.visible = false;
        this.orelhas.push(orelha);
        this.ancora.add(orelha);
      }
    }

    this.marcadores.visible = false;
    this.ancora.matrixAutoUpdate = false;
    this.ancora.visible = false;
    this.ancora.add(oclusor, cabeca, oculos, this.produtoAjuste, this.marcadores, this.mascara, this.eixos);
    this.mundo.add(this.ancora);

    const geoPontos = new THREE.BufferGeometry();
    geoPontos.setAttribute('position', new THREE.BufferAttribute(this.posicoesPontos, 3));
    this.pontos = new THREE.Points(
      geoPontos,
      new THREE.PointsMaterial({ color: 0xff3366, size: 2.5, sizeAttenuation: false, depthTest: false }),
    );
    this.pontos.frustumCulled = false;
    this.pontos.visible = false;
    this.sobreposicao.add(this.pontos);

    this.applyDebug();
  }

  private applyDebug(): void {
    this.mascara.visible = this.debug;
    this.eixos.visible = this.debug;
    this.marcadores.visible = this.debug && this.produto !== null;
    if (!this.debug) this.pontos.visible = false;
  }

  async loadProduct(url: string): Promise<GlassesAnchors> {
    const gltf = await new GLTFLoader().loadAsync(url);
    const raiz = gltf.scene;
    raiz.updateMatrixWorld(true);
    const pos = (nome: string): [number, number, number] => {
      const no = raiz.getObjectByName(nome);
      if (no === undefined) throw new Error(`nó ${nome} ausente no GLB`);
      const v = no.getWorldPosition(new THREE.Vector3());
      return [v.x, v.y, v.z];
    };
    const caixa = (nome: string) => {
      const no = raiz.getObjectByName(nome);
      return no === undefined ? new THREE.Box3() : new THREE.Box3().setFromObject(no);
    };
    const haste = caixa('temple_left');
    const lente = caixa('lens_left');
    const anchors: GlassesAnchors = {
      noseRestM: pos('nose_rest'),
      earRestLeftM: pos('ear_rest_left'),
      earRestRightM: pos('ear_rest_right'),
      hingeLeftM: pos('hinge_left'),
      hingeRightM: pos('hinge_right'),
      templeThicknessM: Math.min(0.012, Math.max(0.001, haste.max.x - haste.min.x)),
      lensBackZM: (lente.min.z + lente.max.z) / 2,
    };
    for (const [nome, lado] of [['hinge_left', 1], ['hinge_right', -1]] as const) {
      const no = raiz.getObjectByName(nome);
      if (no !== undefined) this.dobradicas.push({ no, base: no.quaternion.clone(), lado });
    }
    raiz.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const materiais = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of materiais) {
          m.userData['opacidadeBase'] = m.opacity;
          m.transparent = true;
        }
        o.renderOrder = 2;
      }
    });
    this.apoiosOrelha = ['ear_rest_left', 'ear_rest_right'].map((n) => raiz.getObjectByName(n)).filter((o): o is THREE.Object3D => o !== undefined);
    tuneProductMaterials(raiz, this.mundo.environment);
    this.produto = raiz;
    this.produtoAjuste.add(raiz);
    this.oculosTeste.visible = false;
    const bola = (cor: number) => new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshBasicMaterial({ color: cor, depthTest: false }));
    this.marcadores.add(bola(0xff00ff), bola(0x00ff00), bola(0x00ff00));
    for (const m of this.marcadores.children) m.renderOrder = 5;
    this.applyDebug();
    return anchors;
  }

  applySeating(r: SeatingResult, anchors: GlassesAnchors): void {
    if (this.produto === null) return;
    this.produtoAjuste.position.set(...r.positionCm);
    this.produtoAjuste.rotation.set((r.pitchDeg * Math.PI) / 180, 0, 0);
    this.produto.scale.setScalar(r.nodeScale);
    for (const d of this.dobradicas) {
      const graus = d.lado === 1 ? -r.splayLeftDeg : r.splayRightDeg;
      const giro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (graus * Math.PI) / 180);
      d.no.quaternion.copy(giro).multiply(d.base);
    }
    const [nariz, orelhaE, orelhaD] = this.marcadores.children;
    nariz?.position.set(...r.noseContact);
    this.ancora.updateMatrixWorld(true);
    const noAncora = (o: THREE.Object3D | undefined, reserva: [number, number, number]) =>
      o === undefined
        ? new THREE.Vector3(...reserva).multiplyScalar(r.nodeScale).applyEuler(this.produtoAjuste.rotation).add(this.produtoAjuste.position)
        : this.ancora.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    const apoioE = noAncora(this.apoiosOrelha[0], anchors.earRestLeftM);
    const apoioD = noAncora(this.apoiosOrelha[1], anchors.earRestRightM);
    orelhaE?.position.copy(apoioE);
    orelhaD?.position.copy(apoioD);
    const cfg = this.configOrelha;
    if (cfg !== null) {
      const [dx, dy, dz] = cfg.offset;
      this.orelhas[0]?.position.set(apoioE.x + dx, apoioE.y + dy, apoioE.z + dz);
      this.orelhas[1]?.position.set(apoioD.x - dx, apoioD.y + dy, apoioD.z + dz);
      for (const o of this.orelhas) o.visible = true;
    }
  }

  productPointsInAnchor(): { bridge: THREE.Vector3; lensA: THREE.Vector3; lensB: THREE.Vector3 } | null {
    if (this.produto === null) return null;
    this.ancora.updateMatrixWorld(true);
    const local = (nome: string, caixa: boolean): THREE.Vector3 | null => {
      const no = this.produto?.getObjectByName(nome);
      if (no === undefined) return null;
      const mundo = caixa ? new THREE.Box3().setFromObject(no).getCenter(new THREE.Vector3()) : no.getWorldPosition(new THREE.Vector3());
      return this.ancora.worldToLocal(mundo);
    };
    const bridge = local('nose_rest', false);
    const lensA = local('lens_left', true);
    const lensB = local('lens_right', true);
    if (bridge === null || lensA === null || lensB === null) return null;
    return { bridge, lensA, lensB };
  }

  setExposure(e: number): void {
    this.renderer.toneMappingExposure = e;
  }

  setPixelRatio(max: number): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, max));
  }

  setOpacity(o: number): void {
    if (o === this.opacidade) return;
    this.opacidade = o;
    this.produto?.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const materiais = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of materiais) m.opacity = (m.userData['opacidadeBase'] as number | undefined ?? 1) * o;
      }
    });
  }

  setDebug(ativo: boolean): void {
    this.debug = ativo;
    this.applyDebug();
  }

  setFov(fovDeg: number): void {
    this.camera3d.fov = fovDeg;
    this.camera3d.updateProjectionMatrix();
  }

  get fov(): number {
    return this.camera3d.fov;
  }

  resize(viewW: number, viewH: number, videoW: number, videoH: number): void {
    this.videoW = videoW;
    this.videoH = videoH;
    this.renderer.setSize(viewW, viewH, false);
    const corte = coverCrop(videoW, videoH, viewW, viewH);

    this.planoVideo.scale.set(videoW, videoH, 1);
    this.planoVideo.position.set(videoW / 2, -videoH / 2, 0);
    this.cameraFundo.left = corte.offsetX;
    this.cameraFundo.right = corte.offsetX + corte.visibleWidth;
    this.cameraFundo.top = -corte.offsetY;
    this.cameraFundo.bottom = -(corte.offsetY + corte.visibleHeight);
    this.cameraFundo.updateProjectionMatrix();

    this.camera3d.aspect = videoW / videoH;
    this.camera3d.setViewOffset(videoW, videoH, corte.offsetX, corte.offsetY, corte.visibleWidth, corte.visibleHeight);
    this.camera3d.updateProjectionMatrix();
  }

  setFace(matrixColumnMajor: Float32Array | null): void {
    if (matrixColumnMajor === null) {
      this.ancora.visible = false;
      return;
    }
    this.ancora.matrix.fromArray(matrixColumnMajor);
    this.ancora.matrixWorldNeedsUpdate = true;
    this.ancora.visible = true;
  }

  setVisible(v: boolean): void {
    this.ancora.visible = v;
  }

  setLandmarks(landmarks: Float32Array | null): void {
    if (landmarks === null || !this.debug) {
      this.pontos.visible = false;
      return;
    }
    for (let i = 0; i < 478; i++) {
      this.posicoesPontos[i * 3] = (landmarks[i * 3] ?? 0) * this.videoW;
      this.posicoesPontos[i * 3 + 1] = -(landmarks[i * 3 + 1] ?? 0) * this.videoH;
      this.posicoesPontos[i * 3 + 2] = 1;
    }
    const atributo = this.pontos.geometry.getAttribute('position');
    atributo.needsUpdate = true;
    this.pontos.visible = true;
  }

  render(): void {
    this.texturaVideo.needsUpdate = true;
    this.renderer.clear();
    this.renderer.render(this.fundo, this.cameraFundo);
    this.renderer.clearDepth();
    this.renderer.render(this.mundo, this.camera3d);
    this.renderer.render(this.sobreposicao, this.cameraFundo);
  }

  dispose(): void {
    this.mundo.environment?.dispose();
    this.pmrem.dispose();
    this.texturaVideo.dispose();
    const descartar = (o: THREE.Object3D) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        const materiais = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of materiais) {
          m.dispose();
        }
      }
    };
    this.fundo.traverse(descartar);
    this.mundo.traverse(descartar);
    this.sobreposicao.traverse(descartar);
    this.renderer.dispose();
  }
}
