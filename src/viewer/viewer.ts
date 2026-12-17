import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { isProvisional, validateManifest, type ProductManifest } from '../products/manifest';
import { tuneProductMaterials } from '../render/materials';
import './viewer.css';

type Vista = 'frente' | 'lado' | 'tresquartos' | 'cima';

const params = new URLSearchParams(location.search);
const SKU = params.get('sku') ?? 'OC-0001';
const BASE = `${import.meta.env.BASE_URL}products/${SKU}/`;
const SEM_UI = params.get('ui') === '0';

const ROTULOS: Record<string, string> = {
  frontWidth: 'Largura da frente',
  frontHeight: 'Altura da frente',
  lensWidth: 'Lente (a)',
  lensHeight: 'Lente (b)',
  bridge: 'Ponte (d)',
  templeLength: 'Haste (l)',
  frontThickness: 'Espessura da frente',
  templeWidth: 'Altura da haste',
  wrapAngleDeg: 'Curvatura (°)',
  pantoscopicDeg: 'Pantoscópico (°)',
};

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (e === null) throw new Error(`#${id} não existe`);
  return e as T;
}

async function main(): Promise<void> {
  if (SEM_UI) document.body.classList.add('sem-ui');
  const resposta = await fetch(`${BASE}manifest.json`);
  const manifesto = (await resposta.json()) as ProductManifest;
  const erros = validateManifest(manifesto);
  if (erros.length > 0) {
    el('aviso').textContent = `Manifesto inválido: ${erros.join('; ')}`;
    return;
  }
  el('aviso').textContent = isProvisional(manifesto)
    ? `${manifesto.name}: modelo PRELIMINAR. Medidas provisórias, não calibradas com o produto físico.`
    : manifesto.name;

  const linhas = Object.entries(manifesto.dimensionsMm ?? {})
    .filter(([k]) => k in ROTULOS)
    .map(([k, v]) => `<tr><td>${ROTULOS[k] ?? k}</td><td>${v}${k.endsWith('Deg') ? '' : ' mm'}</td></tr>`)
    .join('');
  const notas = Object.values(manifesto.provisionalGeometry ?? {})
    .map((g) => `<p class="prov">${g.note ?? ''}</p>`)
    .join('');
  el('medidas').innerHTML = `<p class="prov">${isProvisional(manifesto) ? 'PROVISÓRIO' : 'Medido'}</p><table>${linhas}</table>${notas}`;

  const canvas = el<HTMLCanvasElement>('cena');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const cena = new THREE.Scene();
  cena.background = new THREE.Color(0xf3efe9);
  const pmrem = new THREE.PMREMGenerator(renderer);
  cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const gltf = await new GLTFLoader().loadAsync(`${BASE}${manifesto.assets.model}`);
  const modelo = gltf.scene;
  if (params.get('brilho') !== 'original') tuneProductMaterials(modelo, cena.environment);
  cena.add(modelo);

  const caixa = new THREE.Box3().setFromObject(modelo);
  const centro = caixa.getCenter(new THREE.Vector3());
  const tamanho = caixa.getSize(new THREE.Vector3());
  const raio = Math.max(tamanho.x, tamanho.y, tamanho.z);

  const perspectiva = new THREE.PerspectiveCamera(30, 1, 0.001, 10);
  const orto = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 10);
  let camera: THREE.Camera = perspectiva;
  const controles = new OrbitControls<THREE.PerspectiveCamera | THREE.OrthographicCamera>(perspectiva, canvas);
  controles.target.copy(centro);
  controles.enableDamping = true;

  const alinhamento = manifesto.generation?.photoAlignment;
  const mmPorPx = manifesto.generation?.mmPerPx;
  let foto: THREE.Mesh | null = null;
  if (alinhamento !== undefined && mmPorPx !== undefined) {
    const textura = await new THREE.TextureLoader().loadAsync(`${BASE}${alinhamento.image}`);
    textura.colorSpace = THREE.SRGBColorSpace;
    const w = (alinhamento.widthPx * mmPorPx) / 1000;
    const h = (alinhamento.heightPx * mmPorPx) / 1000;
    foto = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: textura, toneMapped: false, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false }),
    );
    foto.position.set(w / 2 - (alinhamento.axisXPx * mmPorPx) / 1000, -(h / 2) + (alinhamento.lensCenterYPx * mmPorPx) / 1000, 0.05);
    foto.renderOrder = 10;
    foto.visible = false;
    cena.add(foto);
  }

  const posicoes: Record<Vista, THREE.Vector3> = {
    frente: new THREE.Vector3(0, 0, 1),
    lado: new THREE.Vector3(1, 0, 0),
    tresquartos: new THREE.Vector3(-0.75, 0.2, 0.7).normalize(),
    cima: new THREE.Vector3(0, 1, 0.0001),
  };

  let vistaAtual: Vista = 'tresquartos';
  let fotoLigada = params.get('foto') === '1';

  function ajustar(): void {
    const largura = canvas.clientWidth;
    const altura = canvas.clientHeight;
    renderer.setSize(largura, altura, false);
    perspectiva.aspect = largura / altura;
    perspectiva.updateProjectionMatrix();
    const meia = raio * 0.6;
    const aspecto = largura / altura;
    orto.left = -meia * Math.max(1, aspecto);
    orto.right = meia * Math.max(1, aspecto);
    orto.top = meia / Math.min(1, aspecto);
    orto.bottom = -meia / Math.min(1, aspecto);
    orto.updateProjectionMatrix();
  }

  function mostrar(vista: Vista): void {
    vistaAtual = vista;
    const dir = posicoes[vista];
    const usarOrto = vista === 'frente' || vista === 'lado' || vista === 'cima';
    camera = usarOrto ? orto : perspectiva;
    const alvo = vista === 'frente' ? new THREE.Vector3(0, centro.y, 0) : centro;
    const distancia = raio * 2.6;
    const cam = usarOrto ? orto : perspectiva;
    cam.position.copy(alvo).addScaledVector(dir, distancia);
    cam.up.set(0, vista === 'cima' ? 0 : 1, vista === 'cima' ? -1 : 0);
    cam.lookAt(alvo);
    controles.object = cam;
    controles.target.copy(alvo);
    controles.update();
    if (foto !== null) foto.visible = fotoLigada && vista === 'frente';
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-vista]')) {
      b.setAttribute('aria-pressed', String(b.dataset['vista'] === vista));
    }
  }

  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-vista]')) {
    b.addEventListener('click', () => mostrar(b.dataset['vista'] as Vista));
  }
  el('btn-foto').addEventListener('click', () => {
    fotoLigada = !fotoLigada;
    el('btn-foto').setAttribute('aria-pressed', String(fotoLigada));
    mostrar(fotoLigada ? 'frente' : vistaAtual);
  });

  window.addEventListener('resize', ajustar);
  ajustar();
  const dir = params.get('dir')?.split(',').map(Number);
  if (dir !== undefined && dir.length === 3) posicoes.tresquartos = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  const vistaInicial = params.get('vista') as Vista | null;
  mostrar(vistaInicial !== null && vistaInicial in posicoes ? vistaInicial : 'tresquartos');
  el('btn-foto').setAttribute('aria-pressed', String(fotoLigada));

  renderer.setAnimationLoop(() => {
    controles.update();
    renderer.render(cena, camera);
  });
  document.body.dataset['pronto'] = '1';
}

main().catch((erro: unknown) => {
  el('aviso').textContent = `Erro ao carregar o modelo: ${erro instanceof Error ? erro.message : String(erro)}`;
});
