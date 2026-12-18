# Fase 4 — proposta de fechamento do gate (18/12/2026)

Aparelho: iPhone 13, iOS 18.7.1, Safari. Pessoa 3 (DP de referência desconhecida). Detalhes em `fase-4-2026-12-18.md`, ADR 0013 e ADR 0014.

## Tarefas da Fase 4 (seção 17)

| Tarefa | Situação |
| --- | --- |
| Cena com vídeo de fundo, FOV, recorte e âncora | feito (Fases 1/3, FOV medida 63–64°) |
| GLB pelo manifesto, escala 100 / s | feito |
| Assentamento físico (ponte no nariz, hastes nas orelhas) | feito; vértice 11,9–12,1 mm |
| Oclusor de rosto e cabeça (+ orelhas) | feito |
| Abertura das hastes | feito, até 20° com aviso acima de 10° (ADR 0012) |
| Materiais por tier | pixel ratio 1,5 / 1; MSAA ligado; lente com reflexo PBR (ADR 0013) |
| Exposição adaptativa | feito, 0,6–1,4 (medido 0,99–1,24) |
| Espelho | feito (canvas espelhado) |
| Captura de foto | [FUTURO] pela seção 13.5, não entra |

## Critérios do gate

| Critério | Resultado | Situação |
| --- | --- | --- |
| CA-01 ponte ≤ 2 mm | P50 0,13–0,65 mm, P90 0,37–1,8 mm (escala estimada) | ✓ |
| CA-01 lentes ≤ 1,5 mm | P50 0,85 mm, P90 2,56 mm com a métrica corrigida (11:54, 699 amostras) | ✓ pela mediana; P90 acompanhar com mais pessoas |
| CA-02/03 fidelidade dimensional | depende das medidas do produto e de uma DP medida | pendente, como acordado no ADR 0012 |
| CA-05 tremor ≤ 1 px e ≤ 0,5° | 0,40–0,87 px / 0,06–0,12° com o celular na mão; 0,40–0,88 px óculos×rosto | ✓ |
| CA-06 atraso | ≤ ~1 quadro nos movimentos rápidos após o ADR 0014 | ✓ (contagem visual) |
| CA-07 FPS | 30,3 fps, frame p95 41–50 ms | ✓ FPS; p95 acima dos 40 ms (meta do aparelho intermediário), ver na Fase 6 |
| CA-11 carregamento | 1º rosto 5,3 s sem cache, 1,96–2,6 s com cache | ✓ |
| CA-09 nenhuma haste atravessando o rosto até 45° | vídeos de 11:18, 11:40 e 11:46 | ✓ |
| CA-10 perda e retomada | some e volta sem "voar"; de perto só some com o rosto maior que a tela | ✓ |
| CA-14 privacidade | só a origem do próprio site, nenhum bloqueio CSP | ✓ |

## Checklist 13.6

- [x] Hastes somem atrás da cabeça ao girar; a do lado visível aparece inteira.
- [x] Ponte apoiada no nariz, sem flutuar nem afundar (contato calculado no assentamento; visual ok nos vídeos).
- [x] Reflexos mudam com a rotação (mapa de ambiente na armação e nas lentes).
- [x] Brilho acompanha a luz (exposição adaptativa).
- [x] Sem serrilhado nas hastes (MSAA ligado).
- [x] Lente solar escurece com a cor certa. Lente incolor: não há produto com lente incolor ainda.

## Pendências que seguem adiante

- Fidelidade dimensional (18.4): medidas físicas do OC-0001 e DP medida por óptico.
- Hastes do OC-0001 provisórias: a ponteira aparece um pouco atrás da orelha em giros grandes.
- Atraso medido só por contagem visual; medir com gravação de tela quadro a quadro na Fase 6.
