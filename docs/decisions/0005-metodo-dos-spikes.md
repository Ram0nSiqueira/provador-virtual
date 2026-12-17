# ADR 0005 — Como os spikes da Fase 1 são medidos

Data: 16/12/2026 · Status: proposto, números pendentes do iPhone 13

A página publicada com `?debug=1` é o instrumento dos spikes. Os números entram aqui depois do teste no aparelho, e as decisões de FOV, sincronia e delegate viram ADRs próprios com esses números.

## Spike A — desempenho e delegate

- Painel mostra p50 e p95 do tempo de frame e do `detectForVideo`, em janelas de 10 s.
- Botão "Usar CPU"/"Usar GPU" recarrega com `?delegate=cpu|gpu`.
- Fallback automático para CPU se o GPU falhar ao iniciar ou devolver 3 resultados inválidos seguidos (NaN ou matriz degenerada).
- Meta: ≥ 30 fps p50 e p95 do frame ≤ 40 ms no iPhone 13.

## Spike B — FOV e eixos

- Botão "Medir FOV": junta 60 frames com rosto (pede para mexer a cabeça devagar), transforma os 468 vértices canônicos pela matriz e projeta com FOV de 40° a 90° em passos de 0,5°.
- Faz isso com a matriz lida em colunas e em linhas e fica com a ordem de menor erro.
- Erro = média, por frame, do erro médio em pixels dividido pela distância entre os cantos externos dos olhos (33 e 263).
- Meta: erro ≤ 1,5%. Se a melhor ordem for "linhas", usar `?matriz=linha` e registrar.
- Checagem visual: a malha ciano (wireframe) e os eixos (vermelho = x, verde = y, azul = z) devem colar no rosto; os pontos rosa são os landmarks 2D.

## Spike C — sincronia

- Loop por `requestVideoFrameCallback`: no mesmo callback roda a detecção, sobe o mesmo frame como textura e desenha. Fallback: `requestAnimationFrame` checando `currentTime`.
- Painel mostra a porcentagem de frames da câmera que foram processados (contados por `presentedFrames`).
- Teste: gravar a tela do iPhone fazendo "não" e "sim" rápidos e conferir quadro a quadro se a armação de teste fica atrás do rosto.

## Spike D — DP pela íris

- Botão "Medir DP": amostras com giro e inclinação ≤ 15°, olhos abertos (≥ 0,2), íris ≥ 15 px e cabeça quase parada (< 20°/s). Para em 60 amostras ou 10 s.
- Descarta 10% extremos, usa a mediana e o MAD.
- Com `?dp=62` (DP medida por óptico) o painel mostra o erro em mm.
- Fase 1: 3 pessoas com DP conhecida.

## Relatório

O botão "Relatório" copia um JSON com aparelho, versões, delegate, tempos (`performance.mark`), FPS, inferência, FOV, DP e o `Content-Type` do WASM. Esse JSON vai para `docs/test-reports/`.
