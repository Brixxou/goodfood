// Remet la démo à zéro et vérifie que tout est prêt : node infra/demo.mjs
// Les commandes, les courses et les comptes créés pendant une démo sont effacés. Les restaurants restent.
import { accelererMesures, kubectl, lire, oublierCharge } from './cluster.mjs';
import { preparerEnv } from './env.mjs';

const { DEMO_PASSWORD: password } = preparerEnv();
const APPLICATIONS = ['auth', 'catalog', 'order', 'delivery', 'web', 'passerelle'];

console.log('Remise à zéro…');
oublierCharge();
accelererMesures();
// Avant de rallumer delivery : il créerait les courses des anciennes commandes.
for (const file of ['delivery.commandes', 'order.livraisons']) {
  kubectl(['exec', 'rabbitmq-0', '--', 'rabbitmqctl', '-q', 'purge_queue', file]);
}
kubectl(['scale', 'deployment/delivery', '--replicas=1']);
for (const nom of APPLICATIONS) kubectl(['rollout', 'status', `deployment/${nom}`, '--timeout=2m']);
const psql = 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"';
kubectl(
  ['exec', '-i', 'postgres-0', '--', 'sh', '-c', psql],
  `BEGIN;
   TRUNCATE orders.orders, orders.payments, orders.outbox, orders.received_events;
   TRUNCATE delivery.deliveries, delivery.ready_orders, delivery.outbox, delivery.received_events;
   DELETE FROM auth.users WHERE email NOT LIKE '%@goodfood.demo';
   COMMIT;`,
);

/** Appelle le site comme un navigateur. Rend le problème rencontré, ou rien. */
async function essayer(chemin, options) {
  try {
    const reponse = await fetch(`http://localhost:8080${chemin}`, { ...options, signal: AbortSignal.timeout(10_000) });
    return reponse.ok ? '' : `réponse ${reponse.status}`;
  } catch {
    return 'ne répond pas';
  }
}
const connexion = (compte) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: `${compte}@goodfood.demo`, password }),
});

const controles = [
  ['Site', await essayer('/')],
  ['Restaurants', await essayer('/api/catalog/restaurants?city=Paris')],
];
for (const compte of ['client', 'cuisine', 'livreur', 'admin']) {
  controles.push([`Compte ${compte}@goodfood.demo`, await essayer('/api/auth/login', connexion(compte))]);
}
// L'itinéraire vient de l'IGN : sans Internet, le livreur n'a pas de trajet. Même calcul que pendant la démo.
const trajet = `
import asyncio, httpx, logging
from delivery.configuration import lire_configuration
from delivery.itineraires import Itineraires
from delivery.modeles import Adresse, Position
async def essai():
    async with httpx.AsyncClient() as http:
        arrivee = Adresse(street="10 rue de Rivoli", postalCode="75004", city="Paris")
        depart = Position(lat=48.8566, lng=2.3522)
        return await Itineraires(lire_configuration().cartes_url, http).calculer(depart, arrivee)
logging.disable()
try:
    print(asyncio.run(essai()).source)
except Exception:
    print("aucun")
`;
const source = kubectl(['exec', 'deployment/delivery', '-c', 'app', '--', 'python', '-c', trajet]).trim();
const reseau = source === 'fournisseur' ? '' : 'pas de réponse de l’IGN, vérifie Internet (partage de connexion du téléphone)';
controles.push(['Itinéraire du livreur', reseau]);
const { currentReplicas: pods, currentMetrics } = lire('hpa', 'catalog').status;
controles.push(['Mesure du processeur de catalog', currentMetrics?.[0]?.resource?.current ? '' : 'attends 30 secondes']);
controles.push(['catalog à 2 pods', pods === 2 ? '' : `encore ${pods}, attends 2 à 3 minutes`]);

console.log();
for (const [nom, probleme] of controles) console.log(`${probleme ? '✗' : '✓'} ${nom}${probleme && ` : ${probleme}`}`);
const prets = controles.every(([, probleme]) => !probleme);
console.log(prets ? '\nTout est prêt. Le déroulé est dans docs/soutenance/demo.md' : '\nPas prêt : corrige, puis relance.');
process.exitCode = prets ? 0 : 1;
