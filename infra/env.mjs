// Les secrets de l'environnement local et de Kubernetes, gardés dans .env.
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const racine = fileURLToPath(new URL('..', import.meta.url));
const env = `${racine}/.env`;

function secret(nom) {
  // SonarQube exige aussi une majuscule et un signe.
  if (nom === 'SONAR_PASSWORD') return `Gf-${randomBytes(18).toString('hex')}`;
  if (nom !== 'AUTH_PRIVATE_KEY') return randomBytes(18).toString('hex');
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
}

/** Complète .env sans toucher aux valeurs déjà présentes, puis les rend. */
export function preparerEnv() {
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
  const lignes = readFileSync(env, 'utf8').matchAll(/^(\w+)=(.*?)\r?$/gm);
  return Object.fromEntries([...lignes].map(([, nom, valeur]) => [nom, valeur]));
}
