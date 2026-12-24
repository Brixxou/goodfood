// Contrôle du système agentique : configuration, chantiers, décisions, chemins cités, secrets.
// Lancé par la CI et avant de committer un changement dans .claude/ ou contexte/.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUTS, fichiersMd, git, lignes, lireEntete, secretsDansFichiers } from './lib.mjs';

const racine = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '../..');
const erreurs = [];
const lire = (f) => readFileSync(join(racine, f), 'utf8');
const existe = (f) => existsSync(join(racine, f));
const suivis = lignes(git(racine, ['ls-files', '--cached', '--others', '--exclude-standard'])).filter(existe);
const sous = (motif) => suivis.filter((f) => motif.test(f));
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function entete(fichier, requis) {
  const lu = lireEntete(lire(fichier));
  if (!lu) { erreurs.push(`${fichier} : en-tête --- absent ou mal fermé`); return {}; }
  for (const champ of requis) if (!(champ in lu.champs)) erreurs.push(`${fichier} : champ « ${champ} » manquant`);
  return lu.champs;
}

// Réglages : JSON valide et scripts de hooks présents.
try {
  const reglages = JSON.parse(lire('.claude/settings.json'));
  const commandes = [reglages.statusLine, ...Object.values(reglages.hooks ?? {}).flat().flatMap((g) => g.hooks)];
  for (const c of commandes.filter(Boolean)) {
    for (const [, script] of [c.command, ...(c.args ?? [])].join(' ').matchAll(/\$\{CLAUDE_PROJECT_DIR\}\/?"?\/?([\w./-]+)/g)) {
      if (!existe(script)) erreurs.push(`.claude/settings.json : ${script} n'existe pas`);
    }
  }
} catch (e) { erreurs.push(`.claude/settings.json : ${e.message}`); }

// Instructions.
if (lire('CLAUDE.md').split('\n').length > 120) erreurs.push('CLAUDE.md : plus de 120 lignes, déplace le détail dans une règle ou un skill');
for (const f of sous(/^\.claude\/skills\/[^/]+\/SKILL\.md$/)) {
  const c = entete(f, ['name', 'description']);
  if (c.name && c.name !== basename(dirname(f))) erreurs.push(`${f} : name différent du dossier`);
}
for (const f of sous(/^\.claude\/agents\/.+\.md$/)) {
  const c = entete(f, ['name', 'description', 'model']);
  if (/^claude-/.test(c.model ?? '')) erreurs.push(`${f} : version de modèle figée, utilise un alias (opus, sonnet, haiku, inherit)`);
}
for (const f of sous(/^\.claude\/rules\/.+\.md$/)) entete(f, ['paths']);

// Chemins cités entre accents graves dans les instructions.
for (const f of ['CLAUDE.md', ...sous(/^\.claude\/(skills|agents|rules)\/.+\.md$/)]) {
  for (const [, chemin] of lire(f).matchAll(/`((?:node )?(?:\.claude|contexte)\/[\w./-]+)`/g)) {
    if (/AAAA|^contexte\/interruptions/.test(chemin)) continue; // gabarit, ou dossier créé seulement en cas de coupure
    if (!existe(chemin.replace(/^node /, ''))) erreurs.push(`${f} : ${chemin} n'existe pas`);
  }
}

// Chantiers et décisions.
const branches = new Map();
for (const f of fichiersMd(racine, 'contexte/chantiers')) {
  const c = entete(f, ['titre', 'statut', 'branche', 'resume', 'maj']);
  if (c.statut && !STATUTS.includes(c.statut)) erreurs.push(`${f} : statut « ${c.statut} » inconnu (${STATUTS.join(', ')})`);
  if (c.statut === 'en-cours' && !c.branche) erreurs.push(`${f} : un chantier en cours doit nommer sa branche`);
  if (c.maj && !DATE.test(c.maj)) erreurs.push(`${f} : maj doit être au format AAAA-MM-JJ`);
  if (c.branche && ['en-cours', 'bloque'].includes(c.statut)) {
    if (branches.has(c.branche)) erreurs.push(`${f} : la branche ${c.branche} est déjà celle de ${branches.get(c.branche)}`);
    branches.set(c.branche, f);
  }
}
for (const f of fichiersMd(racine, 'contexte/decisions')) {
  const c = entete(f, ['titre', 'statut', 'date']);
  if (c.statut && !['proposee', 'acceptee', 'remplacee'].includes(c.statut)) erreurs.push(`${f} : statut « ${c.statut} » inconnu`);
}

// Manifeste de mise à jour.
try {
  const systeme = JSON.parse(lire('.claude/systeme.json'));
  if (!DATE.test(systeme.verifie_le)) erreurs.push('.claude/systeme.json : verifie_le invalide');
  for (const s of systeme.sources) for (const f of s.regit) if (!existe(f)) erreurs.push(`.claude/systeme.json : ${f} n'existe pas`);
} catch (e) { erreurs.push(`.claude/systeme.json : ${e.message}`); }

erreurs.push(...secretsDansFichiers(racine, suivis));

if (erreurs.length) { console.error(erreurs.map((e) => `✗ ${e}`).join('\n')); process.exit(1); }
console.log('Système agentique : tout est cohérent.');
