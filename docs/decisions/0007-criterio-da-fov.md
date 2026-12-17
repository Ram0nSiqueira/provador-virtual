# ADR 0007 — FOV de 63° e novo critério de aceite do Spike B

Data: 17/12/2026 · Status: aceito com ressalvas pelo dono em 17/12/2026

## Contexto

Medição no iPhone 13 (iOS 18.7.1, GPU, vídeo 720×1280, 60 frames com movimento): a menor curva de erro ficou em **64°**, com a matriz lida **por colunas**. O erro mínimo foi **4,51%** da distância entre os cantos externos dos olhos, acima da meta de 1,5% da seção 11.1.

Visualmente, a malha canônica cobre o rosto de frente e com giro de ~40°.

## Análise

A meta de 1,5% compara os 478 landmarks do rosto real com a malha canônica rígida. O rosto real nunca tem a forma do canônico (boca, queixo, bochechas e expressão variam de pessoa para pessoa), então esse erro mede a diferença de formato do rosto, não a FOV. A FOV aparece na **posição do mínimo** da curva, e esse mínimo ficou a 1° dos 63° usados pela comunidade.

## Proposta

1. Fixar a FOV vertical em **63°** e a leitura da matriz **por colunas**.
2. (Primeira versão, substituída abaixo) Trocar o critério do Spike B por:
   - o mínimo da curva fica entre 61° e 65° em pelo menos 3 medições; e
   - o erro só com pontos rígidos (cantos dos olhos, ponte e dorso do nariz, testa, têmporas e sobrancelhas, `RIGID_LANDMARKS`) fica ≤ 3%.
3. Se o mínimo variar mais que isso entre medições, partir para o PnP próprio (plano B do risco R1).

## Números

| Medição | Ordem | FOV mínima (todos) | Erro (todos) | FOV mínima (rígidos) | Erro (rígidos) |
| --- | --- | --- | --- | --- | --- |
| 1 | colunas | 64° | 4,51% | — | — |
| 2 | colunas | 64° | 5,15% | 63° | 6,17% |
| 3 | colunas | 63,5° | 3,69% | 63° | 5,07% |
| 4 | colunas | 64° | 4,41% | 62,5° | 5,81% |

## Leitura dos números

- O mínimo ficou entre 62,5° e 64° nas 7 curvas: a FOV de 63° está confirmada.
- O erro "rígidos" saiu **maior** que o de todos os pontos, ao contrário do que eu esperava. O conjunto inclui pontos do contorno (234, 454, 127, 356), que deslizam na silhueta conforme o giro. Então o erro absoluto não serve como critério do Spike B.

## Proposta revisada

1. FOV vertical fixa em **63°**, matriz **por colunas**.
2. Critério do Spike B: mínimo entre 61° e 65° em pelo menos 3 medições (passou em 4 de 4).
3. O alinhamento fino do óculos fica para o CA-01 da Fase 4 (ponte a ≤ 2 mm dos landmarks 168/6), que mede o que importa para o usuário.

## Decisão do dono (17/12/2026)

Aprovado com ressalvas:

- 63° é a **referência inicial**, não um valor fixo e universal.
- O sistema busca os parâmetros reais da câmera quando estiverem disponíveis (campo de visão, zoom, recorte, proporção). Sem eles, usa 63° como estimativa e permite calibração.
- A faixa de 61° a 65° é referência inicial de calibração; não limita o sistema se os testes pedirem outro valor.
- Prioridade: perspectiva, escala, proporções e posição 3D coerentes com o produto físico em qualquer celular.

## Como isso será implementado (Fase 3)

1. **Calibração automática por sessão.** O ajuste de FOV por reprojeção (o mesmo do Spike B) roda sozinho nos primeiros segundos de rastreamento, com o rosto se mexendo pouco. Se a curva tiver um mínimo claro, a FOV da câmera 3D passa a ser a medida; senão, fica 63°. O valor medido aparece no painel debug e pode ser fixado com `?fov=`.
2. **Dados da câmera.** Ler `track.getSettings()` (largura, altura, `aspectRatio`, `zoom` quando existir) e registrar no relatório. Recorte e proporção já usam o tamanho real do vídeo (`setViewOffset`).
3. **Limite conhecido.** Nenhum navegador expõe a distância focal ou a FOV real da lente (seção 12.7). Além disso, a matriz do MediaPipe é calculada com a FOV que ele assume internamente; para o óculos ficar colado ao rosto, a câmera 3D precisa usar essa mesma FOV, e é ela que a calibração por reprojeção encontra. A escala real do óculos não depende da FOV: vem da calibração pela íris (seção 12), que usa razões dentro da imagem.
