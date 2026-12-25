// Des clients qui choisissent un restaurant puis ouvrent son menu, de plus en plus nombreux.
import { check } from 'k6';
import http from 'k6/http';

const API = 'http://passerelle:8080/api/catalog/restaurants';
const VILLES = ['Paris', 'Lyon', 'Marseille', 'Bordeaux', 'Lille'];

export const options = {
  scenarios: {
    clients: {
      executor: 'ramping-arrival-rate',
      timeUnit: '1s',
      startRate: 20,
      preAllocatedVUs: 50,
      maxVUs: 200,
      stages: [
        { duration: '10s', target: 20 },
        { duration: '40s', target: 300 },
        { duration: '160s', target: 300 },
        { duration: '30s', target: 10 },
      ],
    },
  },
  // Le test échoue si la montée en charge se fait au prix d'erreurs ou de lenteurs.
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<500'] },
};

export default function () {
  const ville = VILLES[Math.floor(Math.random() * VILLES.length)];
  const liste = http.get(`${API}?city=${ville}`, { tags: { name: 'liste' } });
  check(liste, { 'des restaurants': (r) => r.status === 200 && r.json('items').length > 0 });
  const restaurants = liste.json('items');
  const { id } = restaurants[Math.floor(Math.random() * restaurants.length)];
  const menu = http.get(`${API}/${id}`, { tags: { name: 'menu' } });
  check(menu, { 'un menu': (r) => r.status === 200 });
}

/** Le résumé que montre « node infra/charge.mjs --resultat ». */
export function handleSummary({ metrics }) {
  // k6 ne sait pas écrire les nombres à la française.
  const nombre = (valeur) => {
    let reste = String(Math.round(valeur));
    let groupes = '';
    for (; reste.length > 3; reste = reste.slice(0, -3)) groupes = ` ${reste.slice(-3)}${groupes}`;
    return reste + groupes;
  };
  const temps = metrics.http_req_duration;
  const erreurs = metrics.http_req_failed;
  const verdict = ({ thresholds }) => (Object.values(thresholds).every(({ ok }) => ok) ? 'OK' : 'RATÉ');
  const lignes = [
    'Mesures de k6 :',
    `  requêtes envoyées      ${nombre(metrics.http_reqs.values.count)}, soit ${nombre(metrics.http_reqs.values.rate)} par seconde en moyenne`,
    `  réponses en erreur     ${(erreurs.values.rate * 100).toFixed(2)} % (moins de 1 % attendu : ${verdict(erreurs)})`,
    `  temps de réponse       ${temps.values.med.toFixed(1)} ms pour la moitié des requêtes`,
    `                         ${temps.values['p(95)'].toFixed(1)} ms pour 95 % (moins de 500 ms attendu : ${verdict(temps)})`,
    `  parcours non lancés    ${nombre(metrics.dropped_iterations?.values.count ?? 0)} faute de clients libres`,
  ];
  return { stdout: `${lignes.join('\n')}\n` };
}
