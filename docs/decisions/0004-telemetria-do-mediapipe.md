# ADR 0004 — Telemetria embutida no MediaPipe 1.x

Data: 16/12/2026 · Status: proposto (aguarda aprovação do dono)

## Contexto

Ao revisar o `@mediapipe/tasks-vision` 1.4.0, encontrei um registrador de uso que, a cada 60 s, faz `POST` para `https://odml.pa.googleapis.com/v1/log` (protobuf com tipo de tarefa, modo de execução e contadores de desempenho, com uma chave de API tirada do WASM). Não há imagem nem landmark nesse pacote, mas é uma requisição a terceiros durante a prova, e o projeto pede zero requisições externas (seções 5, 7 e 16). A versão 0.10.14 não tem esse código; a 1.0.0 já tem. Não achei opção pública para desligar.

## Opções

1. Bloquear pela CSP (`connect-src 'self'`). Quando o envio falha, o próprio registrador para o intervalo e não tenta de novo.
2. Voltar para a linha 0.10.x, sem esse código, mas mais antiga.
3. Alterar o bundle do pacote (patch). Frágil e difícil de manter.

## Escolha

Opção 1. A CSP já exige `connect-src 'self'` por outros motivos, então o bloqueio vem de graça. O console mostra um erro de CSP uma vez por sessão; é esperado.

## Verificação (gate da Fase 1)

No iPhone, com o Web Inspector do Safari no Mac (ou o DevTools remoto no Android), abrir a aba de rede durante 2 minutos de prova: não pode haver nenhuma requisição concluída para fora de `ram0nsiqueira.github.io`. Se aparecer, trocar para a opção 2.
