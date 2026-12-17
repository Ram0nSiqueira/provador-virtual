# ADR 0006 — Vídeo de fundo com `VideoTexture`

Data: 16/12/2026 · Status: aceito

## Contexto

No primeiro teste no iPhone 13 (iOS 18.7.1, Safari 18.7), o rastreamento funcionou, mas o fundo ficou preto: o vídeo não aparecia no canvas.

A primeira versão usava `THREE.Texture` comum com `SRGBColorSpace`. No WebGL2, o Three.js aloca essa textura com `texStorage2D` em formato `SRGB8_ALPHA8`, e o Safari não envia frames de vídeo para esse formato. Para `VideoTexture`, o Three.js usa RGBA8 sem `texStorage` e faz a conversão sRGB no shader.

## Escolha

Usar `THREE.VideoTexture`. O renderer continua desenhando no mesmo callback de `requestVideoFrameCallback` da detecção, então o frame enviado é o mesmo que o MediaPipe usou.

## Observação

O aparelho de referência roda iOS 18.7.1, e não o iOS 26 citado no prompt. WebGPU fica fora de qualquer forma (seção 6.3).
