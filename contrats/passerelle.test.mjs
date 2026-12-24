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
for (const f of ['commun', 'auth', 'catalog']) {
  ajv.addSchema({ $id: `https://goodfood.local/${f}.yaml`, ...parse(readFileSync(new URL(`${f}.yaml`, import.meta.url), 'utf8')) });
}

const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
const password = env.match(/^DEMO_PASSWORD=(.+)$/m)[1].trim();

/** Appelle la passerelle et vérifie que la réponse a la forme prévue par le contrat. */
async function conforme(contrat, chemin, adresse, statut, { corps: envoi, jeton } = {}) {
  const reponse = await fetch(`${PASSERELLE}/api${adresse}`, {
    method: envoi ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(jeton && { authorization: `Bearer ${jeton}` }) },
    body: envoi && JSON.stringify(envoi),
  });
  const corps = await reponse.json();
  assert.equal(reponse.status, statut, adresse);
  const ref = statut < 400
    ? `${contrat}.yaml#/paths/${encodeURIComponent(chemin.replaceAll('/', '~1'))}/${envoi ? 'post' : 'get'}/responses/${statut}/content/application~1json/schema`
    : 'commun.yaml#/components/schemas/Erreur';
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

test("les routes de santé ne sont pas publiées", async () => {
  for (const adresse of ['/health/ready', '/api/health/ready', '/api/catalog/../health/ready']) {
    assert.equal((await fetch(PASSERELLE + adresse)).status, 404, adresse);
  }
});
