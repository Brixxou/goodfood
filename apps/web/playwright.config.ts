import { defineConfig } from '@playwright/test';

/** Tests à l'écran sur l'environnement local démarré (node infra/local.mjs). */
export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: 'http://localhost:8080', locale: 'fr-FR', trace: 'retain-on-failure' },
});
