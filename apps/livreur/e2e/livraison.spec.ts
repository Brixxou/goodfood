import { readFileSync } from 'node:fs';
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';

const motDePasse =
  readFileSync('../../.env', 'utf8')
    .match(/^DEMO_PASSWORD=(.+)$/m)?.[1]
    ?.trim() ?? '';
/** Le restaurant du compte cuisine@goodfood.demo. */
const PARIS_CENTRE = '10937989-3f22-4ada-859e-0e63b24e93c8';
const TRAJET = {
  points: [
    { lat: 48.8566, lng: 2.3522 },
    { lat: 48.856, lng: 2.355 },
    { lat: 48.8559, lng: 2.3601 },
  ],
  distanceMeters: 1275,
  durationSeconds: 323,
  source: 'fournisseur',
};

/** Une seule connexion par compte : `auth` en refuse plus de 20 par minute. */
const jetons = new Map<string, string>();

async function appeler(request: APIRequestContext, compte: string) {
  if (!jetons.has(compte)) {
    const connexion = await request.post('/api/auth/login', {
      data: { email: `${compte}@goodfood.demo`, password: motDePasse },
    });
    expect(connexion.ok(), `connexion de ${compte} : ${connexion.status()}`).toBe(true);
    jetons.set(compte, (await connexion.json()).accessToken);
  }
  const authorization = `Bearer ${jetons.get(compte)}`;
  return async (methode: 'get' | 'post', chemin: string, data?: unknown, entetes = {}) => {
    const reponse = await request[methode](`/api${chemin}`, { data, headers: { authorization, ...entetes } });
    expect(reponse.ok(), `${methode} ${chemin} : ${reponse.status()}`).toBe(true);
    return reponse.json();
  };
}

/** Une commande payée et prête, reconnaissable à sa rue. */
async function commander(request: APIRequestContext) {
  const rue = `${Date.now() % 1_000_000} rue de Rivoli`;
  const client = await appeler(request, 'client');
  const cuisine = await appeler(request, 'cuisine');
  const { dishes } = await (await request.get(`/api/catalog/restaurants/${PARIS_CENTRE}`)).json();
  const commande = await client('post', '/orders', {
    restaurantId: PARIS_CENTRE,
    items: [{ dishId: dishes.find((plat: { available: boolean }) => plat.available).id, quantity: 1 }],
    deliveryAddress: { street: rue, postalCode: '75004', city: 'Paris', instructions: 'Code 12B34' },
  });
  await client(
    'post',
    `/orders/${commande.id}/payment`,
    { card: 'test-ok' },
    { 'idempotency-key': crypto.randomUUID() },
  );
  await cuisine('post', `/orders/${commande.id}/preparation`, { status: 'PREPARING' });
  await cuisine('post', `/orders/${commande.id}/preparation`, { status: 'READY' });
  return { rue, statut: async () => (await client('get', `/orders/${commande.id}`)).status };
}

async function seConnecter(page: Page, compte = 'livreur') {
  await page.goto('/');
  await page.getByLabel('Adresse e-mail').fill(`${compte}@goodfood.demo`);
  await page.getByLabel('Mot de passe').fill(motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

const carteDe = (page: Page, rue: string) =>
  page.getByTestId('course').filter({ hasText: rue }).getByRole('button', { name: 'Prendre la course' });
const trace = (page: Page) =>
  page.frameLocator('iframe[title="Carte du trajet"]').locator('path.leaflet-interactive');

test.beforeEach(async ({ page, request }) => {
  // Les courses laissées par un essai précédent occuperaient l'écran.
  const livreur = await appeler(request, 'livreur');
  for (const { id, status } of await livreur('get', '/deliveries/mine')) {
    if (status === 'ASSIGNED') await livreur('post', `/deliveries/${id}/pickup`);
    await livreur('post', `/deliveries/${id}/complete`);
  }
  // Le test ne dépend pas du service de l'IGN.
  await page.route('**/deliveries/*/route', (route) => route.fulfill({ json: TRAJET }));
  await page.route('https://data.geopf.fr/**', (route) => route.abort());
});

test('une course, de la liste à la remise au client', async ({ page, request }) => {
  await seConnecter(page);
  await expect(page.getByText('Courses à prendre')).toBeVisible();
  // La commande arrive pendant que la liste est ouverte.
  const { rue, statut } = await commander(request);
  await carteDe(page, rue).click({ timeout: 15_000 });

  await expect(page.getByText('Étape 1 sur 2')).toBeVisible();
  await expect(page.getByText('1,3 km · 5 min')).toBeVisible();
  await expect(trace(page).first()).toBeVisible();
  await page.getByRole('button', { name: 'J’ai la commande' }).click();
  await expect(page.getByText('Étape 2 sur 2')).toBeVisible();
  await expect(page.getByText('Code 12B34')).toBeVisible();
  await expect.poll(statut).toBe('DELIVERING');

  await page.getByRole('button', { name: 'Commande remise' }).click();
  await page.getByRole('button', { name: 'Pas encore' }).click();
  await page.getByRole('button', { name: 'Commande remise' }).click();
  await page.getByRole('button', { name: /^Oui, remise à/ }).click();
  await expect(page.getByRole('alert')).toContainText('Commande remise à');
  await expect.poll(statut).toBe('DELIVERED');
});

test('sans réseau, la course et son trajet restent affichés', async ({ page, request }) => {
  const { rue, statut } = await commander(request);
  await seConnecter(page);
  await carteDe(page, rue).click({ timeout: 15_000 });
  await expect(trace(page).first()).toBeVisible();

  await page.route('**/api/**', (route) => route.abort());
  await expect(page.getByRole('alert')).toContainText('Connexion perdue', { timeout: 15_000 });
  await page.getByRole('button', { name: 'J’ai la commande' }).click();
  await expect(page.getByText('Étape 1 sur 2'), 'rien ne change sans l’accord du serveur').toBeVisible();

  // Même en relançant l'application.
  await page.reload();
  await expect(page.getByText('1,3 km · 5 min')).toBeVisible();
  await expect(trace(page).first()).toBeVisible();

  await page.unroute('**/api/**');
  await expect(page.getByText('Connexion perdue')).toBeHidden({ timeout: 15_000 });
  await page.getByRole('button', { name: 'J’ai la commande' }).click();
  await expect.poll(statut).toBe('DELIVERING');
});

test('le livreur trop lent est prévenu', async ({ page, request }) => {
  const { rue } = await commander(request);
  await seConnecter(page);
  const bouton = carteDe(page, rue);
  await expect(bouton).toBeVisible({ timeout: 15_000 });
  await page.route('**/deliveries/*/accept', (route) =>
    route.fulfill({
      status: 409,
      json: { code: 'COURSE_DEJA_PRISE', message: 'Un autre livreur a pris cette course.' },
    }),
  );
  await bouton.click();
  await expect(page.getByRole('alert')).toHaveText('Un autre livreur a pris cette course.');
  await expect(page.getByText('Courses à prendre')).toBeVisible();
});

test('un trajet indisponible se dit clairement', async ({ page, request }) => {
  const { rue } = await commander(request);
  const secours = { ...TRAJET, points: [TRAJET.points[0], TRAJET.points[2]], source: 'secours' };
  const introuvable = { code: 'ADRESSE_INTROUVABLE', message: 'Cette adresse est introuvable sur la carte.' };
  await page.route('**/deliveries/*/route', (route) => route.fulfill({ status: 404, json: introuvable }));
  await seConnecter(page);
  await carteDe(page, rue).click({ timeout: 15_000 });
  await expect(page.getByText(introuvable.message)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ouvrir dans Google Maps' })).toBeVisible();

  await page.route('**/deliveries/*/route', (route) => route.fulfill({ json: secours }));
  await page.reload();
  await expect(page.getByText('à vol d’oiseau')).toBeVisible();
  await expect(trace(page).first()).toBeVisible();
});

test('seul un livreur connecté entre', async ({ page }) => {
  await seConnecter(page, 'client');
  await expect(page.getByRole('alert')).toHaveText('Cette application est réservée aux livreurs.');
  await page.getByLabel('Adresse e-mail').fill('livreur@goodfood.demo');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByText('Courses à prendre')).toBeVisible();

  const expiree = { code: 'NON_CONNECTE', message: 'Connectez-vous pour continuer.' };
  await page.route('**/deliveries/mine', (route) => route.fulfill({ status: 401, json: expiree }));
  await expect(page.getByRole('alert')).toContainText('Votre session a expiré', { timeout: 15_000 });
});
