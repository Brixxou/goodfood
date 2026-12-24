import { defineConfig, devices } from '@playwright/test';

/** Tests à l'écran de la version navigateur, sur l'environnement local démarré (node infra/local.mjs). */
export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  // Un seul compte livreur de démo : les tests passent l'un après l'autre.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:8090',
    locale: 'fr-FR',
    trace: 'retain-on-failure',
  },
  webServer: { command: 'node outils/serveur.mjs', port: 8090, reuseExistingServer: !process.env.CI },
});
