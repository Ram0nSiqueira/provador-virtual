# Fase 5 — roteiro do gate

Link (sem painel de depuração): https://ram0nsiqueira.github.io/provador-virtual/

## 1. Requisitos no celular do dono (marcar ✓ ou ✗)

| RF | O que fazer | Esperado |
| --- | --- | --- |
| RF-03 | Abrir o link | Aviso com 3 itens e "Saiba mais" antes de o navegador pedir a câmera |
| RF-04 | Negar a câmera no pedido do navegador | "Sem acesso à câmera" + passo a passo + "Tentar de novo" |
| RF-05 | Entrar com o rosto na câmera | Contorno some em menos de meio segundo |
| RF-10 | Tampar a câmera com a mão 1 s | Óculos some e volta no lugar |
| RF-11 | Esperar a medição | Selo "Tamanho aproximado" → "Tamanho estimado"; nunca "tamanho real" |
| RF-13 | Afastar até ~1 m / aproximar até ~20 cm / ir para o canto da tela / chamar outra pessoa para o quadro / apagar a luz | "Aproxime…", "Afaste…", "Centralize…", "Deixe só um rosto…", "Ambiente escuro…" |
| — | Tocar em "Cancelar" durante a medição | Fica "Tamanho aproximado" |
| RF-14 | Tocar em "Permitir câmera" | "Preparando o provador… %" sem tela vazia |
| RF-15 | Tocar no ✕ | Volta ao aviso e o ponto verde da câmera apaga |
| RF-18 | — | Nada cobrindo o rosto (no iPhone não existe tela cheia de verdade) |
| RF-19 | Abrir o link dentro do Instagram ou WhatsApp | Funciona ou pede para abrir no Safari |
| RF-20 | Ir para outro app 40 s e voltar | "Câmera pausada" + "Continuar" |

Depois, com `?debug=1`: anotar a "IA" p50 do painel (antes era 24–26 ms) para conferir o custo de procurar 2 rostos.

## 2. Usabilidade com 5 pessoas (gate: 4 de 5)

Não explique nada. Entregue o celular com o link aberto e diga só: "Experimente esse óculos".

| Pessoa | Conseguiu sem ajuda? | Tempo até o óculos aparecer (s) | O que entendeu por "Tamanho estimado"? | Entendeu? |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |

Meta: 4 de 5 sem ajuda em menos de 30 s, e 4 de 5 entendem que o tamanho é uma estimativa e não a medida exata. Anote também qualquer dúvida ou travada.
