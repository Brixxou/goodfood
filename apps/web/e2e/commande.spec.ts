import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

const motDePasse =
  readFileSync('../../.env', 'utf8')
    .match(/^DEMO_PASSWORD=(.+)$/m)?.[1]
    ?.trim() ?? '';
/** Le restaurant du compte cuisine@goodfood.demo. */
const PARIS_CENTRE = '/restaurants/10937989-3f22-4ada-859e-0e63b24e93c8';

async function seConnecter(page: Page, compte: string) {
  await page.getByLabel('Adresse e-mail').fill(`${compte}@goodfood.demo`);
  await page.getByLabel('Mot de passe').fill(motDePasse);
  await page.getByRole('main').getByRole('button', { name: 'Se connecter' }).click();
}

const etape = (page: Page) => page.locator('[aria-current=step] strong');

test('du choix du restaurant à la livraison', async ({ page, browser, context, request }) => {
  await page.goto('/');
  await page.getByLabel('Votre ville').fill('Paris');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/ville=Paris/);
  await page.getByRole('link', { name: /^Centre/ }).click();
  await expect(page.getByRole('heading', { name: 'Paris Centre' })).toBeVisible();

  await page.getByRole('button', { name: 'Ajouter Burger maison' }).click();
  await page.getByRole('button', { name: 'Ajouter Burger maison' }).click();
  await page.getByRole('button', { name: 'Ajouter Limonade artisanale' }).click();
  const panier = page.getByRole('complementary', { name: 'Panier' });
  await expect(panier.locator('.total')).toContainText('32,90');
  await page.reload();
  await expect(panier.locator('.total')).toContainText('32,90');
  await panier.getByRole('button', { name: 'Retirer Limonade artisanale' }).click();
  await expect(panier.locator('.total')).toContainText('29,00');

  // La connexion est demandée au moment de commander, puis ramène à la commande.
  await panier.getByRole('link', { name: 'Commander' }).click();
  await seConnecter(page, 'client');
  await expect(page).toHaveURL(/\/commande$/);
  const jeton = (await context.cookies()).find(({ name }) => name === 'jeton');
  expect(jeton?.httpOnly, 'le jeton ne doit pas être lisible par le JavaScript').toBe(true);

  await page.getByLabel('Numéro et rue').fill('10 rue de Rivoli');
  await page.getByLabel('Code postal').fill('75004');
  await page.getByLabel('Ville', { exact: true }).fill('Paris');
  await page.getByRole('button', { name: 'Continuer vers le paiement' }).click();
  await expect(page).toHaveURL(/\/commandes\/[0-9a-f-]{36}$/);
  await expect(page.locator('.total')).toContainText('29,00');

  await page.getByRole('radio', { name: /Carte refusée/ }).check();
  await page.getByRole('button', { name: /^Payer/ }).click();
  await expect(page.locator('p.erreur')).toContainText("Vous n'avez pas été débité");
  await page.getByRole('radio', { name: /Carte acceptée/ }).check();
  await page.getByRole('button', { name: /^Payer/ }).dblclick();
  await expect(etape(page)).toHaveText('Payée');
  await expect(page.getByRole('link', { name: 'Panier', exact: true })).toBeVisible();

  const cuisine = await (await browser.newContext()).newPage();
  await cuisine.goto('/cuisine');
  await seConnecter(cuisine, 'cuisine');
  const numero = page.url().split('/').pop()?.slice(0, 4).toUpperCase();
  const ticket = cuisine.locator('.ticket', { hasText: `N° ${numero}` });
  await ticket.getByRole('button', { name: 'Commencer' }).click();
  await expect(etape(page)).toHaveText('En préparation');

  // Après une coupure, le suivi se remet seul à jour.
  await context.setOffline(true);
  await ticket.getByRole('button', { name: 'C’est prêt' }).click();
  await expect(cuisine.getByRole('region', { name: 'Prêtes' }).getByText(`N° ${numero}`)).toBeVisible();
  await context.setOffline(false);
  await expect(etape(page)).toHaveText('Prête', { timeout: 15_000 });

  // Le livreur a son application : ici, ses appels à l'API suffisent.
  const connexion = await request.post('/api/auth/login', {
    data: { email: 'livreur@goodfood.demo', password: motDePasse },
  });
  const headers = { authorization: `Bearer ${(await connexion.json()).accessToken}` };
  let course: { id: string; orderId: string } | undefined;
  await expect(async () => {
    const courses = await (await request.get('/api/deliveries/available', { headers })).json();
    course = courses.find((c: { orderId: string }) => page.url().endsWith(c.orderId));
    expect(course).toBeDefined();
  }).toPass();
  const agir = (action: string) => request.post(`/api/deliveries/${course?.id}/${action}`, { headers });
  await agir('accept');
  await agir('pickup');
  await expect(etape(page)).toHaveText('En route');
  await agir('complete');
  await expect(etape(page)).toHaveText('Livrée');
});

test('un panier ne mélange pas deux restaurants', async ({ page }) => {
  await page.goto(PARIS_CENTRE);
  await page.getByRole('button', { name: 'Ajouter Burger maison' }).click();
  await page.goto('/?ville=Lyon');
  await page.getByRole('link', { name: /^Centre/ }).click();
  await expect(page.getByRole('heading', { name: 'Lyon Centre' })).toBeVisible();

  const ajouter = page.getByRole('button', { name: 'Ajouter Tarte au citron' });
  const panier = page.getByRole('complementary', { name: 'Panier' });
  await ajouter.click();
  await page.getByRole('button', { name: 'Garder mon panier' }).click();
  await expect(panier).toContainText('Burger maison');
  await ajouter.click();
  await page.getByRole('button', { name: 'Remplacer le panier' }).click();
  await expect(panier).toContainText('Tarte au citron');
  await expect(panier).not.toContainText('Burger maison');
});

test('rien ne déborde sur un téléphone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/connexion');
  await seConnecter(page, 'client');
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  for (const chemin of ['/', PARIS_CENTRE, '/commande', '/commandes']) {
    await page.goto(chemin);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), chemin).toBeLessThanOrEqual(360);
  }
});

test('chaque page est réservée au bon compte', async ({ page }) => {
  await page.goto('/connexion?suite=//exemple.com');
  await seConnecter(page, 'client');
  await expect(page).toHaveURL('/');
  await page.goto('/cuisine');
  await expect(page).toHaveURL('/');
  await page.goto('/commande');
  await expect(page.getByRole('button', { name: 'Continuer vers le paiement' })).toBeDisabled();
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible();
  await page.goto('/commandes');
  await expect(page).toHaveURL(/\/connexion/);
});

test('un autre site ne peut pas afficher celui-ci', async ({ request }) => {
  const entetes = (await request.get('/')).headers();
  expect(entetes['x-frame-options']).toBe('DENY');
  expect(entetes['x-content-type-options']).toBe('nosniff');
  expect(entetes['x-powered-by']).toBeUndefined();
});
