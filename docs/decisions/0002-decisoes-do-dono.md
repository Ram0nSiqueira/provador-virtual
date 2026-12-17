# ADR 0002 — Decisões do dono (16/12/2026)

Data: 16/12/2026 · Status: aceito

Registro das respostas do Apêndice E do prompt mestre.

| Tema | Decisão | Efeito |
| --- | --- | --- |
| Site | prixy.com.br (catálogo); ligação estudada na Fase 7 | Página de testes independente |
| Hospedagem | GitHub Pages da conta Ram0nSiqueira, repositório `provador-virtual` | `base: '/provador-virtual/'` no Vite |
| Aparelho | iPhone 13 primeiro; Android obrigatório | iPhone 13 é a referência da Fase 1 |
| Fotos | Enviadas quando a IA pedir | Marca [PEDIR FOTOS] |
| Medidas | Não existem no 1º teste | Escala provisória (seção 9.8) |
| 3D | Gerador automático a partir das fotos | Fase 2 constrói o gerador |
| Ajuste no rosto | Assentamento físico, sem altura fixa | Seção 11.3 |
| DP | Não será pedida | Só íris; `?dp=` apenas no debug |
| Escopo | Só câmera + AR, sem marca | Página abre direto no aviso |
| Analytics | Nenhum na 1ª fase | Nenhum script de terceiros |
| SDK comercial | Sem orçamento | Construir |
| Jurídico | Depois | Bloqueia só o lançamento público |

## Divergência: nome do repositório

O prompt mostra a pasta `provador-oculos/`, mas o repositório que já existe é `Ram0nSiqueira/provador-virtual`. Usei o existente. O protótipo 2D antigo (imagem PNG colada no rosto) saiu da branch principal; continua no histórico do git (commit `39eb1f9`).
