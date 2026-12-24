// PreToolUse sur les commandes git : trois règles sans exception.
// 1. aucun secret dans un commit ; 2. main n'avance que par pull request ;
// 3. on ne pousse pas du code sans avoir mis à jour le chantier, seule trace que les autres comptes verront.
import {
  brancheCourante, chantiers, entreeHook, fichiersModifies, git, lignes, racineDepuis, secretsDansFichiers,
} from '../outils/lib.mjs';

const refuser = (message) => { process.stderr.write(`${message}\n`); process.exit(2); };

const entree = entreeHook();
const commande = entree.tool_input?.command ?? '';
const sousCommande = (nom) => new RegExp(`\\bgit\\b(?:\\s+-{1,2}[\\w.-]+(?:[= ](?!-)\\S+)?)*\\s+${nom}\\b([^;&|\\n]*)`).exec(commande);
const commit = sousCommande('commit');
const push = sousCommande('push');
if (!commit && !push) process.exit(0);

const racine = racineDepuis(entree.cwd ?? process.cwd());
const branche = brancheCourante(racine);
const mainDistante = git(racine, ['rev-parse', '--verify', '--quiet', 'origin/main']);
// Le système agentique et les .md de la racine se modifient sans chantier, par exemple avec /maj-systeme.
const horsContexte = (fichiers) => fichiers.filter((f) => !/^(contexte|\.claude)\/|^[^/]+\.md$/.test(f));

// « git add . && git commit » : rien n'est encore indexé ici, donc on regarde tout ce qui a changé.
const aExaminer = new Set(commit ? fichiersModifies(racine) : []);
if (push && mainDistante) lignes(git(racine, ['diff', '--name-only', 'origin/main...HEAD'])).forEach((f) => aExaminer.add(f));
const secrets = secretsDansFichiers(racine, [...aExaminer]);
if (secrets.length) {
  refuser(`Refusé, secret détecté :\n${secrets.join('\n')}\nRetire-le du fichier (variable d'environnement, .gitignore). S'il a déjà été poussé, il faut aussi le révoquer.`);
}

if (!push || !mainDistante) process.exit(0); // Le tout premier push crée main.
const arguments_ = push[1];
if (/\s--(delete|tags|dry-run)\b|\s-d\b/.test(arguments_)) process.exit(0);

if (branche === 'main' || /(^|[\s:+])(refs\/heads\/)?main(\s|$)/.test(arguments_)) {
  refuser('Refusé : main n\'avance que par pull request, pour que chaque compte parte d\'une base relue. Crée une branche et pousse-la.');
}

const base = git(racine, ['merge-base', 'origin/main', 'HEAD']);
const enAttente = commit ? fichiersModifies(racine) : [];
const code = horsContexte([...lignes(git(racine, ['diff', '--name-only', `${base}..HEAD`])), ...enAttente]);
if (!code.length) process.exit(0);

const chantier = chantiers(racine).find((c) => c.source === 'local' && c.champs.branche === branche);
if (!chantier) {
  refuser(`Refusé : aucun fichier de contexte/chantiers/ n'a « branche: ${branche} ». Sans lui, les autres comptes ne sauront pas à quoi sert cette branche. Voir le skill chantier.`);
}
if (!enAttente.includes(chantier.fichier)) {
  const dernier = git(racine, ['log', '-1', '--format=%H', `${base}..HEAD`, '--', chantier.fichier]);
  const depuis = dernier ? horsContexte(lignes(git(racine, ['diff', '--name-only', `${dernier}..HEAD`]))) : code;
  if (depuis.length || horsContexte(enAttente).length) {
    refuser(`Refusé : du code a changé depuis la dernière mise à jour de ${chantier.fichier} (${depuis.slice(0, 5).join(', ') || 'changements en cours'}). Mets-le à jour (skill passation), commite, puis pousse.`);
  }
}
