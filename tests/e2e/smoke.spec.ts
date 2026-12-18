import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { semViolacoesGraves } from './axe';

const temModelo = existsSync('dist/models/face_landmarker.task');

test('aviso aparece sem baixar IA nem 3D', async ({ page }) => {
  const pedidos: string[] = [];
  page.on('request', (r) => pedidos.push(r.url()));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Experimente o óculos no seu rosto' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Permitir câmera' })).toBeVisible();
  expect(pedidos.some((u) => u.endsWith('.wasm') || u.endsWith('.task'))).toBe(false);
});

test('página publicada tem CSP', async ({ page }) => {
  await page.goto('./');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'self'");
});

test('"Agora não" só mostra uma nota', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Agora não' }).click();
  await expect(page.getByText('Quando quiser')).toBeVisible();
});

test('abre a câmera, procura o rosto e só fala com o próprio site', async ({ page, baseURL }) => {
  test.skip(!temModelo, 'modelo face_landmarker.task ausente (só existe no CI)');
  const origem = new URL(baseURL ?? 'http://localhost:4173').origin;
  const externos: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(origem) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externos.push(url);
    }
  });
  await page.goto('./?debug=1');
  await page.getByRole('button', { name: 'Permitir câmera' }).click();
  await expect(page.locator('#mensagem')).toHaveText('Posicione o rosto dentro do contorno', { timeout: 45_000 });
  await semViolacoesGraves(page);
  await page.locator('.debug-resumo').click();
  await expect(page.locator('.debug pre')).toContainText('Estado searching');
  await expect(page.locator('.debug pre')).toContainText('OC-0001 (PROVISÓRIO)');
  await page.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('button', { name: 'Permitir câmera' })).toBeVisible();
  expect(externos).toEqual([]);
});
