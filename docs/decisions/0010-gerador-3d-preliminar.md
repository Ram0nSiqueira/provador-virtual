# ADR 0010 — Gerador 3D e modelo preliminar do produto 1

Data: 17/12/2026 · Status: aceito pelo dono em 17/12/2026 para testes de RA (fidelidade física não declarada)

## Contexto

O dono enviou só duas fotos do produto 1: uma frontal e uma em perspectiva de ~45°. Não há medidas físicas, régua, cartão de referência, marcação da haste, vista lateral ortográfica nem vista superior. Decisão do dono (17/12): seguir com a Fase 2 usando só essas fotos, sem inventar medidas reais, marcando tudo que é provisório e sem bloquear o resto do projeto.

## Escolhas

### Implementação

- Gerador em TypeScript, rodando em Node como linha de comando (`npm run generate`), em `tools/generator/`.
- **Segmentação sem OpenCV.** A foto tem fundo claro liso, armação preta e lentes cinza-azuladas; limiares de luminância, fechamento morfológico, componentes conexos e casco convexo resolvem. Isso evita uma dependência pesada (OpenCV.js) e roda igual em Node e no navegador. Se fotos futuras tiverem fundo ruim, reavaliar.
- Geometria com o próprio Three.js (`ExtrudeGeometry`, malha polar nas lentes, `toCreasedNormals`) e exportação com `@gltf-transform/core`. O `GLTFExporter` depende de APIs de navegador.
- Novas dependências **só de desenvolvimento**: `@gltf-transform/core` e `extensions` 4.5.1, `jpeg-js` 0.4.4, `pngjs` 7.0.0, `tsx` 4.23.16, `gltf-validator` 2.0.0-dev.3.10. Nenhuma entra no bundle do site.

### O que vem da foto (fidelidade visual)

- Contorno da frente, formato das lentes, ponte, abertura do nariz e altura das ponteiras.
- Proporções entre essas partes.
- Cor da armação e tom da lente (mediana dos pixels).

### O que é provisório (precisão dimensional)

| Item | Valor | Por quê |
| --- | --- | --- |
| Largura da frente | 140 mm | Âncora de escala. Sem referência na foto, a escala inteira depende dela. Valor típico de armação média feminina. |
| Espessura da frente | 6,5 mm | Estimada na foto de 45° |
| Curvatura frontal (wrap) | 6° | Típica |
| Curva-base das lentes | 4 | Típica |
| Comprimento da haste | 145 mm | Típico |
| Altura da haste | 19 → 13 → 6 mm | Altura da ponteira na foto frontal e forma vista na foto de 45° |
| Espessura da haste | 5 mm | Estimada |
| Dobra da ponteira | 25°, começando a 70% da haste | Típica |
| Pantoscópico | 8° | Típico |
| Transmitância da lente | 10% | Estimada pela cor da lente sobre o fundo (categoria 3) |

As medidas derivadas (a ≈ 49 mm, b ≈ 32 mm, d ≈ 18 mm) só valem como proporção da foto vezes a âncora de 140 mm.

### Limites conhecidos desta versão

- A ponta direita da armação está cortada na foto: o contorno usa a metade esquerda espelhada.
- A foto frontal tem perspectiva (câmera um pouco acima). O IoU frontal mede fidelidade à foto, não ao objeto.
- O relevo facetado das hastes e os chanfros da frente vistos na foto de 45° não foram modelados.
- Sem IoU lateral: não existe foto lateral ortográfica.
- **As duas fotos podem ser de modelos diferentes.** O formato das lentes na foto de 45° (mais alto e octogonal) não bate bem com o gatinho da frontal. O modelo segue a foto frontal; a haste larga segue a foto de 45°. O dono precisa confirmar.

## Como calibrar depois, sem refazer nada

Tudo que é provisório é parâmetro de linha de comando:

```bash
npm run generate -- --front=frente.jpg --side=lado.jpg --sku=OC-0001 --frontWidthMm=138 --templeLengthMm=140 --frontThicknessMm=5.5
```

Com as medidas reais: preencher o manifesto com `dimensionsSource: "measured"`, rodar o gerador de novo com os valores medidos e conferir com `npm run validate:glb`. Nenhum código muda.

## Validação

- `validate:glb`: medidas do GLB contra o manifesto (todas dentro da tolerância), nós obrigatórios, 9.602 triângulos (limite 30 mil), 196 KB (limite 1,5 MB), sem texturas, glTF Validator sem erros nem avisos.
- IoU frontal (silhueta 3D projetada × foto): 0,989 na metade usada e 0,914 na outra metade, que está cortada na borda e tem perspectiva. Meta ≥ 0,95.

## Decisão do dono (17/12/2026)

- A foto frontal continua como referência principal da frente, das lentes e da ponte.
- A foto de 45° serve **provisoriamente** de referência para as hastes, mesmo sem confirmar que é o mesmo modelo.
- A geometria das hastes fica marcada como provisória no manifesto (`provisionalGeometry.temples`) e pode ser trocada só mudando parâmetros.
- Objetivo desta etapa: validar a tecnologia e o comportamento do óculos no rosto, não declarar fidelidade física.
- A Fase 3 começa em paralelo.
