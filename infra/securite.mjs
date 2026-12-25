// Cherche les secrets oubliés et les failles connues : node infra/securite.mjs
// Échoue sur un secret, ou sur une faille grave (HIGH, CRITICAL) qui a un correctif.
// Avec --images, contrôle aussi les images construites par docker compose build.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { racine } from './env.mjs';

const GITLEAKS = 'zricethezav/gitleaks:v8.30.1';
const TRIVY = 'aquasec/trivy:0.77.0';
const IMAGES = ['auth', 'catalog', 'order', 'delivery', 'web'].map((nom) => `goodfood-${nom}`);
let echecs = 0;
const noms = (fichier) =>
  [...readFileSync(`${racine}/${fichier}`, 'utf8').matchAll(/^(\w+)=/gm)].map(([, nom]) => nom);

function lancer(commande, args, options = {}) {
  const { status, error, stdout } = spawnSync(commande, args, {
    cwd: racine,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'inherit', 'inherit'],
    ...options,
  });
  if (error) {
    console.error(`${commande} est introuvable.`);
    process.exit(1);
  }
  return { ok: status === 0, stdout };
}

function controler(titre, args, options) {
  console.log(`\n▸ ${titre}`);
  const { ok } = lancer('docker', ['run', '--rm', '-i', '-v', `${racine}:/depot:ro`, '-w', '/depot', ...args], options);
  console.log(ok ? 'Rien à signaler.' : 'PROBLÈME TROUVÉ.');
  if (!ok) echecs += 1;
}
// Le cache évite de télécharger la liste des failles à chaque contrôle.
const trivy = (...args) => [
  ...['-v', 'goodfood-trivy:/root/.cache/trivy', '-v', '/var/run/docker.sock:/var/run/docker.sock', TRIVY],
  ...[...args, '--quiet', '--severity', 'HIGH,CRITICAL', '--exit-code', '1'],
];
const failles = ['--ignore-unfixed', '--ignorefile', '.trivyignore.yaml'];
const ignorer = ['node_modules', 'target', '.venv', '.next', 'dist'].flatMap((d) => ['--skip-dirs', `**/${d}`]);

controler('Secrets dans tout l’historique git', [GITLEAKS, 'git', '/depot', '--no-banner', '--redact', '--verbose']);
controler('Dépendances des services et des applications', trivy('fs', '--scanners', 'vuln', ...failles, ...ignorer, '.'));
controler('Dockerfiles', trivy('config', ...ignorer, '--skip-dirs', 'infra/k8s', '.'));

// Les manifestes tels que le cluster les reçoit, une fois assemblés.
const { ok, stdout } = lancer('kubectl', ['kustomize', 'infra/k8s'], { stdio: ['ignore', 'pipe', 'inherit'] });
if (!ok) process.exit(1);
const [volumes, regles] = [trivy('config', '/k8s.yaml'), 'cat > /k8s.yaml && exec trivy "$@"'];
const position = volumes.indexOf(TRIVY);
controler(
  'Déploiement Kubernetes',
  [...volumes.slice(0, position), '--entrypoint', 'sh', TRIVY, '-c', regles, 'trivy', ...volumes.slice(position + 1)],
  { input: stdout, stdio: ['pipe', 'inherit', 'inherit'] },
);

if (process.argv.includes('--images')) {
  for (const image of IMAGES) controler(`Image ${image}`, trivy('image', '--scanners', 'vuln', ...failles, image));

  // Seuls leurs auteurs peuvent les corriger : on compte leurs failles, sans faire échouer le contrôle.
  console.log('\n▸ Images officielles, pour information');
  const compose = lancer('docker', ['compose', '--env-file', '.env.example', 'config', '--images'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, ...Object.fromEntries(noms('.env.example').map((nom) => [nom, 'inutile'])) },
  });
  if (!compose.ok) process.exit(1);
  for (const image of compose.stdout.split('\n').filter((nom) => nom && !nom.startsWith('goodfood-'))) {
    const commande = trivy('image', '--scanners', 'vuln', '--ignore-unfixed', '--format', 'json', image);
    commande.splice(-2, 2);
    const rapport = lancer('docker', ['run', '--rm', ...commande], { stdio: ['ignore', 'pipe', 'inherit'] });
    if (!rapport.ok) process.exit(1);
    const trouvees = (JSON.parse(rapport.stdout).Results ?? []).flatMap((r) => r.Vulnerabilities ?? []);
    const critiques = trouvees.filter(({ Severity }) => Severity === 'CRITICAL').length;
    console.log(`${image} : ${trouvees.length} faille(s) grave(s) corrigeable(s), dont ${critiques} critique(s)`);
  }
}

console.log(echecs ? `\n${echecs} contrôle(s) en échec.` : '\nAucun secret, aucune faille grave corrigeable.');
process.exit(echecs ? 1 : 0);
