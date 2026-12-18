# ADR 0015 — Fase 5: estados, orientações e acessibilidade da interface

Data: 18/12/2026 · Status: proposto (aguardando teste no iPhone e com 5 pessoas)

## Decisões

1. **Pré-permissão (RF-03).** Além dos três itens, um "Saiba mais" nativo (`<details>`) explica: câmera só com a tela aberta, análise no próprio celular, nada enviado nem guardado, tamanho é estimativa, fechar desliga a câmera. Texto não é política de privacidade (seção 16.2 pede revisão jurídica antes do lançamento).
2. **Orientações (RF-13).** Uma mensagem por vez, na ordem: só um rosto → centralize (rosto parcial ou centro do rosto a mais de 22% do centro da tela) → aproxime (distância entre cantos dos olhos < 16% da largura do vídeo, ~80 cm) → afaste (> 60%, ~22 cm) → luz fraca → medindo. A mensagem só troca depois de 600 ms na mesma condição, para não piscar.
3. **"Um rosto só".** O Face Landmarker passa a procurar até 2 rostos e o óculos vai no maior. Custo: com 2 rostos configurados o detector pode rodar com mais frequência. Se a inferência p50 subir mais de ~3 ms no iPhone (referência: 24–26 ms), volta para 1 e a mensagem sai do MVP.
4. **Calibração cancelável.** Botão "Cancelar" durante "Olhe para a câmera e fique parado": termina a medição, fica em "Tamanho aproximado".
5. **Leitor de tela (14.4).** Região `aria-live` oculta anuncia "Rosto detectado. Óculos posicionado.", "Rosto perdido…" e "Tamanho estimado pela câmera.". Foco vai para a ação principal de cada tela (Permitir câmera, Fechar, ação do erro). Canvas com `role="img"`.
6. **Erros (14.2).** Câmera negada: passo a passo do iPhone ("aA" > Ajustes do Site > Câmera) e do Android (ícone ao lado do endereço > Permissões > Câmera). Sem câmera: "Voltar". Restrição não atendida duas vezes: mensagem genérica. Sem WebGL2: "Ver fotos do produto" mostra as fotos do manifesto.
7. **Layout (14.3).** Fade de 250 ms ao abrir a câmera (desligado com `prefers-reduced-motion`); aviso "Gire o celular para a vertical" em paisagem; tela cheia pedida no toque onde a API existe (Android), saída ao fechar.
8. **Tier lembrado (15.3).** O último tier vai para `localStorage` (`provador:tier`, sem dado pessoal). Aparelho com ≤ 2 núcleos começa no baixo.
9. **Acessibilidade no CI.** axe (WCAG 2.0/2.1/2.2 A e AA) nas telas de aviso, erro, fotos do produto e prova; falha o CI se houver violação crítica ou séria.
