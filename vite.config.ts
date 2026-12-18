import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: mediastream:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function cspNoBuild(): Plugin {
  return {
    name: 'csp-no-build',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
    },
  };
}

export default defineConfig({
  base: '/provador-virtual/',
  plugins: [cspNoBuild()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        viewer: resolve(import.meta.dirname, 'viewer.html'),
      },
    },
  },
  server: {
    host: true,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'src/core/**/*.ts',
        'src/tracking/fovFit.ts',
        'src/tracking/iris.ts',
        'src/tracking/faceMetrics.ts',
        'src/tracking/oneEuro.ts',
        'src/tracking/stateMachine.ts',
        'src/tracking/autoFov.ts',
        'src/tracking/alignment.ts',
        'src/calibration/**/*.ts',
        'src/quality/**/*.ts',
        'src/products/**/*.ts',
        'tools/generator/raster.ts',
        'tools/generator/params.ts',
      ],
      exclude: ['src/core/types.ts'],
      thresholds: { lines: 80, functions: 80, statements: 80, branches: 70 },
    },
  },
});
