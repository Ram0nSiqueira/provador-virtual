# Como cadastrar um óculos novo

1. Separe as fotos (protocolo da seção 9.3 do prompt mestre). Mínimo: frontal com hastes abertas e fundo liso. Melhor ainda com uma régua ou um cartão no mesmo plano.
2. Gere o modelo:

   ```bash
   npm run generate -- --front=caminho/frente.jpg --side=caminho/lado.jpg --sku=OC-0002 "--name=Nome do óculos"
   ```

   Parâmetros opcionais (todos em mm ou graus): `--frontWidthMm`, `--frontThicknessMm`, `--wrapAngleDeg`, `--lensBaseCurve`, `--templeLengthMm`, `--templeThicknessMm`, `--templeMidHeightMm`, `--templeTipHeightMm`, `--templeBendDeg`, `--pantoscopicDeg`.

3. O gerador cria `public/products/<sku>/` (`model.glb`, `manifest.json`, `images/`) e `docs/test-reports/fase-2-<sku>/` (relatório e imagem da segmentação).
4. Ponha o SKU em `public/products/index.json`.
5. Rode `npm run validate:glb`.
6. Abra `viewer.html?sku=<sku>` e compare com as fotos (botão "Foto" sobrepõe a frontal).

## Medidas

- Sem medidas, o manifesto sai com `dimensionsSource: "provisional"` e a lista `provisionalFields`.
- Com as medidas reais: rode o gerador com elas, troque para `"measured"` e preencha `dimensionsMm`. O `validate:glb` confere o GLB contra o manifesto.
