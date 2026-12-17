import { expect, test } from '@playwright/test';

test('visualizador carrega o modelo e avisa que as medidas são provisórias', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto('./viewer.html?sku=OC-0001');
  await expect(page.locator('body')).toHaveAttribute('data-pronto', '1', { timeout: 30_000 });
  await expect(page.locator('#aviso')).toContainText('PRELIMINAR');
  await expect(page.locator('#medidas')).toContainText('PROVISÓRIO');
  expect(erros).toEqual([]);
});
