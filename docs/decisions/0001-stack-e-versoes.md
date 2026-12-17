# ADR 0001 — Stack e versões fixas

Data: 16/12/2026 · Status: aceito (aguarda aprovação do dono)

## Contexto

O prompt mestre (seções 6 e 7) decide MediaPipe Face Landmarker + Three.js (WebGLRenderer) + Vite + TypeScript strict, com versões exatas.

## Escolha

| Pacote | Versão | Observação |
| --- | --- | --- |
| `@mediapipe/tasks-vision` | 1.4.0 | `latest` no npm em 16/12/2026 |
| `three` | 0.187.0 | `NeutralToneMapping` e `RoomEnvironment` existem nesta versão |
| `vite` | 8.4.4 | |
| `typescript` | 6.0.3 | ver divergência 1 |
| `vitest` / `@vitest/coverage-v8` | 5.1.2 | |
| `@playwright/test` | 1.66.0 | |
| `eslint` / `typescript-eslint` | 10.17.0 / 8.76.0 | |

Versões ficam sem `^` no `package.json` e travadas no `package-lock.json`.

## Divergências registradas

1. **TypeScript 7 não foi usado.** O `latest` é 7.0.2 (port nativo), mas o `typescript-eslint` 8.76.0 só aceita `>=4.8.4 <6.1.0`. Fiquei no 6.0.3, o mais novo suportado.
2. **API do MediaPipe 1.x.** `FilesetResolver.forVisionTasks(basePath, useModule)` e as opções do Face Landmarker são as mesmas da seção 10.1. A matriz vem como `{ rows, columns, data }`; a ordem de `data` (linhas ou colunas) não está documentada no `.d.ts`, por isso o Spike B testa as duas.
3. **Cobertura de ramos.** A meta de 80% vale para linhas, funções e instruções. Ramos ficam em 70%, porque `noUncheckedIndexedAccess` obriga fallbacks `?? 0` que nunca executam. Linhas estão em 100%.

## Consequências

- Atualizar qualquer uma dessas versões exige rodar `npm run test`, `npm run test:e2e` e o protocolo da Fase 1 de novo.
- Os limites entre módulos (seção 5) são checados pelo ESLint (`no-restricted-imports`): `tracking`/`core`/`camera` não importam Three.js; `render`/`ui` não importam MediaPipe.
