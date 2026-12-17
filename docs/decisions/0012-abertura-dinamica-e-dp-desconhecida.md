# ADR 0012 — Abertura dinâmica das hastes e DP de referência desconhecida

Data: 17/12/2026 · Status: aceito pelo dono

## Abertura das hastes

Contexto: com limite fixo de 6° (seção 11.3), quando a cabeça é mais larga que a armação a haste atravessa o oclusor de cabeça e aparece "cortada" (teste da pessoa 1, abertura necessária de 16°).

Decisão do dono:

- Abertura dinâmica de até **20°**, calculada pelo assentamento para a haste passar por fora da cabeça.
- Até **10°**: ajuste normal.
- De 10° a 20°: o painel mostra **"armação possivelmente estreita para este rosto"**.
- Acima de 20°: fica em 20° e o painel avisa que o limite foi atingido.
- A abertura é só rotação na dobradiça: a geometria e as medidas do produto não mudam, e o aviso não é escondido.

Implementação: `config.seating.maxSplayDeg = 20`, `warnSplayDeg = 10`; manifesto `fit.templeSpreadMaxDeg = 20`, `fit.templeSpreadWarnDeg = 10`; `SeatingResult.narrowFrameWarning`. `?abertura=` continua sobrescrevendo o limite para testes.

## DP de referência

Decisão do dono:

- Nenhuma DP será inventada ou estimada como referência. Sem medida física confirmada, a DP de referência fica registrada como **desconhecida** (relatório: `dpReferencia.status = "desconhecida"`).
- O teste da pessoa 1 usou `dp=62` só como exemplo: o erro de −6,6 mm daquele relatório **não vale** como medida de erro.
- A validação do erro absoluto em mm (ADR 0009, seção 12.6) fica pendente até haver medidas físicas.
- O desenvolvimento segue com o rastreamento e a posição relativa dos olhos; a escala continua "estimada" pela íris quando a coleta é confiável.

## Observação registrada (sem conclusão)

Medições da íris até agora: dono 58,2 e 58,4 mm (duas sessões); pessoa 1 55,4 mm. As duas pessoas ficaram abaixo da média adulta (~63 mm). Isso pode ser variação individual ou um viés do método; só as medidas físicas vão dizer. Não aplicar correção antes disso.
