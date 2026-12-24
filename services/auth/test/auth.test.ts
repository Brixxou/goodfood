// Tests de l'application complète. DATABASE_URL doit pointer sur PostgreSQL (rôle auth).
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { createLocalJWKSet, jwtVerify, SignJWT } from 'jose';
import pg from 'pg';
import { creerApplication } from '../src/app.js';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const email = `test-${randomUUID()}@goodfood.demo`;
const password = 'une phrase de passe';
let app: INestApplication;
let sql: pg.Client;
let adresse: string;

before(async () => {
  process.env.AUTH_PRIVATE_KEY = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
  delete process.env.DEMO_PASSWORD;
  app = await creerApplication();
  await app.listen(0, '127.0.0.1');
  adresse = await app.getUrl();
  sql = new pg.Client(process.env.DATABASE_URL);
  await sql.connect();
});

after(async () => {
  await sql?.query('DELETE FROM auth.users WHERE email = $1', [email]);
  await sql?.end();
  await app?.close();
});

// Chaque test utilise sa propre adresse IP, pour ne pas épuiser la limite d'essais des autres.
async function envoyer(chemin: string, corps: unknown, ip = '10.0.0.1') {
  const reponse = await fetch(`${adresse}/auth/${chemin}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: typeof corps === 'string' ? corps : JSON.stringify(corps),
  });
  // biome-ignore lint/suspicious/noExplicitAny: la forme exacte est vérifiée par contrats/.
  return { statut: reponse.status, corps: (await reponse.json()) as any };
}

async function moi(jeton?: string) {
  const headers = jeton ? { authorization: `Bearer ${jeton}` } : undefined;
  return fetch(`${adresse}/auth/me`, { headers });
}

test('une inscription crée un client connecté, avec un mot de passe haché', async () => {
  const { statut, corps } = await envoyer('register', {
    email: `  ${email.toUpperCase()} `,
    password,
    name: 'Alix',
  });
  assert.equal(statut, 201);
  assert.equal(corps.user.email, email);
  assert.equal(corps.user.role, 'client');
  assert.ok(!JSON.stringify(corps).includes('hash'));

  const { rows } = await sql.query('SELECT password_hash FROM auth.users WHERE email = $1', [email]);
  assert.match(rows[0].password_hash, /^\$argon2id\$/);
  assert.equal((await moi(corps.accessToken)).status, 200);
});

test('une adresse déjà utilisée est refusée', async () => {
  const { statut, corps } = await envoyer('register', { email, password, name: 'Alix' });
  assert.equal(statut, 409);
  assert.equal(corps.code, 'EMAIL_DEJA_UTILISE');
});

test('personne ne peut choisir son rôle à l’inscription', async () => {
  const { statut } = await envoyer('register', { email: `x${email}`, password, name: 'Alix', role: 'admin' });
  assert.equal(statut, 400);
});

test('les saisies invalides sont refusées avec un message en français', async () => {
  for (const [corps, attendu] of [
    [{ email: 'pas un email', password, name: 'Alix' }, /adresse e-mail/],
    [{ email: `y${email}`, password: 'court', name: 'Alix' }, /entre 12 et 128/],
    [{ email: `y${email}`, password, name: '   ' }, /nom/],
    [{ email: `y${email}`, password: { $ne: 1 }, name: 'Alix' }, /mot de passe/],
    ['{ pas du json', /requête/],
  ] as const) {
    const reponse = await envoyer('register', corps, '10.0.0.2');
    assert.equal(reponse.statut, 400);
    assert.equal(reponse.corps.code, 'REQUETE_INVALIDE');
    assert.match(reponse.corps.message, attendu);
  }
});

test('un mauvais mot de passe et un compte inconnu donnent la même réponse', async () => {
  const mauvais = await envoyer('login', { email, password: 'une autre phrase' });
  const inconnu = await envoyer('login', { email: 'inconnu@goodfood.demo', password });
  assert.equal(mauvais.statut, 401);
  assert.deepEqual(mauvais, inconnu);
});

test('le jeton se vérifie avec la seule clé publique et porte le rôle', async () => {
  const { corps } = await envoyer('login', { email, password });
  const cles = await (await fetch(`${adresse}/auth/.well-known/jwks.json`)).json();
  assert.ok(!('d' in cles.keys[0]), 'la clé privée ne doit jamais sortir');

  const { payload } = await jwtVerify(corps.accessToken, createLocalJWKSet(cles), {
    issuer: 'goodfood-auth',
    audience: 'goodfood',
  });
  assert.equal(payload.sub, corps.user.id);
  assert.equal(payload.role, 'client');
});

test('un jeton absent, trafiqué, expiré ou signé par une autre clé est refusé', async () => {
  const signer = (cle: typeof privateKey, expiration: string) =>
    new SignJWT({ role: 'admin' })
      .setProtectedHeader({ alg: 'ES256' })
      .setSubject(randomUUID())
      .setIssuer('goodfood-auth')
      .setAudience('goodfood')
      .setExpirationTime(expiration)
      .sign(cle);
  const autre = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
  const { corps } = await envoyer('login', { email, password });

  for (const jeton of [
    undefined,
    `${corps.accessToken.slice(0, -8)}AAAAAAAA`,
    await signer(privateKey, '-1 minute'),
    await signer(autre, '1 hour'),
  ]) {
    assert.equal((await moi(jeton)).status, 401);
  }
});

test('les essais répétés sont bloqués, sans bloquer les autres adresses', async () => {
  const essai = (ip: string) => envoyer('login', { email: 'x', password: 'x' }, ip);
  for (let i = 0; i < 20; i++) assert.equal((await essai('10.0.0.9')).statut, 400);
  const bloque = await essai('10.0.0.9');
  assert.equal(bloque.statut, 429);
  assert.equal(bloque.corps.code, 'TROP_D_ESSAIS');
  assert.equal((await essai('10.0.0.10')).statut, 400);
});

test('le service est prêt quand la base répond, et une adresse inconnue rend 404', async () => {
  assert.equal((await fetch(`${adresse}/health/ready`)).status, 200);
  assert.equal((await fetch(`${adresse}/auth/rien`)).status, 404);
});
