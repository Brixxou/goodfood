// Tests de l'application complète, avec PostgreSQL et RabbitMQ : node infra/tests.mjs order
// auth et catalog sont remplacés par un petit serveur.
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as attendre } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import { Ajv2020 } from 'ajv/dist/2020.js';
import formats from 'ajv-formats';
import { type Channel, type ChannelModel, connect } from 'amqplib';
import { exportJWK, SignJWT } from 'jose';
import { parse } from 'yaml';
import { creerApplication } from '../src/app.js';

// biome-ignore lint/suspicious/noExplicitAny: la forme exacte est vérifiée par contrats/.
type Json = any;

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const adresse = { street: '12 rue de la Paix', postalCode: '75002', city: 'Paris' };
const burger = { id: randomUUID(), name: 'Burger maison', priceCents: 1450, available: true };
const eau = { id: randomUUID(), name: 'Eau minérale', priceCents: 250, available: true };
const lasagnes = { id: randomUUID(), name: 'Lasagnes', priceCents: 1350, available: false };
const ouvert = randomUUID();
const ferme = randomUUID();

let app: INestApplication;
let faux: Server;
let rabbit: ChannelModel;
let canal: Channel;
let url: string;
let catalogEnPanne = false;
let evenements: Json[] = [];

before(async () => {
  const jwk = { ...(await exportJWK(publicKey)), alg: 'ES256', kid: 'test' };
  faux = createServer((requete, reponse) => {
    const envoyer = (statut: number, corps: unknown) =>
      reponse.writeHead(statut, { 'content-type': 'application/json' }).end(JSON.stringify(corps));
    if (requete.url === '/cles') return envoyer(200, { keys: [jwk] });
    const id = requete.url?.split('/').pop();
    if (catalogEnPanne) return envoyer(500, {});
    if (id !== ouvert && id !== ferme) return envoyer(404, {});
    const position = { lat: 48.8566, lng: 2.3522 };
    const restaurant = { id, name: 'GoodFood Paris Centre', address: adresse, position, open: id === ouvert };
    return envoyer(200, { restaurant, dishes: [burger, eau, lasagnes] });
  }).listen(0, '127.0.0.1');
  await new Promise((pret) => faux.once('listening', pret));
  const port = (faux.address() as AddressInfo).port;
  process.env.CATALOG_URL = `http://127.0.0.1:${port}`;
  process.env.AUTH_JWKS_URL = `http://127.0.0.1:${port}/cles`;

  app = await creerApplication();
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();

  rabbit = await connect(process.env.RABBITMQ_URL as string);
  canal = await rabbit.createChannel();
  await canal.assertExchange('goodfood', 'topic', { durable: true });
  const { queue } = await canal.assertQueue('', { exclusive: true });
  await canal.bindQueue(queue, 'goodfood', 'payment.*');
  await canal.bindQueue(queue, 'goodfood', 'order.*');
  await canal.consume(queue, (m) => m && evenements.push(JSON.parse(m.content.toString())), { noAck: true });
});

after(async () => {
  await rabbit?.close();
  await app?.close();
  faux?.close();
});

beforeEach(() => {
  catalogEnPanne = false;
  evenements = [];
});

const jeton = (role: string, sub = randomUUID(), plus = {}) =>
  new SignJWT({ role, name: 'Camille Martin', ...plus })
    .setProtectedHeader({ alg: 'ES256', kid: 'test' })
    .setSubject(sub)
    .setIssuer('goodfood-auth')
    .setAudience('goodfood')
    .setExpirationTime('1 hour')
    .sign(privateKey);

async function appeler(acces: string | null, chemin: string, corps?: unknown, entetes = {}) {
  const reponse = await fetch(`${url}/orders${chemin}`, {
    method: corps ? 'POST' : 'GET',
    headers: {
      'content-type': 'application/json',
      ...(acces && { authorization: `Bearer ${acces}` }),
      ...entetes,
    },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  return { statut: reponse.status, corps: (await reponse.json()) as Json };
}

const panier = (plus = {}) => ({
  restaurantId: ouvert,
  items: [
    { dishId: burger.id, quantity: 2 },
    { dishId: eau.id, quantity: 1 },
  ],
  deliveryAddress: adresse,
  ...plus,
});

const payer = (acces: string, id: string, cle: string = randomUUID(), card = 'test-ok') =>
  appeler(acces, `/${id}/payment`, { card }, { 'idempotency-key': cle });

async function commander(acces: string): Promise<string> {
  const { statut, corps } = await appeler(acces, '', panier());
  assert.equal(statut, 201, corps.message);
  return corps.id;
}

async function jusqua(condition: () => boolean | Promise<boolean>, quoi: string) {
  for (let i = 0; i < 50; i++) {
    if (await condition()) return;
    await attendre(100);
  }
  assert.fail(`pas arrivé en 5 secondes : ${quoi}`);
}

const pour = (id: string) => evenements.filter((e) => e.data.orderId === id);

test('le total est calculé avec les prix de catalog', async () => {
  const client = await jeton('client');
  const { statut, corps } = await appeler(client, '', panier());
  assert.equal(statut, 201);
  assert.equal(corps.totalCents, 2 * 1450 + 250);
  assert.equal(corps.status, 'PENDING_PAYMENT');
  assert.deepEqual((await appeler(client, `/${corps.id}`)).corps, corps);
});

test('un panier impossible est refusé avec un message clair', async () => {
  const client = await jeton('client');
  const plat = (id: string, quantity: unknown = 1) => ({ items: [{ dishId: id, quantity }] });
  for (const [plus, statut, message] of [
    [{ restaurantId: ferme }, 409, /ne prend pas de commande/],
    [{ restaurantId: randomUUID() }, 409, /ne prend pas de commande/],
    [plat(randomUUID()), 409, /à la carte/],
    [plat(lasagnes.id), 409, /Lasagnes/],
    [{ totalCents: 1 }, 400, /totalCents/],
    [{ items: [] }, 400, /vide/],
    [{ items: [null] }, 400, /plats/],
    [{ items: [1] }, 400, /plats/],
    [{ items: 'burger' }, 400, /./],
    [plat(burger.id, 0), 400, /entre 1 et 20/],
    [plat(burger.id, 1.5), 400, /entier/],
    [{ items: [1, 1].map((quantity) => ({ dishId: burger.id, quantity })) }, 400, /deux fois/],
    [{ deliveryAddress: undefined }, 400, /obligatoire/],
    [{ deliveryAddress: 'ici' }, 400, /adresse/],
    [{ deliveryAddress: { ...adresse, postalCode: '7500' } }, 400, /5 chiffres/],
    [{ deliveryAddress: { ...adresse, street: '   ' } }, 400, /rue/],
  ] as const) {
    const reponse = await appeler(client, '', panier(plus));
    assert.equal(reponse.statut, statut, JSON.stringify(plus));
    assert.match(reponse.corps.message, message);
  }
});

test('un jeton absent ou un mauvais rôle est refusé', async () => {
  const id = await commander(await jeton('client'));
  assert.equal((await appeler(null, '', panier())).statut, 401);
  assert.equal((await appeler('pas-un-jeton', '')).statut, 401);
  for (const role of ['restaurant', 'livreur', 'admin']) {
    assert.equal((await appeler(await jeton(role), '', panier())).statut, 403, role);
  }
  assert.equal((await appeler(await jeton('livreur'), '')).statut, 403);
  const client = await jeton('client');
  assert.equal((await appeler(client, `/${id}/preparation`, { status: 'PREPARING' })).statut, 403);
});

test("la commande de quelqu'un d'autre est introuvable", async () => {
  const id = await commander(await jeton('client'));
  const curieux = await jeton('client');
  assert.equal((await appeler(curieux, `/${id}`)).statut, 404);
  assert.equal((await appeler(curieux, `/${id}/events`)).statut, 404);
  assert.equal((await appeler(curieux, `/${id}/cancel`, {})).statut, 404);
  assert.equal((await payer(curieux, id)).statut, 404);
  assert.equal((await appeler(curieux, '/pas-un-id')).statut, 404);
  assert.deepEqual((await appeler(curieux, '')).corps, []);
});

test('payer deux fois ne débite et ne prévient delivery qu’une fois', async () => {
  const client = await jeton('client');
  const id = await commander(client);
  const cle = randomUUID();
  // Un double clic : même clé, en même temps.
  const clics = await Promise.all([payer(client, id, cle), payer(client, id, cle)]);
  for (const { statut, corps } of clics) {
    assert.equal(statut, 200);
    assert.equal(corps.status, 'PAID');
  }
  assert.equal((await payer(client, id)).statut, 409, 'une autre clé ne repaie pas');
  assert.equal((await appeler(client, `/${id}/cancel`, {})).statut, 409);

  await jusqua(() => pour(id).length > 0, 'payment.succeeded');
  await attendre(700);
  assert.equal(pour(id).length, 1);
  conformeAuContrat(pour(id)[0]);
});

test('deux paiements simultanés avec deux clés ne débitent qu’une fois', async () => {
  const client = await jeton('client');
  const id = await commander(client);
  const statuts = (await Promise.all([payer(client, id), payer(client, id)])).map((r) => r.statut);
  assert.deepEqual(statuts.sort(), [200, 409]);
});

test('un refus ne crée aucune course, puis on peut réessayer ou annuler', async () => {
  const client = await jeton('client');
  const id = await commander(client);
  const cle = randomUUID();
  for (let i = 0; i < 2; i++) assert.equal((await payer(client, id, cle, 'test-refusee')).statut, 402);
  assert.equal((await appeler(client, `/${id}`)).corps.status, 'PAYMENT_FAILED');
  assert.equal((await payer(client, id, 'pas-une-cle')).statut, 400);
  await attendre(1200);
  assert.equal(pour(id).length, 0);
  assert.equal((await payer(client, id)).statut, 200);

  const autre = await commander(client);
  assert.equal((await appeler(client, `/${autre}/cancel`, {})).corps.status, 'CANCELLED');
  assert.equal((await payer(client, autre)).statut, 409);
});

test('seul le restaurant concerné fait avancer la préparation, dans l’ordre', async () => {
  const client = await jeton('client');
  const cuisine = await jeton('restaurant', undefined, { restaurantId: ouvert });
  const voisin = await jeton('restaurant', undefined, { restaurantId: ferme });
  const id = await commander(client);
  const avancer = (acces: string, status: string) => appeler(acces, `/${id}/preparation`, { status });

  assert.equal((await avancer(cuisine, 'PREPARING')).statut, 404, 'invisible tant que non payée');
  await payer(client, id);
  assert.equal((await avancer(voisin, 'PREPARING')).statut, 404);
  assert.equal((await avancer(cuisine, 'READY')).statut, 409);
  assert.equal((await avancer(cuisine, 'DELIVERED')).statut, 400);
  assert.equal((await avancer(cuisine, 'PREPARING')).corps.status, 'PREPARING');
  assert.equal((await avancer(cuisine, 'PREPARING')).statut, 409);
  const liste = await appeler(cuisine, '?status=PREPARING');
  assert.ok(liste.corps.some((c: Json) => c.id === id));
  assert.equal((await appeler(cuisine, '?status=INCONNU')).statut, 400);
  assert.equal((await avancer(cuisine, 'READY')).corps.status, 'READY');

  await jusqua(() => pour(id).length === 2, 'order.ready');
  assert.deepEqual(
    pour(id).map((e) => e.type),
    ['payment.succeeded', 'order.ready'],
  );
  conformeAuContrat(pour(id)[1]);
});

test('le client suit sa commande en direct jusqu’à la livraison', async () => {
  const client = await jeton('client');
  const cuisine = await jeton('restaurant', undefined, { restaurantId: ouvert });
  const id = await commander(client);
  const flux = await fetch(`${url}/orders/${id}/events`, { headers: { authorization: `Bearer ${client}` } });
  assert.match(flux.headers.get('content-type') ?? '', /^text\/event-stream/);

  const recus: string[] = [];
  const lecture = (async () => {
    let reste = '';
    for await (const morceau of flux.body as unknown as AsyncIterable<Uint8Array>) {
      const lignes = (reste + Buffer.from(morceau).toString()).split('\n');
      reste = lignes.pop() ?? '';
      for (const l of lignes) if (l.startsWith('data: ')) recus.push(JSON.parse(l.slice(6)).status);
    }
  })();
  const vu = (statut: string) => jusqua(() => recus.at(-1) === statut, statut);

  const livraison = (type: string, idEvenement = randomUUID()) => {
    const data = { orderId: id, deliveryId: randomUUID() };
    const evenement = { id: idEvenement, type, occurredAt: new Date().toISOString(), data };
    canal.publish('goodfood', type, Buffer.from(JSON.stringify(evenement)));
  };
  await vu('PENDING_PAYMENT');
  await payer(client, id);
  await vu('PAID');
  await appeler(cuisine, `/${id}/preparation`, { status: 'PREPARING' });
  await vu('PREPARING');
  await appeler(cuisine, `/${id}/preparation`, { status: 'READY' });
  await vu('READY');
  // Un message illisible est écarté sans bloquer les suivants, un doublon ne change rien.
  canal.publish('goodfood', 'delivery.picked_up', Buffer.from('{ cassé'));
  const doublon = randomUUID();
  livraison('delivery.picked_up', doublon);
  livraison('delivery.picked_up', doublon);
  await vu('DELIVERING');
  livraison('delivery.completed');
  await vu('DELIVERED');
  await lecture; // Le service ferme le flux après la livraison.
  assert.deepEqual(recus, ['PENDING_PAYMENT', 'PAID', 'PREPARING', 'READY', 'DELIVERING', 'DELIVERED']);
});

test('sans catalog, la commande est refusée proprement', async () => {
  catalogEnPanne = true;
  const { statut, corps } = await appeler(await jeton('client'), '', panier());
  assert.equal(statut, 503);
  assert.equal(corps.code, 'INDISPONIBLE');
});

const ajv = new Ajv2020({ strict: false });
formats.default(ajv);
const contrat = (f: string) => parse(readFileSync(`../../contrats/${f}`, 'utf8'));
ajv.addSchema({ $id: 'https://goodfood.local/commun.yaml', ...contrat('commun.yaml') });
const valide = ajv.compile(contrat('evenements.yaml'));

function conformeAuContrat(evenement: unknown) {
  assert.ok(valide(evenement), ajv.errorsText(valide.errors));
}
