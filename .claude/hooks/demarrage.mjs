// SessionStart : donne à Claude l'état réel du projet, quel que soit le compte qui ouvre la session.
// Rien n'est stocké : tout est recalculé depuis git et contexte/, donc rien ne se périme.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  brancheCourante, chantiers, entreeHook, fichiersMd, fichiersModifies, git, joursDepuis,
  lireEntete, nomInterruption, racineDepuis,
} from '../outils/lib.mjs';

const PLAFOND = 9500; // Claude Code coupe la sortie d'un hook à 10 000 caractères.
const entree = entreeHook();
const racine = racineDepuis(entree.cwd ?? process.cwd());
const sortie = [];

const aUnDistant = Boolean(git(racine, ['remote', 'get-url', 'origin']));
let fetchOk = false;
if (aUnDistant && entree.source !== 'compact') {
  fetchOk = git(racine, ['fetch', '--prune', '--quiet', 'origin'], { timeout: 12_000 }) !== null;
}

const branche = brancheCourante(racine);
sortie.push('# État du projet (calculé à l\'instant depuis git et contexte/)', '');
sortie.push(`Branche : ${branche ?? 'aucune (HEAD détachée)'}`);

const ecart = git(racine, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}']);
if (ecart) {
  const [avance, retard] = ecart.split(/\s+/).map(Number);
  if (retard) sortie.push(`En retard de ${retard} commit(s) sur origin/${branche} : quelqu'un a poussé depuis. Récupère-les avant de modifier des fichiers.`);
  if (avance) sortie.push(`${avance} commit(s) pas encore poussés : les autres comptes ne les voient pas.`);
}
const surMain = branche !== 'main' && git(racine, ['rev-list', '--count', 'HEAD..origin/main']);
if (surMain && surMain !== '0') sortie.push(`origin/main a ${surMain} commit(s) que cette branche n'a pas.`);
if (aUnDistant && entree.source !== 'compact' && !fetchOk) sortie.push('git fetch a échoué : l\'état des autres branches peut dater.');
if (!aUnDistant) sortie.push('Pas de dépôt distant : les autres comptes ne voient rien de ce travail.');

const modifies = fichiersModifies(racine);
if (modifies.length) {
  sortie.push(`Fichiers non commités (${modifies.length}) : ${modifies.slice(0, 12).join(', ')}${modifies.length > 12 ? '…' : ''}`);
}

const tous = chantiers(racine);
const ordre = { 'en-cours': 0, bloque: 1, 'a-faire': 2 };
const ouverts = tous.filter((c) => c.champs.statut in ordre)
  .sort((a, b) => ordre[a.champs.statut] - ordre[b.champs.statut] || a.fichier.localeCompare(b.fichier));
sortie.push('', '## Chantiers ouverts');
for (const c of ouverts) {
  const { statut, titre, resume, branche: b, pris_par, maj } = c.champs;
  const details = [b && `branche ${b}`, pris_par && `pris par ${pris_par}`, maj && `maj ${maj}`].filter(Boolean).join(', ');
  sortie.push(`- [${statut}] ${titre} : ${resume} (${c.fichier}${details ? `, ${details}` : ''}${c.source === 'local' ? '' : `, version lue sur ${c.source}`})`);
}
if (!ouverts.length) sortie.push('Aucun.');
const finis = tous.length - ouverts.length;
if (finis) sortie.push(`${finis} chantier(s) terminé(s).`);

const decisions = fichiersMd(racine, 'contexte/decisions').map((f) => ({ f, e: lireEntete(readFileSync(join(racine, f), 'utf8')) }));
if (decisions.length) {
  sortie.push('', '## Décisions (à ouvrir quand elles touchent la tâche)');
  for (const { f, e } of decisions) if (e?.champs.statut !== 'remplacee') sortie.push(`- [${e?.champs.statut}] ${e?.champs.titre} (${f})`);
}

const interruption = nomInterruption(branche);
if (existsSync(join(racine, interruption))) {
  sortie.push('', '## La dernière session sur cette branche a été coupée',
    readFileSync(join(racine, interruption), 'utf8').slice(0, 1500),
    `Vérifie l'état réel du code, reprends le chantier, puis supprime ${interruption}.`);
}

try {
  const systeme = JSON.parse(readFileSync(join(racine, '.claude/systeme.json'), 'utf8'));
  const age = joursDepuis(systeme.verifie_le);
  if (age > systeme.jours_entre_verifications) {
    sortie.push('', `Le système agentique a été vérifié il y a ${age} jours. Signale-le en une phrase : /maj-systeme le compare aux docs officielles.`);
  }
} catch { /* fichier absent : verifier.mjs le dira */ }

const mien = branche && tous.find((c) => c.source === 'local' && c.champs.branche === branche && c.champs.statut !== 'termine');
if (mien) {
  const reste = PLAFOND - sortie.join('\n').length - 200;
  sortie.push('', `## Chantier de cette branche (${mien.fichier})`, mien.corps.trim().slice(0, Math.max(0, reste)));
  if (mien.corps.trim().length > reste) sortie.push(`[coupé : lis ${mien.fichier}]`);
}
process.stdout.write(`${sortie.join('\n').slice(0, PLAFOND)}\n`);
