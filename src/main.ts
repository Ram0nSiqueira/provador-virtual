import './styles.css';
import { msg } from './ui/messages';
import { el, showError, showPhotos } from './ui/screens';

const BASE = import.meta.env.BASE_URL;

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

function fillList(id: string, itens: readonly string[]): void {
  const lista = el(id);
  lista.replaceChildren(
    ...itens.map((t) => {
      const li = document.createElement('li');
      li.textContent = t;
      return li;
    }),
  );
}

function fillTexts(): void {
  el('aviso-titulo').textContent = msg.avisoTitulo;
  fillList('aviso-itens', msg.avisoItens);
  el('saiba-mais-titulo').textContent = msg.saibaMais;
  fillList('saiba-mais-itens', msg.saibaMaisItens);
  el('btn-permitir').textContent = msg.permitir;
  el('btn-agora-nao').textContent = msg.agoraNao;
  el('btn-cancelar-calibracao').textContent = msg.cancelar;
  el('girar').textContent = msg.girar;
}

async function productPhotos(): Promise<{ src: string; alt: string }[]> {
  const indice = (await (await fetch(`${BASE}products/index.json`)).json()) as { products: string[] };
  const sku = indice.products[0];
  if (sku === undefined) return [];
  const m = (await (await fetch(`${BASE}products/${sku}/manifest.json`)).json()) as { name: string; assets: { images?: string[] } };
  return (m.assets.images ?? []).map((img, i) => ({ src: `${BASE}products/${sku}/${img}`, alt: msg.fotoProduto(m.name, i + 1) }));
}

function showNoWebgl(): void {
  showError(msg.erro.semWebgl, '', msg.verFotos, () => {
    productPhotos()
      .then(showPhotos)
      .catch(() => showPhotos([]));
  });
}

function requestFullscreen(): void {
  const raiz = document.documentElement;
  if (!document.fullscreenEnabled || document.fullscreenElement !== null || typeof raiz.requestFullscreen !== 'function') return;
  raiz.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
}

async function start(): Promise<void> {
  if (!hasWebGL2()) {
    showNoWebgl();
    return;
  }
  performance.mark('tryon:toque');
  requestFullscreen();
  const botao = el<HTMLButtonElement>('btn-permitir');
  botao.disabled = true;
  try {
    const { startSession } = await import('./app/session');
    await startSession();
  } catch (erro) {
    console.error(erro);
    showError(msg.erro.carregar, '', msg.tentarDeNovo, () => location.reload());
  } finally {
    botao.disabled = false;
  }
}

fillTexts();
el('btn-permitir').addEventListener('click', () => {
  void start();
});
el('btn-agora-nao').addEventListener('click', () => {
  el('aviso-nota').textContent = msg.agoraNaoTexto;
});
