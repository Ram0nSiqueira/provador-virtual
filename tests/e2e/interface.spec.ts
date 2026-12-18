import { expect, test, type Page } from '@playwright/test';
import { semViolacoesGraves } from './axe';

async function falharCamera(page: Page, nome: string): Promise<void> {
  await page.addInitScript((n) => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('teste', n));
  }, nome);
}

test('aviso: acessível e com "Saiba mais"', async ({ page }) => {
  await page.goto('./');
  await page.getByText('Saiba mais').click();
  await expect(page.getByText('Nenhuma imagem, vídeo ou medida do rosto é enviada')).toBeVisible();
  await semViolacoesGraves(page);
});

test('câmera negada: mensagem, passo a passo e tela acessível', async ({ page }) => {
  await falharCamera(page, 'NotAllowedError');
  await page.goto('./');
  await page.getByRole('button', { name: 'Permitir câmera' }).click();
  await expect(page.getByText('Sem acesso à câmera')).toBeVisible();
  await expect(page.getByText('Ajustes do Site')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeFocused();
  await semViolacoesGraves(page);
});

test('sem câmera: volta ao aviso', async ({ page }) => {
  await falharCamera(page, 'NotFoundError');
  await page.goto('./');
  await page.getByRole('button', { name: 'Permitir câmera' }).click();
  await expect(page.getByText('Não encontramos uma câmera')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('button', { name: 'Permitir câmera' })).toBeVisible();
});

test('câmera ocupada: tentar de novo', async ({ page }) => {
  await falharCamera(page, 'NotReadableError');
  await page.goto('./');
  await page.getByRole('button', { name: 'Permitir câmera' }).click();
  await expect(page.getByText('A câmera está em uso por outro app')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
});

test('sem WebGL2: mostra as fotos do produto', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
      if (tipo === 'webgl2') return null;
      return (original as (...a: unknown[]) => unknown).call(this, tipo, ...resto);
    } as typeof original;
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Permitir câmera' }).click();
  await expect(page.getByText('não suporta a experiência 3D')).toBeVisible();
  await page.getByRole('button', { name: 'Ver fotos do produto' }).click();
  await expect(page.getByRole('img', { name: /foto 1/ })).toBeVisible();
  await semViolacoesGraves(page);
});
