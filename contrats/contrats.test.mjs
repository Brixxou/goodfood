import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

const lire = (f) => parse(readFileSync(new URL(f, import.meta.url), 'utf8'), { merge: true });
const ajv = new Ajv({ strictTypes: false, strictRequired: false });
addFormats(ajv);
// Mots-clés d'OpenAPI, sans effet sur la validation.
for (const mot of ['components', 'example']) ajv.addKeyword(mot);
ajv.addSchema({ $id: 'https://goodfood.local/commun.yaml', ...lire('commun.yaml') });
const valide = ajv.compile(lire('evenements.yaml'));

const id = '0b8f6c1e-7a43-4c0e-9f5d-2a1b3c4d5e6f';
const adresse = { street: '12 rue de la Paix', postalCode: '75002', city: 'Paris' };
const evenement = (type, data) => ({ id, type, occurredAt: '2027-01-20T12:00:00Z', data });
const paiement = {
  orderId: id, customerName: 'Camille', deliveryAddress: adresse,
  restaurant: { id, name: 'GoodFood Opéra', address: adresse, position: { lat: 48.87, lng: 2.33 } },
};

test('les quatre événements sont acceptés', () => {
  for (const e of [
    evenement('payment.succeeded', paiement),
    evenement('order.ready', { orderId: id }),
    evenement('delivery.picked_up', { orderId: id, deliveryId: id }),
    evenement('delivery.completed', { orderId: id, deliveryId: id }),
  ]) assert.ok(valide(e), `${e.type} : ${ajv.errorsText(valide.errors)}`);
});

test('un événement incomplet, inconnu ou mal rempli est refusé', () => {
  assert.ok(!valide(evenement('payment.succeeded', { orderId: id })));
  assert.ok(!valide(evenement('order.ready', { orderId: 'abc' })));
  assert.ok(!valide(evenement('order.lost', { orderId: id })));
  assert.ok(!valide(evenement('delivery.picked_up', { orderId: id })));
});

test("une virgule non protégée n'a pas créé de clé fantôme", () => {
  const visiter = (n, chemin) => {
    if (!n || typeof n !== 'object') return;
    for (const [cle, v] of Object.entries(n)) {
      assert.notEqual(v, null, `${chemin}/${cle}`);
      visiter(v, `${chemin}/${cle}`);
    }
  };
  for (const f of ['commun', 'auth', 'catalog', 'order', 'delivery', 'evenements']) visiter(lire(`${f}.yaml`), f);
});

test('le client ne peut pas envoyer de total', () => {
  const corps = lire('order.yaml').paths['/orders'].post.requestBody.content['application/json'].schema;
  assert.equal(corps.additionalProperties, false);
  assert.ok(!Object.keys(corps.properties).some((c) => /total|price/i.test(c)));
});

test('les statuts du contrat sont ceux du projet', () => {
  const projet = readFileSync(new URL('../contexte/projet.md', import.meta.url), 'utf8');
  const ligne = projet.split('\n').find((l) => l.startsWith('- Cycle d\'une commande'));
  const duProjet = ligne.match(/[A-Z_]{4,}/g).sort();
  assert.deepEqual([...lire('commun.yaml').components.schemas.StatutCommande.enum].sort(), duProjet);
});
