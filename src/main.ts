import './styles.css';
import { msg } from './ui/messages';
import { showError, el } from './ui/screens';

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

function fillTexts(): void {
  el('aviso-titulo').textContent = msg.avisoTitulo;
  const lista = el('aviso-itens');
  for (const item of msg.avisoItens) {
    const li = document.createElement('li');
    li.textContent = item;
    lista.append(li);
  }
  el('btn-permitir').textContent = msg.permitir;
  el('btn-agora-nao').textContent = msg.agoraNao;
}

async function start(): Promise<void> {
  if (!hasWebGL2()) {
    showError(msg.erro.semWebgl, '', msg.tentarDeNovo, () => location.reload());
    return;
  }
  performance.mark('tryon:toque');
  const botao = el<HTMLButtonElement>('btn-permitir');
  botao.disabled = true;
  try {
    const { startSession } = await import('./spike/session');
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
