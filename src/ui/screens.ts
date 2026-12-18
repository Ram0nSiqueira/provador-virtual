export function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const elemento = document.getElementById(id);
  if (elemento === null) {
    throw new Error(`Elemento #${id} não existe`);
  }
  return elemento as T;
}

export type ScreenName = 'aviso' | 'prova' | 'erro';

const FOCO: Record<ScreenName, string> = {
  aviso: 'btn-permitir',
  prova: 'btn-fechar',
  erro: 'btn-erro',
};

export function showScreen(nome: ScreenName): void {
  for (const tela of ['aviso', 'prova', 'erro'] as const) {
    el(`tela-${tela}`).hidden = tela !== nome;
  }
  el(FOCO[nome]).focus({ preventScroll: true });
}

export interface ErrorAction {
  label: string;
  onClick: () => void;
}

const acoes = new Map<string, () => void>();

function bind(id: string, acao: ErrorAction | null): void {
  const botao = el<HTMLButtonElement>(id);
  const anterior = acoes.get(id);
  if (anterior !== undefined) botao.removeEventListener('click', anterior);
  acoes.delete(id);
  botao.hidden = acao === null;
  if (acao === null) return;
  botao.textContent = acao.label;
  botao.addEventListener('click', acao.onClick);
  acoes.set(id, acao.onClick);
}

export function showError(texto: string, ajuda: string, rotuloBotao: string, acao: () => void, secundaria: ErrorAction | null = null): void {
  el('erro-texto').textContent = texto;
  el('erro-ajuda').textContent = ajuda;
  el('erro-fotos').hidden = true;
  el('erro-fotos').replaceChildren();
  bind('btn-erro', { label: rotuloBotao, onClick: acao });
  bind('btn-erro-2', secundaria);
  showScreen('erro');
}

export function showPhotos(fotos: { src: string; alt: string }[]): void {
  const caixa = el('erro-fotos');
  caixa.replaceChildren(
    ...fotos.map((f) => {
      const img = document.createElement('img');
      img.src = f.src;
      img.alt = f.alt;
      img.loading = 'lazy';
      return img;
    }),
  );
  caixa.hidden = fotos.length === 0;
}

export function setMessage(texto: string): void {
  const alvo = el('mensagem');
  if (alvo.textContent !== texto) {
    alvo.textContent = texto;
  }
}

export function announce(texto: string): void {
  const alvo = el('anuncio');
  alvo.textContent = '';
  window.setTimeout(() => {
    alvo.textContent = texto;
  }, 50);
}
