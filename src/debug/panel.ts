export interface DebugButton {
  label: string;
  onClick: () => void;
}

export class DebugPanel {
  private readonly raiz: HTMLDivElement;
  private readonly resumo: HTMLButtonElement;
  private readonly corpo: HTMLDivElement;
  private readonly texto: HTMLPreElement;
  private readonly saida: HTMLTextAreaElement;
  private aberto = false;

  constructor(parent: HTMLElement, botoes: DebugButton[]) {
    this.raiz = document.createElement('div');
    this.raiz.className = 'debug';
    this.raiz.setAttribute('aria-label', 'Painel de depuração');

    this.resumo = document.createElement('button');
    this.resumo.type = 'button';
    this.resumo.className = 'debug-resumo';
    this.resumo.setAttribute('aria-expanded', 'false');
    this.resumo.addEventListener('click', () => this.toggle());
    this.raiz.append(this.resumo);

    this.corpo = document.createElement('div');
    this.corpo.className = 'debug-corpo';
    this.corpo.hidden = true;
    this.texto = document.createElement('pre');
    this.corpo.append(this.texto);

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
    this.corpo.append(linha);

    this.saida = document.createElement('textarea');
    this.saida.readOnly = true;
    this.saida.hidden = true;
    this.saida.setAttribute('aria-label', 'Relatório');
    this.corpo.append(this.saida);

    this.raiz.append(this.corpo);
    parent.append(this.raiz);
  }

  toggle(): void {
    this.aberto = !this.aberto;
    this.corpo.hidden = !this.aberto;
    this.resumo.setAttribute('aria-expanded', String(this.aberto));
    if (!this.aberto) this.saida.hidden = true;
  }

  setHidden(oculto: boolean): void {
    this.raiz.hidden = oculto;
  }

  get hidden(): boolean {
    return this.raiz.hidden === true;
  }

  update(resumo: string, texto: string): void {
    this.resumo.textContent = `${this.aberto ? '▴' : '▾'} ${resumo}`;
    if (this.aberto) this.texto.textContent = texto;
  }

  showReport(texto: string): void {
    this.saida.value = texto;
    this.saida.hidden = false;
    this.saida.select();
  }

  remove(): void {
    this.raiz.remove();
  }
}
