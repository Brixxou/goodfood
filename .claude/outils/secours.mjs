// Met un travail interrompu à l'abri, sans Claude.
// - Lancé par le hook StopFailure (quota atteint, compte déconnecté) : écrit une note d'interruption.
// - Lancé à la main avec --pousser : écrit la note, commite tout et pousse, pour reprendre depuis un autre compte.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  brancheCourante, entreeHook, fichiersModifies, git, nomInterruption, racineDepuis, secretsDansFichiers,
} from './lib.mjs';

const pousser = process.argv.includes('--pousser');
const entree = pousser ? {} : entreeHook();
const racine = racineDepuis(entree.cwd ?? process.cwd());
const quand = new Date().toISOString().slice(0, 16).replace('T', ' ');
let branche = brancheCourante(racine);
const echouer = (message) => { console.error(message); process.exit(1); };

if (pousser) {
  const secrets = secretsDansFichiers(racine, fichiersModifies(racine));
  if (secrets.length) echouer(`Rien n'a été commité, secret détecté :\n${secrets.join('\n')}`);
  if (!branche || branche === 'main') {
    branche = `secours/${quand.replace(/\D/g, '-')}`;
    if (git(racine, ['switch', '--create', branche]) === null) echouer(`Impossible de créer la branche ${branche}.`);
  }
}

const note = nomInterruption(branche);
const modifies = fichiersModifies(racine).filter((f) => f !== note);
const nonPousses = git(racine, ['log', '--oneline', '-10', '@{upstream}..HEAD']);
if (modifies.length || nonPousses) {
  mkdirSync(dirname(join(racine, note)), { recursive: true });
  writeFileSync(join(racine, note), `Coupure le ${quand} UTC (${entree.error ?? 'sauvegarde manuelle'}), branche ${branche}.
Dernier commit : ${git(racine, ['log', '-1', '--format=%h %s']) ?? 'aucun'}
Commits non poussés à ce moment : ${nonPousses ? `\n${nonPousses}` : 'aucun'}
Fichiers en cours, pas forcément cohérents ni testés :
${modifies.slice(0, 30).map((f) => `- ${f}`).join('\n') || '- aucun'}
`);
} else if (pousser) {
  console.log('Rien à sauver : tout est déjà commité et poussé.');
  process.exit(0);
}

if (pousser) {
  if (git(racine, ['add', '--all']) === null
    || git(racine, ['commit', '--quiet', '--message', `WIP : travail interrompu sur ${branche}`]) === null) {
    echouer('Le commit a échoué. Lance git status pour voir pourquoi.');
  }
  if (git(racine, ['push', '--quiet', '--set-upstream', 'origin', branche], { timeout: 60_000 }) === null) {
    echouer(`Commité sur ${branche}, mais le push a échoué. Relance : git push -u origin ${branche}`);
  }
  console.log(`Sauvé et poussé sur ${branche}. Depuis l'autre compte : git fetch, git switch ${branche}, puis ouvre Claude.`);
}
