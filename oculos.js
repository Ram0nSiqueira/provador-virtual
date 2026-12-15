const imagemFrente = new Image();
imagemFrente.src = "oculos.png";

const imagemHaste = new Image();
imagemHaste.src = "haste.png";

const tamanhoOculos = 0.95;
const subirOculos = 0.0;
const distanciaDoRosto = 0.12;
const comprimentoHaste = 0.72;
const inclinacaoHaste = 0.15;
const alturaHaste = 0.2;
const alturaDobradica = 0.1;

const contornoRosto = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109
];

function somar(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function subtrair(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function multiplicar(a, n) {
  return { x: a.x * n, y: a.y * n, z: a.z * n };
}

function tamanho(a) {
  return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
}

function normalizar(a) {
  return multiplicar(a, 1 / tamanho(a));
}

function produtoVetorial(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function pegarPonto(pontos, numero, largura, altura) {
  const p = pontos[numero];
  return { x: p.x * largura, y: p.y * altura, z: p.z * largura };
}

function colarImagem(ctx, imagem, topoEsquerdo, topoDireito, baixoEsquerdo) {
  ctx.save();
  ctx.transform(
    (topoDireito.x - topoEsquerdo.x) / imagem.width,
    (topoDireito.y - topoEsquerdo.y) / imagem.width,
    (baixoEsquerdo.x - topoEsquerdo.x) / imagem.height,
    (baixoEsquerdo.y - topoEsquerdo.y) / imagem.height,
    topoEsquerdo.x,
    topoEsquerdo.y
  );
  ctx.drawImage(imagem, 0, 0);
  ctx.restore();
}

function desenharHaste(ctx, dobradica, tras, baixo, larguraFrente) {
  const comprimento = multiplicar(tras, larguraFrente * comprimentoHaste);
  const descida = multiplicar(baixo, larguraFrente * comprimentoHaste * inclinacaoHaste);
  const altura = multiplicar(baixo, larguraFrente * alturaHaste);
  const ponta = somar(somar(dobradica, comprimento), descida);
  colarImagem(ctx, imagemHaste, ponta, dobradica, somar(ponta, altura));
}

function esconderAtrasDoRosto(ctx, pontos, largura, altura) {
  ctx.beginPath();
  ctx.rect(0, 0, largura, altura);
  for (let i = 0; i < contornoRosto.length; i++) {
    const p = pegarPonto(pontos, contornoRosto[i], largura, altura);
    if (i == 0) {
      ctx.moveTo(p.x, p.y);
    } else {
      ctx.lineTo(p.x, p.y);
    }
  }
  ctx.closePath();
  ctx.clip("evenodd");
}

function desenharOculos(ctx, pontos, largura, altura) {
  const ladoEsquerdo = pegarPonto(pontos, 234, largura, altura);
  const ladoDireito = pegarPonto(pontos, 454, largura, altura);
  const testa = pegarPonto(pontos, 10, largura, altura);
  const queixo = pegarPonto(pontos, 152, largura, altura);
  const olhoEsquerdo = pegarPonto(pontos, 33, largura, altura);
  const olhoDireito = pegarPonto(pontos, 263, largura, altura);

  const direita = normalizar(subtrair(ladoDireito, ladoEsquerdo));
  const tras = normalizar(produtoVetorial(direita, subtrair(queixo, testa)));
  const baixo = produtoVetorial(tras, direita);

  const larguraRosto = tamanho(subtrair(ladoDireito, ladoEsquerdo));
  const larguraFrente = larguraRosto * tamanhoOculos;
  const alturaFrente = larguraFrente * imagemFrente.height / imagemFrente.width;

  let centro = multiplicar(somar(olhoEsquerdo, olhoDireito), 0.5);
  centro = somar(centro, multiplicar(tras, -larguraFrente * distanciaDoRosto));
  centro = somar(centro, multiplicar(baixo, -alturaFrente * subirOculos));

  const meiaLargura = multiplicar(direita, larguraFrente / 2);
  const meiaAltura = multiplicar(baixo, alturaFrente / 2);

  const topoEsquerdo = subtrair(subtrair(centro, meiaLargura), meiaAltura);
  const topoDireito = subtrair(somar(centro, meiaLargura), meiaAltura);
  const baixoEsquerdo = somar(subtrair(centro, meiaLargura), meiaAltura);

  const descerDobradica = multiplicar(baixo, alturaFrente * alturaDobradica);
  const dobradicaEsquerda = somar(topoEsquerdo, descerDobradica);
  const dobradicaDireita = somar(topoDireito, descerDobradica);

  let dobradicaLonge = dobradicaEsquerda;
  let dobradicaPerto = dobradicaDireita;
  if (tras.x < 0) {
    dobradicaLonge = dobradicaDireita;
    dobradicaPerto = dobradicaEsquerda;
  }

  if (Math.abs(tras.x) > 0.08) {
    ctx.save();
    esconderAtrasDoRosto(ctx, pontos, largura, altura);
    desenharHaste(ctx, dobradicaLonge, tras, baixo, larguraFrente);
    ctx.restore();

    desenharHaste(ctx, dobradicaPerto, tras, baixo, larguraFrente);
  }

  colarImagem(ctx, imagemFrente, topoEsquerdo, topoDireito, baixoEsquerdo);
}
