import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 6,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 45_000,
  // Görünüm karşılaştırması yalnız geliştirme bilgisayarında (gorunum.spec.ts): yazı çizimi işletim sistemine göre değişir
  snapshotPathTemplate: 'tests/e2e/gorunum/{arg}{ext}',
  expect: { timeout: 7_000 },
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium-mobil', use: { ...devices['Pixel 7'] } },
    { name: 'webkit-mobil', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    port: PORT,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
