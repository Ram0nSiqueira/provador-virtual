# ADR 0011 — Fase 3: rastreamento, calibração e prévia de encaixe

Data: 17/12/2026 · Status: proposto (números do iPhone pendentes)

## O que entrou

| Peça | Arquivo | Valores iniciais |
| --- | --- | --- |
| Filtro 1€ na posição e no quatérnio (com troca de sinal e normalização) | `src/tracking/oneEuro.ts` | posição: minCutoff 1,2 Hz, beta 0,08; rotação: minCutoff 1,2 Hz, beta 0,6 |
| Rejeição de outlier | idem | salto > 8 cm ou > 25° segura a pose; 3 seguidos são aceitos com reinício |
| Máquina de estados | `src/tracking/stateMachine.ts` | 5 quadros para adquirir, 200 ms de carência, fade de 150 ms |
| Rosto parcial | `src/tracking/faceMetrics.ts` | olhos, ponte, laterais, testa ou queixo a menos de 2% da borda |
| FOV automática por sessão (ADR 0007) | `src/tracking/autoFov.ts` | 60 quadros; adota se o mínimo estiver entre 45° e 85° e for claro (erro a ±5° pelo menos 3% maior); senão 63° |
| Calibração de escala | `src/calibration/scale.ts` | `s = DP / DP_can × k`; DP_can = 63,02 mm medido no OBJ canônico |
| Coleta da íris | `src/tracking/iris.ts` + sessão | começa depois da FOV; 60 amostras ou 10 s |
| Qualidade 720p ↔ 480p (ADR 0008) | `src/quality/qualityManager.ts` | janelas de 2 s; desce com p90 > 40 ms ou < 85% dos quadros em 2 janelas; sobe com p90 < 22 ms por 10 s, no máximo 1×/min |
| Luz e tamanho do rosto | `src/camera/light.ts` | luminância 32×32 a cada 250 ms; aviso abaixo de 60 |
| Painel debug | `src/debug/` | tremor, estado, FOV, escala, assento, qualidade, números dos landmarks, gravação local |

### Níveis de escala

1. **Aproximado** (início): DP 63 mm, `k = 1` até medir.
2. **Estimado**: íris com ≥ 60 amostras, MAD ≤ 2% e DP entre 50 e 75 mm, dentro de 10 s. Senão volta para aproximado (com o `k` medido).
3. **Calibrado**: só com `?dp=` no debug (DP informada continua fora do protótipo).

A escala trava ao fim da coleta; o botão "Medir DP" refaz.

## Divergência registrada: métrica do QualityManager

A seção 15.3 fala em "p90 do tempo de frame". No iPhone o intervalo entre quadros fica preso em ~33 ms pela câmera (30 fps), mesmo com folga. Por isso a decisão usa o **tempo de trabalho** de cada quadro (detecção + filtros + render), mais a fração de quadros da câmera processados. Os limites (40 ms e 22 ms) são os da seção 15.3.

## Prévia de encaixe (adiantada da Fase 4, a pedido do dono)

- O GLB do produto entra na cena com escala `100 / s` e assentamento simplificado (`src/products/seating.ts`):
  - altura: linha dos centros das lentes 1 mm abaixo do centro dos olhos;
  - inclinação: gira até o apoio da orelha ficar 8 mm abaixo da linha dos olhos (limite ±12°);
  - profundidade: o `nose_rest` encosta no perfil do nariz da malha canônica (folga 0,5 mm);
  - abertura das hastes: o necessário para passar por fora da cabeça, limitado a 6° (manifesto). O painel avisa quando precisaria de mais.
- Oclusor de cabeça genérico: elipsoide (raios 7,2 × 9 × 9,5 cm) atrás do rosto canônico.
- Distância ao vértice calculada e mostrada no painel (faixa de sanidade 8–20 mm).

Primeiro resultado no rosto canônico com o OC-0001 provisório: vértice ≈ 13 mm, inclinação ≈ 1°, **abertura necessária ≈ 13° (acima do limite de 6°)**. A armação provisória de 140 mm é mais estreita que a cabeça canônica na altura das têmporas, então as hastes entram no rosto antes da orelha. Pode ser a largura provisória (o produto real pode ser mais largo) ou o limite de 6°, que é conservador para acetato. Para testar, `?abertura=12` muda o limite só na sessão.

Isso é prévia: o gate da Fase 4 (CA-01, CA-09) continua valendo.

## Ajustes após o 1º teste no iPhone (17/12, 11h)

Observado nas capturas do dono: encaixe frontal e de perfil bons (haste chega à orelha), mas a armação parecia cromada nas vistas de frente e de baixo, com reflexos brancos fortes nas lentes; a ponta da haste aparecia por cima da orelha.

- **Materiais:** com `scene.environment`, o Three.js ignora o `envMapIntensity` do material. Agora o produto recebe o mapa de ambiente direto no material, com intensidade 0,25 na armação (rugosidade mínima 0,3, clearcoat até 0,35) e 0,15 nas lentes (`src/render/materials.ts`). Vale também no visualizador; `?brilho=original` mostra o antigo.
- **Oclusor de orelha:** elipsoide de 1,8 × 6 × 3,2 cm logo abaixo de cada `ear_rest` (depois da abertura das hastes), para esconder a ponteira atrás da orelha. Orelhas não são rastreadas: a posição é estimada. `?orelhas=0` desliga.
