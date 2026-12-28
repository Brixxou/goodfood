// Parler au cluster de démo, partagé par k8s.mjs, charge.mjs et demo.mjs.
import { spawnSync } from 'node:child_process';
import { racine } from './env.mjs';

/** Lance kubectl dans le cluster goodfood et rend sa sortie. `entree` lui est envoyée. */
export function kubectl(args, entree) {
  // Toujours viser ce cluster : la configuration du poste peut en désigner un autre.
  const { status, stdout } = spawnSync('kubectl', ['--context', 'goodfood', '-n', 'goodfood', ...args], {
    cwd: racine,
    encoding: 'utf8',
    input: entree,
    stdio: [entree === undefined ? 'ignore' : 'pipe', 'pipe', 'inherit'],
  });
  if (status !== 0) {
    console.error('Le cluster ne répond pas comme prévu. Pour le lancer : node infra/k8s.mjs');
    process.exit(1);
  }
  return stdout;
}

export const lire = (...args) => JSON.parse(kubectl(['get', ...args, '-o', 'json']));

/** Un Job ne se relance pas : on retire le précédent, avec les étapes qu'il a laissées. */
export function oublierCharge() {
  kubectl(['delete', 'job', 'charge', '--ignore-not-found']);
  kubectl(['delete', 'events', '--field-selector', 'reason=SuccessfulRescale']);
}

/**
 * Minikube mesure le processeur toutes les minutes : à 15 secondes, l'autoscaler réagit pendant la démo.
 * « minikube start » annule ce réglage : il faut le refaire après chaque démarrage.
 */
export function accelererMesures() {
  const mesures = ['-n', 'kube-system', 'deployment/metrics-server'];
  const chemin = 'jsonpath={.spec.template.spec.containers[0].args}';
  const options = JSON.parse(kubectl(['get', ...mesures, '-o', chemin]));
  const args = options.map((option) => option.replace(/^(--metric-resolution)=.*/, '$1=15s'));
  const conteneur = { name: 'metrics-server', args };
  kubectl(['patch', ...mesures, '-p', JSON.stringify({ spec: { template: { spec: { containers: [conteneur] } } } })]);
  kubectl(['rollout', 'status', ...mesures, '--timeout=3m']);
}
