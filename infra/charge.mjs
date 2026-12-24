// Lance le test de charge dans le cluster et rend la main : node infra/charge.mjs
// Montrer le résultat, pendant ou après : node infra/charge.mjs --resultat
import { spawnSync } from 'node:child_process';
import { racine } from './env.mjs';

function kubectl(...args) {
  const options = { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] };
  const { status, stdout } = spawnSync('kubectl', ['--context', 'goodfood', '-n', 'goodfood', ...args], options);
  if (status !== 0) {
    console.error('Le cluster ne répond pas. Lance d’abord : node infra/k8s.mjs');
    process.exit(1);
  }
  return stdout;
}
const lire = (...args) => JSON.parse(kubectl('get', ...args, '-o', 'json'));
const heure = (date) => new Date(date).toLocaleTimeString('fr-FR');

if (!process.argv.includes('--resultat')) {
  // Un Job ne se relance pas : on remplace le précédent, et les anciennes étapes ne se mélangent pas aux nouvelles.
  kubectl('delete', 'job', 'charge', '--ignore-not-found');
  kubectl('delete', 'events', '--field-selector', 'reason=SuccessfulRescale');
  const pods = lire('hpa', 'catalog').status.currentReplicas;
  kubectl('apply', '-k', 'infra/k8s/charge');
  kubectl('annotate', 'job', 'charge', `goodfood/pods-au-depart=${pods}`);
  console.log('Charge lancée pour 4 minutes. La suite se passe dans le cluster, ce terminal est libre.');
  console.log('Voir les pods de catalog s’ajouter : kubectl --context goodfood -n goodfood get hpa catalog --watch');
  console.log('Montrer le résultat : node infra/charge.mjs --resultat');
  process.exit();
}

const [job] = lire('jobs', '--field-selector', 'metadata.name=charge').items;
if (!job) {
  console.log('Aucun test de charge. Pour en lancer un : node infra/charge.mjs');
  process.exit();
}
// Le Job échoue si k6 a mesuré trop d'erreurs ou de lenteurs : son résultat se lit quand même.
const fin = job.status.conditions?.find((c) => ['Complete', 'Failed'].includes(c.type) && c.status === 'True');
const etat = fin ? `finie à ${heure(fin.lastTransitionTime)}` : 'en cours';
console.log(`Charge lancée à ${heure(job.status.startTime)}, ${etat}.\n`);

console.log('Pods de catalog :');
const { status } = lire('hpa', 'catalog');
const etapes = lire('events', '--field-selector', 'reason=SuccessfulRescale')
  .items.map(({ message, lastTimestamp, eventTime }) => ({
    quand: lastTimestamp ?? eventTime,
    pods: Number(message.match(/New size: (\d+)/)?.[1]),
  }))
  .sort((a, b) => a.quand.localeCompare(b.quand));
const ligne = (quand, pods) => console.log(`  ${quand}  ${'█'.repeat(pods * 3)} ${pods}`);
ligne(heure(job.status.startTime), Number(job.metadata.annotations['goodfood/pods-au-depart']));
for (const { quand, pods } of etapes) ligne(heure(quand), pods);
const cpu = status.currentMetrics?.[0]?.resource?.current?.averageUtilization;
console.log(`  maintenant : ${status.currentReplicas} pods, processeur à ${cpu ?? '?'} % (objectif 60 %)\n`);

console.log(fin ? kubectl('logs', 'job/charge') : 'Mesures de k6 : disponibles à la fin.');
