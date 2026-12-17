export interface DebugButton {
  label: string;
  onClick: () => void;
}

export class DebugPanel {
  private readonly raiz: HTMLDivElement;
  private readonly texto: HTMLPreElement;
  private readonly saida: HTMLTextAreaElement;

  constructor(parent: HTMLElement, botoes: DebugButton[]) {
    this.raiz = document.createElement('div');
    this.raiz.className = 'debug';
    this.raiz.setAttribute('aria-label', 'Painel de depuração');
    this.texto = document.createElement('pre');
    this.raiz.append(this.texto);

    const linha = document.createElement('div');
    linha.className = 'debug-botoes';
    for (const b of botoes) {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'btn';
      botao.textContent = b.label;
      botao.addEventListener('click', b.onClick);
      linha.append(botao);
    }
    this.raiz.append(linha);

    this.saida = document.createElement('textarea');
    this.saida.readOnly = true;
    this.saida.hidden = true;
    this.saida.setAttribute('aria-label', 'Relatório');
    this.raiz.append(this.saida);

    parent.append(this.raiz);
  }

  update(texto: string): void {
    this.texto.textContent = texto;
  }

  showReport(texto: string): void {
    this.saida.value = texto;
    this.saida.hidden = false;
    this.saida.select();
  }

  toggleCompact(): void {
    this.texto.hidden = !this.texto.hidden;
    this.saida.hidden = true;
  }

  remove(): void {
    this.raiz.remove();
  }
}
