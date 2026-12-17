# ADR 0003 — GitHub Pages, CSP e assets próprios

Data: 16/12/2026 · Status: aceito (aguarda aprovação do dono)

## Contexto

GitHub Pages não aceita cabeçalhos HTTP próprios (seção 6.6). Todos os assets devem sair do próprio domínio (seção 5).

## Escolha

- **Deploy:** `.github/workflows/deploy.yml` roda typecheck, lint, testes com cobertura e build a cada push; publica com `actions/upload-pages-artifact@v5` e `actions/deploy-pages@v5` só na `main`. O e2e roda num job separado e não trava o deploy.
- **CSP por meta tag, só no build.** Um plugin do Vite injeta a meta no `index.html` gerado. No `npm run dev` não há CSP, porque o Vite injeta estilos inline em desenvolvimento.
  - `script-src 'self' 'wasm-unsafe-eval'`: o MediaPipe compila WASM; o loader não usa `eval` nem `new Function` (conferido no código do pacote).
  - `connect-src 'self'`: nenhum fetch para fora (ver ADR 0004).
- **WASM:** `scripts/prepare-assets.mjs` copia `vision_wasm_internal.js` e `.wasm` do pacote npm (mesma versão) para `public/mediapipe/wasm`. No preview local o `.wasm` chegou com `application/wasm`; no Pages o painel debug mostra o `Content-Type` real.
- **Modelo:** baixado no build do CI de `storage.googleapis.com/.../face_landmarker/float16/1/face_landmarker.task` (caminho versionado). O log do build mostra o SHA-256. O arquivo não vai para o git.
- **Malha canônica:** `public/models/canonical_face_model.obj`, copiada do repositório do MediaPipe (Apache-2.0). 468 vértices, 898 triângulos, em cm.

## Consequências

- Sem `Permissions-Policy` nem COOP/COEP: não usar `SharedArrayBuffer`.
- O repositório é público no plano gratuito: nada sensível entra nele.
