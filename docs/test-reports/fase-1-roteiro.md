# Fase 1 — roteiro de teste no iPhone 13

Abra https://ram0nsiqueira.github.io/provador-virtual/?debug=1 no Safari. Anote a versão do iOS (Ajustes > Geral > Sobre).

## 1. Abrir (Spike A)

1. Toque em "Permitir câmera" e autorize.
2. Fique de frente, com boa luz, por 15 s.
3. Confira no painel: `Delegate GPU`, FPS p50, frame p95 e inferência p50/p95.
4. Toque em "Relatório" e guarde o texto.
5. Toque em "Usar CPU", repita os passos 1 a 4.

## 2. FOV (Spike B)

1. Volte para GPU. Toque em "Medir FOV".
2. Mexa a cabeça devagar (lados, cima e baixo) por uns 3 s, até aparecer "FOV medida".
3. Veja se a malha ciano ficou colada no rosto e se os eixos acompanham a cabeça.
4. Toque em "Relatório".

## 3. Sincronia (Spike C)

1. Ligue a gravação de tela do iPhone.
2. Faça três "não" e três "sim" rápidos.
3. Pare a gravação. Assista em câmera lenta: a armação de teste fica atrás do rosto em algum quadro?

## 4. DP (Spike D)

Para cada pessoa com DP conhecida (receita ou ótica), abra o link com `&dp=VALOR` (ex.: `?debug=1&dp=62`):

1. Tire os óculos próprios, olhe para a câmera e fique parado.
2. Toque em "Medir DP" e espere o resultado.
3. Toque em "Relatório".

## O que me mandar

- Os textos dos relatórios (um por teste).
- A versão do iOS.
- O vídeo da gravação de tela (ou só o que você viu nele).
