# Provador virtual de óculos (AR, web mobile)

Óculos 3D sobre o rosto pela câmera frontal do celular, direto no navegador. Todo o processamento facial roda no aparelho; nada é enviado.

**Fase atual: 2 — modelo 3D preliminar do produto 1** (medidas provisórias). A página de prova ainda usa a armação de teste da Fase 1; o modelo do produto entra na Fase 4.

Site: https://ram0nsiqueira.github.io/provador-virtual/
Modo de teste: https://ram0nsiqueira.github.io/provador-virtual/?debug=1
Modelo 3D: https://ram0nsiqueira.github.io/provador-virtual/viewer.html?sku=OC-0001

## Rodar no computador

Precisa do Node 22.

```bash
npm install
npm run dev
```

Abra `http://localhost:5173/provador-virtual/`. O `npm run dev` copia o WASM do MediaPipe e baixa o modelo `face_landmarker.task` na primeira vez (fica em `public/models/`, fora do git).

## Testar no celular

A câmera só abre em HTTPS. O caminho combinado é o GitHub Pages: cada push na `main` publica sozinho, e você abre o link acima no iPhone.

## Publicar (configuração única)

1. No GitHub: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
2. Marque **Enforce HTTPS**.
3. Faça push na `main`. A aba **Actions** mostra o workflow "CI e deploy"; quando ficar verde, o site está no ar.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor local |
| `npm run build` | Gera `dist/` (com CSP) |
| `npm run preview` | Serve o `dist/` |
| `npm run typecheck` | TypeScript strict |
| `npm run lint` | ESLint, incluindo os limites entre módulos |
| `npm run test` | Testes unitários (Vitest) |
| `npm run test:e2e` | Testes no Chrome com câmera falsa (Playwright) |
| `npm run generate -- --front=... --sku=...` | Gera GLB e manifesto a partir das fotos (ver `docs/ADDING_PRODUCT.md`) |
| `npm run validate:glb` | Confere cada GLB contra o manifesto e o glTF Validator |

## Parâmetros de teste (só no debug)

| Parâmetro | Efeito |
| --- | --- |
| `?debug=1` | Painel, malha, eixos e landmarks |
| `&delegate=cpu` | Força o MediaPipe na CPU |
| `&matriz=linha` | Lê a matriz do MediaPipe por linhas |
| `&fov=60` | FOV inicial da câmera 3D |
| `&res=640` | Pede a câmera em 640×480 (padrão 1280×720) |
| `&dp=62` | DP conhecida, para medir o erro da íris |

## Estrutura

```text
src/
  config/      configuração central
  core/        tipos, estatística, matrizes (funções puras)
  camera/      getUserMedia e erros
  tracking/    MediaPipe, métricas do rosto, ajuste de FOV, DP pela íris
  render/      cena Three.js (vídeo como textura, oclusor, armação de teste)
  ui/          telas e mensagens em pt-BR
  debug/       painel de medição
  spike/       sessão da Fase 1 (liga tudo)
docs/decisions ADRs
docs/test-reports  relatórios dos gates
```

## Créditos

`public/models/canonical_face_model.obj` vem do [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache-2.0).
