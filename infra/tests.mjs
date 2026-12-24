// Lance les tests de order ou delivery dans une base et un espace RabbitMQ à part,
// pour ne pas toucher aux données de l'environnement local : node infra/tests.mjs order
// Environnement démarré requis (node infra/local.mjs).
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SERVICES = {
  order: { schema: 'orders', commande: 'npm test' },
  delivery: { schema: 'delivery', commande: 'uv run pytest' },
};
const service = process.argv[2];
if (!Object.hasOwn(SERVICES, service ?? '')) {
  console.error(`Services possibles : ${Object.keys(SERVICES).join(', ')}`);
  process.exit(1);
}
const { schema, commande } = SERVICES[service];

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

const { status } = spawnSync(commande, {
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
process.exit(status ?? 1);
