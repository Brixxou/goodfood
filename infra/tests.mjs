// Lance les tests d'un service dans une base et un espace RabbitMQ à part,
// pour ne pas toucher aux données de l'environnement local : node infra/tests.mjs order
// Avec --couverture, écrit aussi la couverture dans services/<service>/coverage/.
// Environnement démarré requis (node infra/local.mjs).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const node = { tests: 'npm test', couverture: 'npm run test:couverture' };
const SERVICES = {
  auth: { schema: 'auth', ...node },
  order: { schema: 'orders', ...node },
  catalog: {
    schema: 'catalog',
    tests: 'cargo test --locked',
    couverture: 'cargo llvm-cov --locked --lcov --output-path coverage/lcov.info',
  },
  delivery: {
    schema: 'delivery',
    tests: 'uv run pytest',
    couverture: 'uv run pytest --cov=delivery --cov-report=term --cov-report=xml:coverage/coverage.xml',
  },
};
const service = process.argv[2];
if (!Object.hasOwn(SERVICES, service ?? '')) {
  console.error(`Services possibles : ${Object.keys(SERVICES).join(', ')}`);
  process.exit(1);
}
const { schema, tests, couverture } = SERVICES[service];

const racine = fileURLToPath(new URL('..', import.meta.url));
const env = readFileSync(`${racine}/.env`, 'utf8');
const valeur = (nom) => env.match(new RegExp(`^${nom}=(.+)$`, 'm'))[1].trim();
const dans = (conteneur, ...commande) =>
  execFileSync('docker', ['compose', 'exec', '-T', conteneur, ...commande], { cwd: racine, stdio: ['ignore', 'ignore', 'inherit'] });

const espace = `tests_${service}`;
const sql = (base, texte) => dans('postgres', 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-U', 'goodfood', '-d', base, '-c', texte);
sql('goodfood', `DROP DATABASE IF EXISTS ${espace} WITH (FORCE)`);
sql('goodfood', `CREATE DATABASE ${espace}`);
sql(espace, `CREATE SCHEMA ${schema}`);
dans('rabbitmq', 'rabbitmqctl', '-q', 'add_vhost', espace);
dans('rabbitmq', 'rabbitmqctl', '-q', 'set_permissions', '-p', espace, 'goodfood', '.*', '.*', '.*');

mkdirSync(`${racine}/services/${service}/coverage`, { recursive: true });
const { status } = spawnSync(process.argv.includes('--couverture') ? couverture : tests, {
  cwd: `${racine}/services/${service}`,
  shell: true,
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL: `postgres://goodfood:${valeur('POSTGRES_PASSWORD')}@127.0.0.1:5432/${espace}?options=-csearch_path%3D${schema}`,
    RABBITMQ_URL: `amqp://goodfood:${valeur('RABBITMQ_PASSWORD')}@127.0.0.1:5672/${espace}`,
  },
});
dans('rabbitmq', 'rabbitmqctl', '-q', 'delete_vhost', espace);
sql('goodfood', `DROP DATABASE ${espace} WITH (FORCE)`);

// Chaque outil note ses chemins à sa façon : SonarQube les attend depuis la racine du dépôt, montée dans /usr/src.
const dossier = `services/${service}/coverage`;
const reecrire = (fichier, motif, chemin) => {
  const complet = `${racine}/${dossier}/${fichier}`;
  if (!existsSync(complet)) return;
  const debut = racine.replaceAll('\\', '/');
  const depuisRacine = (brut) => {
    const net = brut.replaceAll('\\', '/');
    return net.startsWith(debut) ? net.slice(debut.length) : `services/${service}/${net}`;
  };
  writeFileSync(complet, readFileSync(complet, 'utf8').replace(motif, (_, brut) => chemin(depuisRacine(brut))));
};
if (process.argv.includes('--couverture')) {
  reecrire('lcov.info', /^SF:(.+)$/gm, (chemin) => `SF:${chemin}`);
  reecrire('coverage.xml', /<source>(.+)<\/source>/g, (chemin) => `<source>/usr/src/${chemin}</source>`);
}
process.exit(status ?? 1);
