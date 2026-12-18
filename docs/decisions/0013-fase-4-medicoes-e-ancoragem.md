# ADR 0013 — Fase 4: medições de encaixe, âncora por pontos, exposição e tiers

Data: 18/12/2026 · Status: aceito, com a âncora `matriz` como padrão

## Contexto

Gate da Fase 3 aprovado pelo dono em 18/12, com a validação da DP em mm pendente (ADR 0012). Prioridade do dono: encaixe e estabilidade do óculos. No teste da pessoa 3 (celular na mão) o tremor deu 1,64 px720, mas a métrica da Fase 3 mede a posição do óculos na tela: quando a mão mexe o celular, o rosto também se move na tela e isso entra como "tremor". Ela só vale com o celular apoiado.

## Decisões

1. **Tremor relativo (óculos × rosto).** Nova métrica: desvio-padrão, em px720, da diferença entre o centróide projetado de 6 pontos rígidos (cantos dos olhos 33/133/362/263 e ponte 168/6) e o mesmo centróide medido nos landmarks do frame. É o que o olho percebe como o óculos "dançando" no rosto e funciona com o celular na mão. Uma amostra por segundo; o relatório traz a mediana da sessão. A métrica antiga continua, rotulada "celular apoiado" (CA-05).
2. **Alinhamento frontal (CA-01).** Com o rosto de frente (giro ≤ 5°, inclinação ≤ 10°):
   - Ponte: distância perpendicular entre o `nose_rest` projetado e a linha 168→6 do nariz. A posição ao longo do nariz depende do modelo do óculos e não entra no erro.
   - Lentes: diferença entre esquerda e direita da distância horizontal centro da lente → pupila (468/473).
   - Pixels viram mm pela DP em uso. Com DP desconhecida, o mm está na escala estimada e o relatório diz qual (`alinhamento.escala`). Meta da seção 19: ponte ≤ 2 mm, lentes ≤ 1,5 mm.
3. **Âncora por pontos (experimento A/B).** Modo `pontos`: depois do filtro de pose, a translação lateral da matriz é corrigida para o centróide projetado coincidir com o centróide dos landmarks, filtrado por um filtro 1€ 2D (minCutoff 1,0, beta 0,005 por px/s). A profundidade e a rotação continuam da matriz. O padrão segue `matriz`; o botão "Trocar âncora" alterna na hora e o relatório traz o tremor dos dois modos separados. O padrão só muda com os números do aparelho.
4. **Exposição adaptativa (13.4).** Exposição do tone mapping = luminância do rosto ÷ 110, limitada a 0,6–1,4, suavizada com constante de 1 s. Só afeta o óculos (o vídeo não passa por tone mapping). `?exposicao=0` desliga para comparar. 110 é valor inicial e pode mudar com o teste visual.
5. **Pixel ratio por tier (15.2).** Médio 1,5, baixo 1 (antes era 2 fixo). O MSAA continua ligado nos dois tiers: no WebGL ele só é escolhido na criação do contexto, e recriar o contexto no meio da sessão custaria um piscar e recarregar tudo. Lentes no tier médio: transparência + reflexo PBR (que já tem Fresnel); transmission fica para um tier alto, se for criado.

6. **Comparação automática das âncoras.** Botão "Comparar âncoras (30 s)": 15 s em `matriz`, 15 s em `pontos`, mostra os dois tremores na tela e grava em `fase4.comparacaoAncora` no relatório. Depois volta para a âncora padrão.
7. **Aviso de armação estreita com escala aproximada.** A regra do dono (aviso acima de 10°) continua igual. Enquanto a escala ainda é "aproximado" (DP padrão), o aviso ganha o complemento "(escala aproximada, aguardando medição)", porque no teste de 18/12 ~5% de escala mudou ~5° de abertura.

## Pendente (não decidido aqui)

- Captura de foto continua [FUTURO] (13.5).
- Sombra de contato só com aprovação visual.
- Fidelidade dimensional (18.4) depende das medidas do produto e de uma DP medida (ADR 0012).

## Resultado da comparação (18/12, iPhone 13, celular na mão, 14 s por modo)

| Âncora | Tremor óculos×rosto (mediana) |
| --- | --- |
| matriz | 0,26 px720 |
| pontos | 0,23 px720 |

A diferença (0,03 px) é bem menor que um pixel e não aparece a olho. Os dois modos ficam muito abaixo de 1 px. O padrão continua `matriz`: é o que foi validado na Fase 3, tem menos peças, e o filtro 2D do modo `pontos` ainda não foi testado em movimento rápido. O modo `pontos` continua disponível (`?ancora=pontos` e botão) para o protocolo de movimentos.
