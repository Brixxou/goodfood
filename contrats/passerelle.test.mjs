// Compare les vraies réponses des services à leur contrat, à travers la passerelle.
// Environnement démarré requis : node infra/local.mjs, puis npm run test:local
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

const PASSERELLE = process.env.PASSERELLE ?? 'http://localhost:8080';
const ajv = new Ajv({ strict: false });
addFormats(ajv);
const contrats = {};
for (const f of ['commun', 'auth', 'catalog', 'order', 'delivery']) {
  contrats[f] = parse(readFileSync(new URL(`${f}.yaml`, import.meta.url), 'utf8'));
  ajv.addSchema({ $id: `https://goodfood.local/${f}.yaml`, ...contrats[f] });
}

const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
const password = env.match(/^DEMO_PASSWORD=(.+)$/m)[1].trim();

/** Appelle la passerelle et vérifie que la réponse a la forme prévue par le contrat. */
async function conforme(contrat, chemin, adresse, statut, { corps: envoi, jeton, entetes } = {}) {
  const reponse = await fetch(`${PASSERELLE}/api${adresse}`, {
    method: envoi ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(jeton && { authorization: `Bearer ${jeton}` }), ...entetes },
    body: envoi && JSON.stringify(envoi),
  });
  const corps = await reponse.json();
  assert.equal(reponse.status, statut, adresse);
  const methode = envoi ? 'post' : 'get';
  const prevue = contrats[contrat].paths[chemin][methode].responses[statut];
  assert.ok(prevue, `${adresse} : ${statut} n'est pas dans le contrat`);
  // Une réponse est écrite sur place, ou renvoie à une réponse partagée du même fichier.
  const place = prevue.$ref ?? `#/paths/${encodeURIComponent(chemin.replaceAll('/', '~1'))}/${methode}/responses/${statut}`;
  const ref = statut < 400 ? `${contrat}.yaml${place}/content/application~1json/schema` : 'commun.yaml#/components/schemas/Erreur';
  const valide = ajv.compile({ $ref: `https://goodfood.local/${ref}` });
  assert.ok(valide(corps), `${adresse} : ${ajv.errorsText(valide.errors)}`);
  return corps;
}

test('catalog respecte son contrat', async () => {
  const liste = await conforme('catalog', '/catalog/restaurants', '/catalog/restaurants?city=Lyon', 200);
  assert.ok(liste.items.length > 0);
  await conforme('catalog', '/catalog/restaurants/{id}', `/catalog/restaurants/${liste.items[0].id}`, 200);
  await conforme('catalog', '/catalog/restaurants', '/catalog/restaurants?page=0', 400);
  await conforme('catalog', '/catalog/restaurants/{id}', '/catalog/restaurants/inconnu', 404);
});

test('auth respecte son contrat', async () => {
  const connecter = (email) => conforme('auth', '/auth/login', '/auth/login', 200, { corps: { email, password } });
  for (const [compte, role] of [['client', 'client'], ['cuisine', 'restaurant'], ['livreur', 'livreur'], ['admin', 'admin']]) {
    const session = await connecter(`${compte}@goodfood.demo`);
    assert.equal(session.user.role, role);
    await conforme('auth', '/auth/me', '/auth/me', 200, { jeton: session.accessToken });
  }
  await conforme('auth', '/auth/.well-known/jwks.json', '/auth/.well-known/jwks.json', 200);
  await conforme('auth', '/auth/me', '/auth/me', 401);
  await conforme('auth', '/auth/login', '/auth/login', 401, { corps: { email: 'client@goodfood.demo', password: 'non' } });
  await conforme('auth', '/auth/register', '/auth/register', 409, { corps: { email: 'client@goodfood.demo', password, name: 'Camille' } });
});

test('le compte de cuisine est rattaché à un vrai restaurant de catalog', async () => {
  const { user } = await conforme('auth', '/auth/login', '/auth/login', 200, { corps: { email: 'cuisine@goodfood.demo', password } });
  const { restaurant } = await conforme('catalog', '/catalog/restaurants/{id}', `/catalog/restaurants/${user.restaurantId}`, 200);
  assert.equal(restaurant.name, 'GoodFood Paris Centre');
});

test('order et delivery respectent leur contrat, du panier à la livraison', async () => {
  const connecter = async (nom) =>
    (await conforme('auth', '/auth/login', '/auth/login', 200, { corps: { email: `${nom}@goodfood.demo`, password } }));
  const { accessToken: client } = await connecter('client');
  const { accessToken: cuisine, user: { restaurantId } } = await connecter('cuisine');
  const { dishes } = await conforme('catalog', '/catalog/restaurants/{id}', `/catalog/restaurants/${restaurantId}`, 200);
  const corps = {
    restaurantId,
    items: [{ dishId: dishes[0].id, quantity: 2 }],
    deliveryAddress: { street: '10 rue de Rivoli', postalCode: '75004', city: 'Paris' },
  };
  await conforme('order', '/orders', '/orders', 401, { corps });
  await conforme('order', '/orders', '/orders', 403, { corps, jeton: cuisine });
  const commande = await conforme('order', '/orders', '/orders', 201, { corps, jeton: client });
  assert.equal(commande.totalCents, 2 * dishes[0].priceCents);

  const payer = (card, statut) => conforme('order', '/orders/{id}/payment', `/orders/${commande.id}/payment`, statut, {
    corps: { card }, jeton: client, entetes: { 'idempotency-key': crypto.randomUUID() },
  });
  await payer('test-refusee', 402);
  assert.equal((await payer('test-ok', 200)).status, 'PAID');
  for (const status of ['PREPARING', 'READY']) {
    await conforme('order', '/orders/{id}/preparation', `/orders/${commande.id}/preparation`, 200, { corps: { status }, jeton: cuisine });
  }
  await conforme('order', '/orders', '/orders', 200, { jeton: cuisine });
  const lue = await conforme('order', '/orders/{id}', `/orders/${commande.id}`, 200, { jeton: client });
  assert.equal(lue.status, 'READY');

  const { accessToken: livreur } = await connecter('livreur');
  await conforme('delivery', '/deliveries/available', '/deliveries/available', 401);
  await conforme('delivery', '/deliveries/available', '/deliveries/available', 403, { jeton: client });
  // La course et les statuts passent par RabbitMQ : ils arrivent un peu après.
  const attendre = async (quoi, lire) => {
    for (let i = 0; i < 50; i++) {
      const trouve = await lire();
      if (trouve) return trouve;
      await new Promise((suite) => setTimeout(suite, 200));
    }
    assert.fail(`pas arrivé en 10 secondes : ${quoi}`);
  };
  const course = await attendre('la course', async () =>
    (await conforme('delivery', '/deliveries/available', '/deliveries/available', 200, { jeton: livreur }))
      .find((c) => c.orderId === commande.id));
  const agir = (action, statut) => conforme('delivery', `/deliveries/{id}/${action}`, `/deliveries/${course.id}/${action}`, statut, {
    corps: {}, jeton: livreur,
  });
  await agir('accept', 200);
  await agir('complete', 409);
  for (const [action, statut] of [['pickup', 'DELIVERING'], ['complete', 'DELIVERED']]) {
    await agir(action, 200);
    await conforme('delivery', '/deliveries/mine', '/deliveries/mine', 200, { jeton: livreur });
    await attendre(statut, async () =>
      (await conforme('order', '/orders/{id}', `/orders/${commande.id}`, 200, { jeton: client })).status === statut);
  }
});

test("les routes de santé ne sont pas publiées", async () => {
  for (const adresse of ['/health/ready', '/api/health/ready', '/api/catalog/../health/ready']) {
    assert.equal((await fetch(PASSERELLE + adresse)).status, 404, adresse);
  }
});
