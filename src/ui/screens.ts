export function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const elemento = document.getElementById(id);
  if (elemento === null) {
    throw new Error(`Elemento #${id} não existe`);
  }
  return elemento as T;
}

export type ScreenName = 'aviso' | 'prova' | 'erro';

export function showScreen(nome: ScreenName): void {
  for (const tela of ['aviso', 'prova', 'erro'] as const) {
    el(`tela-${tela}`).hidden = tela !== nome;
  }
}

let acaoErro: (() => void) | null = null;

export function showError(texto: string, ajuda: string, rotuloBotao: string, acao: () => void): void {
  el('erro-texto').textContent = texto;
  el('erro-ajuda').textContent = ajuda;
  const botao = el<HTMLButtonElement>('btn-erro');
  botao.textContent = rotuloBotao;
  if (acaoErro !== null) {
    botao.removeEventListener('click', acaoErro);
  }
  acaoErro = acao;
  botao.addEventListener('click', acao);
  showScreen('erro');
  botao.focus();
}

export function setMessage(texto: string): void {
  const alvo = el('mensagem');
  if (alvo.textContent !== texto) {
    alvo.textContent = texto;
  }
}
