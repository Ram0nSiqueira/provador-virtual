import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'public/mediapipe', 'node_modules', 'playwright-report', 'test-results', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['src/tracking/**/*.ts', 'src/calibration/**/*.ts', 'src/core/**/*.ts', 'src/camera/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['three', 'three/*', '**/render/**', '**/ui/**'] }],
    },
  },
  {
    files: ['src/render/**/*.ts', 'src/ui/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@mediapipe/*', '**/tracking/**'] }],
    },
  },
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['three', 'three/*', '@mediapipe/*', '**/camera/**', '**/tracking/**', '**/render/**', '**/ui/**', '**/debug/**', '**/spike/**'] }],
    },
  },
);
