# ADR 0014 — Filtro com menos atraso e rosto "parcial" só pela região do óculos

Data: 18/12/2026 · Status: aceito (validado no iPhone em 18/12)

## Contexto (vídeo do protocolo, 18/12 11:40)

1. **Atraso nos "sim" rápidos.** Quadro a quadro, o óculos fica acima dos olhos no começo da descida da cabeça e passa um pouco do ponto na volta: 1 a 2 quadros de câmera de atraso. CA-06 pede atraso zero em ≥ 95% dos quadros e nunca mais de 1.
2. **Óculos sumindo de perto.** Ao aproximar o celular (~20 cm), o estado foi para `lost` e o óculos sumiu, com os olhos e o nariz inteiros na tela. Causa: a regra de "rosto parcial" (Fase 3) incluía a testa (10) e o queixo (152), que saem do quadro primeiro quando o rosto está perto.

Giros até ~45° para cada lado, distância longe e perto, inclinação para cima: sem haste atravessando o rosto e com o óculos no lugar.

## Decisões

1. **Filtro 1€ com menos atraso.** O atraso vinha sobretudo do filtro de posição: `beta` 0,08 e `dCutoff` 1 Hz fazem a estimativa de velocidade demorar a subir, e o filtro só "solta" depois que o movimento já começou. Simulação (`docs/test-reports/fase-4-simulacao-filtro.py`, aceno de 2 cm a 2 Hz, ruído fixo) comparando o filtro da Fase 3 com o novo:

   | Filtro | Tremor parado (simulado) | Erro mediano no aceno | Erro p95 |
   | --- | --- | --- | --- |
   | Posição, Fase 3 (1,2 / 0,08 / 1) | 0,45 px | 23 px | 35 px |
   | Posição, novo (1,0 / 1,0 / 3) | 0,58 px | 4 px | 9 px |
   | Rotação, Fase 3 (1,2 / 0,6 / 1) | 0,15° | 1,5 px | 9 px |
   | Rotação, novo (1,0 / 1,5 / 3) | 0,22° | 0,7 px | 4 px |

   O tremor sobe um pouco, mas o medido no iPhone estava em 0,26 px720 e 0,24°, com folga até as metas (1 px e 0,5°). `?filtro=antigo` volta ao filtro da Fase 3 para comparar.
2. **Rosto parcial só pela região do óculos.** Pontos que precisam estar no quadro: cantos externos dos olhos (33, 263), ponte do nariz (168, 6) e laterais do rosto na altura das maçãs (234, 454). Testa e queixo saíram da regra. Meio rosto fora da tela continua escondendo o óculos, porque um olho ou uma lateral sai.

3. **Assimetria das lentes sem paralaxe.** A métrica comparava o centro da lente (~1,5 cm à frente da pupila) com a pupila. Com o rosto girado alguns graus, essa diferença de profundidade desloca a lente na imagem em relação à pupila do mesmo lado e cria uma assimetria falsa: ~2,6 mm a 5° de giro, o que explica as medições de 0,8 a 1,8 mm (P90 3,2–3,5 mm) com o mesmo rosto. Agora o centro de cada lente é levado à profundidade dos olhos (média dos cantos 33/133/362/263 no modelo canônico) antes de projetar. Teste unitário com 5° de giro: > 1,5 mm antes, < 0,2 mm depois.

## Resultado no iPhone (11:46–11:49)

- Vídeo: "sim" e "não" rápidos sem o óculos ficar para trás (no máximo ~1 quadro nos quadros borrados); de perto ele fica até ~15 cm.
- Relatório parado: tremor óculos×rosto 0,40 px720 (28 s), tremor na tela 0,87 px720 e 0,12° com o celular na mão. Metas de CA-05: ≤ 1 px e ≤ 0,5°.

## Como validar

Repetir o vídeo de movimentos. Critérios: nos "sim" e "não" rápidos, o óculos acompanha sem ficar para trás; de perto (~20 cm) ele não some; tremor parado ≤ 1 px720 e ≤ 0,5° no relatório.
