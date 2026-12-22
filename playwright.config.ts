// Pruebas de extremo a extremo (BLOQUE 10) sobre la versión web: npm run e2e
// Arranca una API de pruebas con base de datos nueva y la web exportada apuntando a ella.
import { defineConfig } from '@playwright/test';

const API = 'http://localhost:8790';
const WEB = 'http://localhost:8091';
// En Windows se usa Edge (ya instalado); en CI, el Chromium de Playwright (npx playwright install chromium).
const canal = process.env.E2E_NAVEGADOR ?? (process.platform === 'win32' ? 'msedge' : undefined);

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB,
    channel: canal,
    viewport: { width: 520, height: 1000 },
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    { command: 'npx tsx e2e/servidor.ts', url: `${API}/api/config`, reuseExistingServer: false, timeout: 60_000 },
    {
      command: 'npx expo export --platform web --output-dir dist-e2e && node e2e/web.mjs',
      url: WEB,
      reuseExistingServer: false,
      timeout: 600_000,
      env: { EXPO_PUBLIC_API_URL: API },
    },
  ],
});
