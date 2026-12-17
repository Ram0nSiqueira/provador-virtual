# ADR 0007 — FOV de 63° e novo critério de aceite do Spike B

Data: 17/12/2026 · Status: proposto (aguarda aprovação do dono)

## Contexto

Medição no iPhone 13 (iOS 18.7.1, GPU, vídeo 720×1280, 60 frames com movimento): a menor curva de erro ficou em **64°**, com a matriz lida **por colunas**. O erro mínimo foi **4,51%** da distância entre os cantos externos dos olhos, acima da meta de 1,5% da seção 11.1.

Visualmente, a malha canônica cobre o rosto de frente e com giro de ~40°.

## Análise

A meta de 1,5% compara os 478 landmarks do rosto real com a malha canônica rígida. O rosto real nunca tem a forma do canônico (boca, queixo, bochechas e expressão variam de pessoa para pessoa), então esse erro mede a diferença de formato do rosto, não a FOV. A FOV aparece na **posição do mínimo** da curva, e esse mínimo ficou a 1° dos 63° usados pela comunidade.

## Proposta

1. Fixar a FOV vertical em **63°** e a leitura da matriz **por colunas**.
2. Trocar o critério do Spike B por:
   - o mínimo da curva fica entre 61° e 65° em pelo menos 3 medições; e
   - o erro só com pontos rígidos (cantos dos olhos, ponte e dorso do nariz, testa, têmporas e sobrancelhas, `RIGID_LANDMARKS`) fica ≤ 3%.
3. Se o mínimo variar mais que isso entre medições, partir para o PnP próprio (plano B do risco R1).

## Números

| Medição | Ordem | FOV mínima | Erro (todos) | Erro (rígidos) |
| --- | --- | --- | --- | --- |
| 1 | colunas | 64° | 4,51% | — (métrica criada depois) |
