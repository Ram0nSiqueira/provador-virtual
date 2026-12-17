# Fase 3 — roteiro de teste no iPhone

Link: https://ram0nsiqueira.github.io/provador-virtual/?debug=1&v=7

## 1. Encaixe (o que o dono quer avaliar)

1. Abra o link, permita a câmera, fique de frente com boa luz.
2. Nos primeiros ~2 s o sistema mede a FOV; depois aparece "Olhe para a câmera e fique parado" por até 10 s (medição da íris). Fique parado, sem óculos próprios.
3. O selo muda para "Tamanho estimado" se a medida da íris for confiável; senão fica "aproximado".
4. Avalie: ponte sobre o nariz, lentes na frente dos olhos, hastes indo para as orelhas, giro para os lados, inclinação, aproximar e afastar.
5. Toque em "Relatório" e cole aqui.

Variações:
- `&abertura=12`: deixa as hastes abrirem até 12° (ver ADR 0011).
- `&produto=teste`: volta à armação de teste da Fase 1.

## 2. Tremor

Apoie o celular e a cabeça (por exemplo, encostado na parede) por 10 s. A linha "Tremor parado" deve ficar ≤ 1 px720 e ≤ 0,5°.

## 3. Estados

- Tape a câmera com a mão por 1 s: o óculos some e volta sem "voar".
- Saia do quadro por 2 s e volte.
- Meio rosto fora da tela: o óculos some.

## 4. DP (≥ 3 pessoas com DP conhecida)

Para cada pessoa: `&dp=VALOR` no link, espere a medição terminar e toque em "Relatório". O campo `erroDpMm` mostra o erro da íris.

## 5. Números dos landmarks

Botão "Números": confere se 468/473 ficam no centro das íris, 33/263 nos cantos externos, 168/6 na ponte do nariz etc.
