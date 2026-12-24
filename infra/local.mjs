// Démarre le site et le backend en local : node infra/local.mjs
// Repartir de zéro, données comprises : node infra/local.mjs --vider
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const env = `${racine}/.env`;

function docker(...args) {
  const { status, error } = spawnSync('docker', ['compose', ...args], { cwd: racine, stdio: 'inherit' });
  if (error) console.error('Docker est introuvable. Installe Docker Desktop, puis relance.');
  if (status !== 0) process.exit(status ?? 1);
}

function secret(nom) {
  if (nom !== 'AUTH_PRIVATE_KEY') return randomBytes(18).toString('hex');
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
}

// Complète .env sans toucher aux valeurs déjà présentes.
const actuel = existsSync(env) ? readFileSync(env, 'utf8') : '';
const manquants = readFileSync(`${racine}/.env.example`, 'utf8')
  .split(/\r?\n/)
  .filter((l) => /^\w+=/.test(l))
  .map((l) => l.split('=')[0])
  .filter((nom) => !new RegExp(`^${nom}=.`, 'm').test(actuel));
if (manquants.length) {
  const lignes = manquants.map((nom) => `${nom}=${secret(nom)}`);
  const garde = actuel.split(/\r?\n/).filter((l) => l && !manquants.some((nom) => l.startsWith(`${nom}=`)));
  writeFileSync(env, [...garde, ...lignes, ''].join('\n'), { mode: 0o600 });
}

if (process.argv.includes('--vider')) docker('down', '--volumes');
docker('up', '--build', '--detach', '--wait');
// Git remplace routes.yaml au lieu de le modifier : une passerelle déjà lancée garderait les anciennes routes.
docker('up', '--detach', '--wait', '--force-recreate', '--no-deps', 'passerelle');
console.log('\nPrêt : http://localhost:8080');
console.log('Comptes : client@, cuisine@, livreur@ et admin@goodfood.demo (DEMO_PASSWORD dans .env)');
console.log('RabbitMQ : http://localhost:15672 (utilisateur goodfood, RABBITMQ_PASSWORD dans .env)');
