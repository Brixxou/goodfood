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
for (const f of ['commun', 'catalog']) {
  ajv.addSchema({ $id: `https://goodfood.local/${f}.yaml`, ...parse(readFileSync(new URL(`${f}.yaml`, import.meta.url), 'utf8')) });
}

async function conforme(contrat, chemin, adresse, statut) {
  const reponse = await fetch(`${PASSERELLE}/api${adresse}`);
  const corps = await reponse.json();
  assert.equal(reponse.status, statut, adresse);
  const ref = statut < 400
    ? `${contrat}.yaml#/paths/${encodeURIComponent(chemin.replaceAll('/', '~1'))}/get/responses/${statut}/content/application~1json/schema`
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

test("les routes de santé ne sont pas publiées", async () => {
  for (const adresse of ['/health/ready', '/api/health/ready', '/api/catalog/../health/ready']) {
    assert.equal((await fetch(PASSERELLE + adresse)).status, 404, adresse);
  }
});
