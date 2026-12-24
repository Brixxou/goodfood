// Déploie tout GoodFood sur Minikube : node infra/k8s.mjs
// Repartir d'un cluster vide, données comprises : node infra/k8s.mjs --vider
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { preparerEnv, racine } from './env.mjs';

const CLUSTER = 'goodfood';
const SERVICES = ['auth', 'catalog', 'order', 'delivery', 'web'];

/** Lance une commande et s'arrête si elle échoue. `lire` rend sa sortie, `entree` lui est envoyée. */
function lancer(commande, args, { lire = false, entree } = {}) {
  const { status, error, stdout } = spawnSync(commande, args, {
    cwd: racine,
    input: entree,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: [entree === undefined ? 'ignore' : 'pipe', lire ? 'pipe' : 'inherit', 'inherit'],
  });
  if (error) console.error(`${commande} est introuvable. Il faut Docker, minikube et kubectl.`);
  if (status !== 0) process.exit(status ?? 1);
  return stdout;
}
const minikube = (args, options) => lancer('minikube', ['-p', CLUSTER, ...args], options);
// Toujours viser ce cluster : la configuration du poste peut en désigner un autre.
const kubectl = (args, options) => lancer('kubectl', ['--context', CLUSTER, ...args], options);
const etape = (texte) => console.log(`\n▸ ${texte}`);

const appliquer = (objet) =>
  kubectl(['-n', CLUSTER, 'apply', '-f', '-'], { entree: typeof objet === 'string' ? objet : JSON.stringify(objet) });
// Par l'entrée standard : un secret sur la ligne de commande serait visible des autres programmes.
const secret = (name, cles) =>
  appliquer({
    apiVersion: 'v1',
    kind: 'Secret',
    metadata: { name },
    data: Object.fromEntries(cles.map((cle) => [cle, Buffer.from(env[cle]).toString('base64')])),
  });

const env = preparerEnv();

etape('Images des services');
// Sinon Docker ajoute la date de construction, et chaque image semble avoir changé.
process.env.BUILDX_NO_DEFAULT_ATTESTATIONS = '1';
lancer('docker', ['compose', 'build', ...SERVICES]);
// Le port 8080 et la mémoire ne suffisent pas pour les deux environnements. Les données de Compose sont gardées.
lancer('docker', ['compose', 'stop']);

etape('Cluster');
if (process.argv.includes('--vider')) minikube(['delete']);
// La passerelle (port 30080 du cluster) répond sur le port 8080 du poste, y compris au téléphone du livreur.
minikube(['start', '--driver=docker', '--cpus=no-limit', '--memory=4g', '--ports=8080:30080']);
minikube(['addons', 'enable', 'metrics-server']);
// Minikube mesure le processeur toutes les minutes : à 15 secondes, l'autoscaler réagit pendant la démo.
const mesures = ['-n', 'kube-system', 'deployment/metrics-server'];
const options = JSON.parse(
  kubectl(['get', ...mesures, '-o', 'jsonpath={.spec.template.spec.containers[0].args}'], { lire: true }),
);
const args = options.map((option) => option.replace(/^(--metric-resolution)=.*/, '$1=15s'));
const conteneur = { name: 'metrics-server', args };
kubectl(['patch', ...mesures, '-p', JSON.stringify({ spec: { template: { spec: { containers: [conteneur] } } } })]);

etape('Copie des images dans le cluster');
// Une version par contenu : seuls les services modifiés sont copiés et redémarrés.
const manifestes = kubectl(['kustomize', 'infra/k8s'], { lire: true }).replace(
  /image: goodfood-(\w+)$/gm,
  (_, service) => {
    const id = lancer('docker', ['image', 'inspect', '-f', '{{.Id}}', `goodfood-${service}`], { lire: true });
    const image = `goodfood-${service}:${id.trim().replace('sha256:', '').slice(0, 12)}`;
    lancer('docker', ['tag', `goodfood-${service}`, image]);
    return `image: ${image}`;
  },
);
const charge = kubectl(['kustomize', 'infra/k8s/charge'], { lire: true });
const presentes = minikube(['image', 'ls'], { lire: true });
const images = new Set([...`${manifestes}\n${charge}`.matchAll(/image: (\S+)/g)].map(([, image]) => image));
for (const image of images) {
  if (presentes.includes(`/${image}\n`)) continue;
  // Les images publiques passent aussi par ici : le cluster fonctionne ensuite sans Internet.
  if (!lancer('docker', ['image', 'ls', '-q', image], { lire: true })) lancer('docker', ['pull', '-q', image]);
  console.log(image);
  minikube(['image', 'load', image]);
}

etape('Déploiement');
kubectl(['apply', '-f', 'infra/k8s/espace.yaml']);
const base = ['AUTH', 'CATALOG', 'ORDER', 'DELIVERY'].map((service) => `${service}_DB_PASSWORD`);
secret('secrets-postgres', ['POSTGRES_PASSWORD', ...base]);
secret('secrets', [...base, 'RABBITMQ_PASSWORD', 'AUTH_PRIVATE_KEY', 'DEMO_PASSWORD']);
appliquer({
  apiVersion: 'v1',
  kind: 'ConfigMap',
  metadata: { name: 'postgres-schemas' },
  data: { '01-schemas.sh': readFileSync(`${racine}/infra/postgres/01-schemas.sh`, 'utf8').replaceAll('\r', '') },
});
appliquer(manifestes);
const deploiements = [...SERVICES, 'passerelle'].map((nom) => `deployment/${nom}`);
for (const objet of ['statefulset/postgres', 'statefulset/rabbitmq', ...deploiements]) {
  kubectl(['-n', CLUSTER, 'rollout', 'status', objet, '--timeout=5m']);
}
// L'autoscaler attend ses premières mesures : lancer la charge avant ne montrerait rien.
kubectl(['-n', CLUSTER, 'wait', 'hpa/catalog', '--for=condition=ScalingActive', '--timeout=3m']);

console.log('\nPrêt : http://localhost:8080');
console.log(`Suivre les pods : kubectl --context ${CLUSTER} -n ${CLUSTER} get pods --watch`);
console.log('Test de charge : node infra/charge.mjs');
console.log(`Arrêter : minikube stop -p ${CLUSTER}`);
