// Fonctions partagées par les hooks et les outils. Node seul, aucune dépendance :
// ça doit tourner sur Windows, macOS, Linux et dans les sessions cloud.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const STATUTS = ['a-faire', 'en-cours', 'bloque', 'termine'];
const DOSSIER = 'contexte/chantiers';

/** Lance git et rend sa sortie, ou null si la commande échoue. */
export function git(racine, args, options = {}) {
  try {
    return execFileSync('git', ['-c', 'core.quotepath=false', '-C', racine, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      ...options,
    }).trimEnd();
  } catch {
    return null;
  }
}

export const lignes = (texte) => (texte ? texte.split(/\r?\n/).filter(Boolean) : []);

/** Racine du dépôt (ou du worktree) où Claude travaille. */
export const racineDepuis = (dossier) =>
  git(dossier, ['rev-parse', '--show-toplevel']) ?? process.env.CLAUDE_PROJECT_DIR ?? dossier;

export const brancheCourante = (racine) => git(racine, ['branch', '--show-current']) || null;

/** JSON reçu par un hook sur l'entrée standard ; objet vide s'il n'y en a pas. */
export function entreeHook() {
  if (process.stdin.isTTY) return {};
  const brut = readFileSync(0, 'utf8');
  return brut.trim() ? JSON.parse(brut) : {};
}

/** En-tête « clé: valeur » entre deux lignes ---. Rend null s'il n'y en a pas. */
export function lireEntete(texte) {
  const bloc = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(texte);
  if (!bloc) return null;
  const champs = {};
  for (const ligne of bloc[1].split(/\r?\n/)) {
    const paire = /^([A-Za-z_-]+):\s*(.*)$/.exec(ligne);
    if (paire) champs[paire[1]] = paire[2].replace(/^(["'])(.*)\1$/, '$2').trim();
  }
  return { champs, corps: texte.slice(bloc[0].length) };
}

export function fichiersMd(racine, dossier) {
  const chemin = join(racine, dossier);
  if (!existsSync(chemin)) return [];
  return readdirSync(chemin)
    .filter((nom) => nom.endsWith('.md') && !nom.startsWith('_'))
    .sort()
    .map((nom) => `${dossier}/${nom}`);
}

/**
 * Tous les chantiers, dans leur version la plus à jour.
 * Un chantier avance sur sa branche : tant qu'elle n'est pas fusionnée, main montre
 * une version périmée. On lit donc aussi les branches distantes non fusionnées, et la
 * version de la branche propriétaire l'emporte.
 */
export function chantiers(racine) {
  const courante = brancheCourante(racine);
  const trouves = new Map();
  for (const fichier of fichiersMd(racine, DOSSIER)) {
    const texte = readFileSync(join(racine, fichier), 'utf8');
    trouves.set(fichier, { fichier, source: 'local', texte, ...(lireEntete(texte) ?? { champs: {} }) });
  }
  const refs = lignes(
    git(racine, ['for-each-ref', '--sort=-committerdate', '--count=40', '--no-merged=origin/main',
      '--format=%(refname:short)', 'refs/remotes/origin']),
  );
  for (const ref of refs) {
    const branche = ref.replace(/^origin\//, '');
    if (branche === courante || branche === 'main' || branche === 'HEAD') continue;
    for (const fichier of lignes(git(racine, ['ls-tree', '--name-only', ref, `${DOSSIER}/`]))) {
      if (!fichier.endsWith('.md')) continue;
      const texte = git(racine, ['show', `${ref}:${fichier}`]);
      const lu = texte && lireEntete(texte);
      if (lu?.champs.branche === branche) trouves.set(fichier, { fichier, source: ref, texte, ...lu });
    }
  }
  return [...trouves.values()].sort((a, b) => a.fichier.localeCompare(b.fichier));
}

export const nomInterruption = (branche) =>
  `contexte/interruptions/${(branche ?? 'sans-branche').replace(/[^\w.-]+/g, '-')}.md`;

// Formes reconnaissables seulement : un motif large bloquerait des commits légitimes.
const SECRETS = [
  ['clé ou jeton Anthropic', /sk-ant-[a-z0-9]+-[\w-]{20,}/],
  ['jeton GitHub', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{50,})/],
  ['clé AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['clé Google', /\bAIza[\w-]{35}\b/],
  ['jeton Slack', /\bxox[abpr]-[\w-]{20,}/],
  ['clé Stripe', /\b[rs]k_live_[A-Za-z0-9]{20,}/],
  ['clé privée', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
];

export function secretsDans(texte) {
  const alertes = [];
  texte.split(/\r?\n/).forEach((ligne, i) => {
    for (const [nom, motif] of SECRETS) if (motif.test(ligne)) alertes.push({ ligne: i + 1, nom });
  });
  return alertes;
}

/** Cherche des secrets dans des fichiers du dépôt. Ne rend jamais la valeur trouvée. */
export function secretsDansFichiers(racine, fichiers) {
  const alertes = [];
  for (const fichier of fichiers) {
    const chemin = join(racine, fichier);
    if (!existsSync(chemin)) continue;
    const infos = statSync(chemin);
    if (!infos.isFile() || infos.size > 2_000_000) continue;
    if (/(^|\/)\.env(\.(?!example$|exemple$)[^/]*)?$/.test(fichier)) alertes.push(`${fichier} : fichier d'environnement`);
    for (const { ligne, nom } of secretsDans(readFileSync(chemin, 'utf8'))) alertes.push(`${fichier}:${ligne} : ${nom}`);
  }
  return alertes;
}

/** Fichiers modifiés, ajoutés ou non suivis (hors .gitignore). */
export function fichiersModifies(racine) {
  return [...new Set([
    ...lignes(git(racine, ['diff', '--name-only', 'HEAD'])),
    ...lignes(git(racine, ['diff', '--name-only', '--cached'])),
    ...lignes(git(racine, ['ls-files', '--others', '--exclude-standard'])),
  ])];
}

export const joursDepuis = (date) => Math.floor((Date.now() - Date.parse(date)) / 86_400_000);
