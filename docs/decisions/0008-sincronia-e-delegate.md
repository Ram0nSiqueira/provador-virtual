# ADR 0008 — Sincronia e delegate do MediaPipe no iPhone 13

Data: 17/12/2026 · Status: aceito com melhorias pelo dono em 17/12/2026

## Sincronia (Spike C)

Gravação de tela de 9,5 s (60 fps) com "não" e "sim" rápidos, GPU, 720p. Nos quadros analisados, a armação de teste fica sobre os olhos em todos, inclusive com borrão de movimento e giro de ~45°. O dono também avaliou como "colado". Nenhum atraso visível entre rosto e óculos.

Decisão: manter o loop por `requestVideoFrameCallback` com detecção, upload da textura e render no mesmo callback. A cópia única do frame (plano B do R4) não é necessária.

## Delegate e resolução (Spike A)

| Sessão | Delegate | Vídeo | FPS p50 | Frame p95 | Inferência p50/p95 | Processados |
| --- | --- | --- | --- | --- | --- | --- |
| 16/12 noite | GPU | 720×1280 | 28,6–29,4 | 60 ms | 29 / 32 ms | 93% |
| 16/12 noite | CPU | 720×1280 | 29,4 | 36–43 ms | 29 / 32 ms | 97% |
| 16/12 noite | GPU | 480×640 | 30,3 | 35–36 ms | 27 / 31 ms | 98% |
| 17/12 manhã | GPU | 720×1280 | 29,4–30,3 | 40–43 ms | 26 / 30–31 ms | 99,3–99,9% |

Leitura: a câmera entrega 30 fps e limita o FPS. GPU e CPU têm a mesma inferência (~26–29 ms); o pico de GPU da noite não se repetiu de manhã. Com cache, a IA carregou em 1,7 s e o primeiro rosto saiu em 2,1 s (meta ≤ 2,5 s).

Decisão:

- Delegate **GPU** por padrão, com o fallback automático para CPU que já existe.
- Tier médio (1280×720) no iPhone 13; o `QualityManager` da Fase 3 desce para 640×480 se o p90 passar de 40 ms.
- A meta de inferência de 18 ms (seção 15.1) não se aplica ao iPhone 13: ali o orçamento cabe porque o resto do frame leva ~5 ms. Revisar a meta para o Android intermediário quando houver aparelho.

## Decisão do dono (17/12/2026)

Aprovado com melhorias, que entram no `QualityManager` da Fase 3:

- GPU sempre que disponível e compatível, com o fallback para CPU que já existe.
- Captura começa em 720p, com monitoramento contínuo de FPS, tempo de frame e estabilidade do rastreamento.
- Queda significativa de FPS, lentidão ou instabilidade → reduzir para 640×480 automaticamente.
- Quando o desempenho voltar, **subir de novo** para 720p (com histerese, para não ficar trocando: seção 15.3 — descer com p90 > 40 ms em duas janelas de 2 s; subir com p90 < 22 ms por 10 s, no máximo uma vez por minuto).
- A troca deve preservar a precisão do rastreamento, a posição 3D e a estabilidade do óculos: troca com fade, reinício dos filtros e recálculo do recorte; a escala `s` calibrada não muda com a resolução.
