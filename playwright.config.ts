import { defineConfig, devices } from '@playwright/test';

const usarChromeLocal = process.env['PW_CHANNEL'] === 'chrome';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173/provador-virtual/',
    ...devices['Pixel 7'],
    permissions: ['camera'],
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
      ],
    },
  },
  projects: [{ name: 'chromium', use: usarChromeLocal ? { channel: 'chrome' } : {} }],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/provador-virtual/',
    reuseExistingServer: true,
  },
});
