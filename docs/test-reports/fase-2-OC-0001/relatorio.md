# Fase 2 — produto OC-0001 (modelo preliminar, 17/12/2026)

Entradas: foto frontal (1097×853) e foto de ~45° (1110×850). Sem medidas, sem referência de escala.

| Checagem | Resultado | Meta | Situação |
| --- | --- | --- | --- |
| Medidas dentro da tolerância | Sem medidas reais; escala provisória (largura da frente = 140 mm) | — | provisória, marcada no manifesto |
| IoU frontal (metade usada) | 0,989 | ≥ 0,95 | passa |
| IoU frontal (outra metade, cortada na foto) | 0,914 | — | informativo |
| IoU lateral | não medido | ≥ 0,93 | sem foto lateral ortográfica |
| Tamanho do GLB | 196 KB | ≤ 1,5 MB | passa |
| Triângulos | 9.602 | ≤ 30.000 | passa |
| glTF Validator | 0 erros, 0 avisos | 0 erros | passa |
| `validate:glb` | ok | ok | passa |
| Modelagem manual | nenhuma | nenhuma | passa |
| Aprovação visual do dono | pendente | aprovado | pendente |

Medidas derivadas (PROVISÓRIAS): frente 140,8 × 41,7 mm; lente a 49,1 × b 31,8 mm; ponte d 17,9 mm; haste 145 mm.

Arquivos: `relatorio-gerador.json`, `segmentacao.png` (contorno e silhueta sobre a foto), `comparacao.png` (fotos × renders).

Visualizador: `viewer.html?sku=OC-0001`.

Decisões e limites: ADR 0010.
