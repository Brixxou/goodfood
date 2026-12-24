// Démarre le site et le backend en local : node infra/local.mjs
// Repartir de zéro, données comprises : node infra/local.mjs --vider
import { spawnSync } from 'node:child_process';
import { preparerEnv, racine } from './env.mjs';

function docker(...args) {
  const { status, error } = spawnSync('docker', ['compose', ...args], { cwd: racine, stdio: 'inherit' });
  if (error) console.error('Docker est introuvable. Installe Docker Desktop, puis relance.');
  if (status !== 0) process.exit(status ?? 1);
}

preparerEnv();
if (process.argv.includes('--vider')) docker('down', '--volumes');
docker('up', '--build', '--detach', '--wait');
// Git remplace routes.yaml au lieu de le modifier : une passerelle déjà lancée garderait les anciennes routes.
docker('up', '--detach', '--wait', '--force-recreate', '--no-deps', 'passerelle');
console.log('\nPrêt : http://localhost:8080');
console.log('Comptes : client@, cuisine@, livreur@ et admin@goodfood.demo (DEMO_PASSWORD dans .env)');
console.log('RabbitMQ : http://localhost:15672 (utilisateur goodfood, RABBITMQ_PASSWORD dans .env)');
