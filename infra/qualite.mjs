// Mesure la qualité du code avec SonarQube : node infra/qualite.mjs
// Il faut Docker, Node, uv, Rust et cargo-llvm-cov. Sans rejouer les tests : ajouter --sans-tests
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { preparerEnv, racine } from './env.mjs';

const SONAR = 'http://localhost:9000';
const PROJET = 'goodfood';
// La quality gate porte sur tout le code, pas seulement sur le code récent.
const EXIGENCES = [
  { metric: 'software_quality_security_rating', op: 'GT', error: 1, nom: 'Sécurité', note: true },
  { metric: 'software_quality_reliability_rating', op: 'GT', error: 1, nom: 'Fiabilité', note: true },
  { metric: 'software_quality_maintainability_rating', op: 'GT', error: 1, nom: 'Maintenabilité', note: true },
  { metric: 'security_hotspots_reviewed', op: 'LT', error: 100, nom: 'Points sensibles relus' },
  { metric: 'coverage', op: 'LT', error: 80, nom: 'Couverture des services' },
  { metric: 'duplicated_lines_density', op: 'GT', error: 3, nom: 'Code dupliqué' },
];

function lancer(commande, args, options = {}) {
  const { status, error, stdout } = spawnSync(commande, args, {
    cwd: racine,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', options.lire ? 'pipe' : 'inherit', 'inherit'],
    ...options,
  });
  if (error) console.error(`${commande} est introuvable.`);
  if (status !== 0) process.exit(status ?? 1);
  return stdout;
}
const etape = (texte) => console.log(`\n▸ ${texte}`);

const { SONAR_PASSWORD } = preparerEnv();
const compose = (...args) => ['compose', '-f', 'infra/qualite/compose.yaml', ...args];

if (!process.argv.includes('--sans-tests')) {
  etape('Tests et couverture des services');
  lancer('docker', ['compose', 'up', '--detach', '--wait', 'postgres', 'rabbitmq']);
  for (const service of ['auth', 'order', 'catalog', 'delivery']) {
    const dossier = `${racine}/services/${service}`;
    if (existsSync(`${dossier}/package.json`) && !existsSync(`${dossier}/node_modules`)) {
      lancer('npm ci', [], { cwd: dossier, shell: true });
    }
    lancer(process.execPath, ['infra/tests.mjs', service, '--couverture']);
  }
  const catalog = `${racine}/services/catalog`;
  mkdirSync(`${catalog}/coverage`, { recursive: true });
  const clippy = ['clippy', '--all-targets', '--locked', '--message-format=json'];
  writeFileSync(`${catalog}/coverage/clippy.json`, lancer('cargo', clippy, { cwd: catalog, lire: true }));
}

etape('SonarQube');
lancer('docker', compose('up', '--build', '--detach', '--wait'));

/** Appelle l'API de SonarQube. Lire par défaut, écrire si `corps` est donné. */
async function api(chemin, corps, motDePasse = SONAR_PASSWORD) {
  const reponse = await fetch(`${SONAR}/api/${chemin}`, {
    method: corps ? 'POST' : 'GET',
    headers: { authorization: `Basic ${Buffer.from(`admin:${motDePasse}`).toString('base64')}` },
    body: corps && new URLSearchParams(corps),
  });
  const texte = await reponse.text();
  if (!reponse.ok) throw new Error(`SonarQube, ${chemin} : ${reponse.status} ${texte}`);
  return texte ? JSON.parse(texte) : undefined;
}

// Une installation neuve a le mot de passe « admin » : on le remplace tout de suite.
if (!(await api('authentication/validate')).valid) {
  if (!(await api('authentication/validate', undefined, 'admin')).valid) {
    console.error('SonarQube a été installé avec un autre .env. Pour repartir de zéro :');
    console.error('docker compose -f infra/qualite/compose.yaml down --volumes');
    process.exit(1);
  }
  await api('users/change_password', { login: 'admin', previousPassword: 'admin', password: SONAR_PASSWORD }, 'admin');
}

if (!(await api(`projects/search?projects=${PROJET}`)).components.length) {
  await api('projects/create', { project: PROJET, name: 'GoodFood', mainBranch: 'main' });
}
if (!(await api('qualitygates/list')).qualitygates.some(({ name }) => name === 'GoodFood')) {
  await api('qualitygates/create', { name: 'GoodFood' });
}
for (const { id } of (await api('qualitygates/show?name=GoodFood')).conditions ?? []) {
  await api('qualitygates/delete_condition', { id });
}
for (const { metric, op, error } of EXIGENCES) {
  await api('qualitygates/create_condition', { gateName: 'GoodFood', metric, op, error });
}
await api('qualitygates/select', { gateName: 'GoodFood', projectKey: PROJET });

etape('Analyse');
await api('user_tokens/revoke', { name: 'analyse' });
const { token } = await api('user_tokens/generate', { name: 'analyse' });
const { status } = spawnSync(
  'docker',
  compose(
    ...['run', '--rm', 'scanner'],
    ...['-Dsonar.qualitygate.wait=true', '-Dsonar.qualitygate.timeout=300'],
  ),
  { cwd: racine, stdio: 'inherit', env: { ...process.env, SONAR_TOKEN: token } },
);

const cles = [...EXIGENCES.map(({ metric }) => metric), 'ncloc', 'software_quality_maintainability_issues'];
const { component } = await api(`measures/component?component=${PROJET}&metricKeys=${cles.join()}`);
const mesure = (cle) => component.measures.find(({ metric }) => metric === cle)?.value;
etape('Résultat');
const tableau = ['| SonarQube | Mesure | Attendu |', '|---|---|---|'];
for (const { metric, op, error, nom, note } of EXIGENCES) {
  const valeur = mesure(metric);
  const lisible = note ? 'ABCDE'[Number(valeur) - 1] : valeur ? `${valeur} %` : 'aucun';
  const attendu = note ? 'A' : `${op === 'LT' ? 'au moins' : 'au plus'} ${error} %`;
  console.log(`${nom.padEnd(26)} ${lisible.padEnd(8)} (attendu : ${attendu})`);
  tableau.push(`| ${nom} | ${lisible} | ${attendu} |`);
}
console.log(`${mesure('ncloc')} lignes de code analysées.`);
// Dans la CI, le résultat s'affiche sur la page du contrôle.
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${tableau.join('\n')}\n`);
console.log(`\nQuality gate ${status === 0 ? 'passée' : 'NON PASSÉE'}. Détail : ${SONAR}/dashboard?id=${PROJET}`);
console.log('Compte : admin, mot de passe SONAR_PASSWORD dans .env');
process.exit(status ?? 1);
