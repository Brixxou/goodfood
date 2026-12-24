// Rejoue le relais entre deux comptes sur de vrais dépôts git temporaires.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SOURCE = join(dirname(fileURLToPath(import.meta.url)), '../..');
const FAUX_JETON = `ghp_${'a'.repeat(36)}`; // assemblé ici pour ne pas ressembler à un secret dans le fichier
const temporaires = [];
let compteA; let compteB;

const env = {
  ...process.env, CLAUDE_PROJECT_DIR: '', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com',
};
const git = (dossier, ...args) => execFileSync('git', ['-C', dossier, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const ecrire = (dossier, fichier, texte) => { mkdirSync(dirname(join(dossier, fichier)), { recursive: true }); writeFileSync(join(dossier, fichier), texte); };
const lancer = (dossier, script, entree = {}, args = []) =>
  spawnSync('node', [join(dossier, '.claude', script), ...args], { cwd: dossier, encoding: 'utf8', env, input: JSON.stringify({ cwd: dossier, ...entree }) });
const gardeGit = (dossier, command) => lancer(dossier, 'hooks/garde-git.mjs', { tool_name: 'Bash', tool_input: { command } });
const demarrer = (dossier, source = 'startup') => lancer(dossier, 'hooks/demarrage.mjs', { source }).stdout;
const chantier = (branche, resume, statut = 'en-cours') =>
  `---\ntitre: Essai\nstatut: ${statut}\nbranche: ${branche}\nresume: ${resume}\nmaj: 2026-12-24\n---\n\n## Reste à faire\n\nBrancher la fonction total().\n`;
const F = 'contexte/chantiers/90-essai.md';

beforeEach(() => {
  const base = mkdtempSync(join(tmpdir(), 'goodfood-'));
  temporaires.push(base);
  const distant = join(base, 'distant.git');
  compteA = join(base, 'a'); compteB = join(base, 'b');
  execFileSync('git', ['init', '--quiet', '--bare', '-b', 'main', distant], { env });
  mkdirSync(compteA);
  for (const f of ['.claude', 'contexte', 'CLAUDE.md', '.gitignore']) cpSync(join(SOURCE, f), join(compteA, f), { recursive: true });
  rmSync(join(compteA, '.claude/local'), { recursive: true, force: true });
  git(compteA, 'init', '--quiet', '-b', 'main');
  git(compteA, 'add', '-A'); git(compteA, 'commit', '-qm', 'base');
  git(compteA, 'remote', 'add', 'origin', distant); git(compteA, 'push', '-qu', 'origin', 'main');
  execFileSync('git', ['clone', '--quiet', distant, compteB], { env });
});
after(() => temporaires.forEach((d) => rmSync(d, { recursive: true, force: true })));

test('un compte voit le chantier qu\'un autre a poussé sur sa branche', () => {
  git(compteA, 'switch', '-qc', 'essai');
  ecrire(compteA, F, chantier('essai', 'panier à moitié fait'));
  git(compteA, 'add', '-A'); git(compteA, 'commit', '-qm', 'chantier'); git(compteA, 'push', '-qu', 'origin', 'essai');

  const vuParB = demarrer(compteB);
  assert.match(vuParB, /\[en-cours\] Essai : panier à moitié fait .*version lue sur origin\/essai/);

  git(compteB, 'switch', '-q', 'essai');
  assert.match(demarrer(compteB), /Chantier de cette branche[\s\S]*Brancher la fonction total/);
});

test('le démarrage signale un retard sur la branche distante et tient sous le plafond', () => {
  ecrire(compteA, 'a.txt', 'x'); git(compteA, 'add', '-A'); git(compteA, 'commit', '-qm', 'a'); git(compteA, 'push', '-q');
  assert.match(demarrer(compteB), /En retard de 1 commit/);
  git(compteB, 'switch', '-qc', 'long');
  ecrire(compteB, F, `${chantier('long', 'x')}${'texte '.repeat(5000)}`);
  const sortie = demarrer(compteB);
  assert.ok(sortie.length < 10_000);
  assert.match(sortie, /coupé : lis contexte\/chantiers\/90-essai\.md/);
});

test('push direct sur main refusé, y compris par refspec', () => {
  for (const c of ['git push', 'git push origin main', 'git -C . push origin main']) assert.equal(gardeGit(compteA, c).status, 2, c);
  git(compteA, 'switch', '-qc', 'essai');
  for (const c of ['git push origin HEAD:main', 'git push --force origin essai:refs/heads/main']) assert.equal(gardeGit(compteA, c).status, 2, c);
  assert.equal(gardeGit(compteA, 'git push -u origin essai').status, 0, 'branche sans code');
  assert.equal(gardeGit(compteA, 'git status').status, 0);
  assert.equal(gardeGit(compteA, 'git log --grep push').status, 0);
});

test('pousser du code exige un chantier à jour', () => {
  git(compteA, 'switch', '-qc', 'essai');
  ecrire(compteA, 'code.ts', '1'); git(compteA, 'add', '-A'); git(compteA, 'commit', '-qm', 'code');
  assert.match(gardeGit(compteA, 'git push -u origin essai').stderr, /aucun fichier de contexte\/chantiers/);

  ecrire(compteA, F, chantier('essai', 'un')); git(compteA, 'add', '-A'); git(compteA, 'commit', '-qm', 'chantier');
  assert.equal(gardeGit(compteA, 'git push -u origin essai').status, 0);

  ecrire(compteA, 'code.ts', '2'); git(compteA, 'commit', '-qam', 'encore');
  assert.match(gardeGit(compteA, 'git push').stderr, /du code a changé/);

  ecrire(compteA, F, chantier('essai', 'deux'));
  assert.equal(gardeGit(compteA, 'git add -A && git commit -m "maj" && git push').status, 0, 'commit et push enchaînés');
});

test('modifier le système lui-même ne demande pas de chantier', () => {
  git(compteA, 'switch', '-qc', 'maj');
  ecrire(compteA, '.claude/rules/essai.md', '---\npaths:\n  - "x"\n---\n'); ecrire(compteA, 'CLAUDE.md', 'x');
  git(compteA, 'add', '-A'); git(compteA, 'commit', '-qm', 'maj');
  assert.equal(gardeGit(compteA, 'git push -u origin maj').status, 0);
});

test('un secret bloque le commit, sans que sa valeur soit affichée', () => {
  ecrire(compteA, 'config.ts', `const t = "${FAUX_JETON}";\n`);
  const refus = gardeGit(compteA, 'git add . && git commit -m x');
  assert.equal(refus.status, 2);
  assert.match(refus.stderr, /config\.ts:1 : jeton GitHub/);
  assert.ok(!refus.stderr.includes(FAUX_JETON));
  rmSync(join(compteA, 'config.ts'));
  ecrire(compteA, 'config.ts', 'const t = process.env.TOKEN;\n');
  assert.equal(gardeGit(compteA, 'git commit -am x').status, 0);
});

test('coupure par quota : la note est écrite, et le secours pousse le travail pour l\'autre compte', () => {
  git(compteA, 'switch', '-qc', 'essai');
  ecrire(compteA, 'code.ts', 'à moitié');
  assert.equal(lancer(compteA, 'outils/secours.mjs', { error: 'rate_limit' }).status, 0);
  const note = join(compteA, 'contexte/interruptions/essai.md');
  assert.match(readFileSync(note, 'utf8'), /rate_limit[\s\S]*- code\.ts/);

  const secours = lancer(compteA, 'outils/secours.mjs', {}, ['--pousser']);
  assert.equal(secours.status, 0, secours.stderr);
  git(compteB, 'fetch', '-q'); git(compteB, 'switch', '-q', 'essai');
  assert.equal(readFileSync(join(compteB, 'code.ts'), 'utf8'), 'à moitié');
  assert.match(demarrer(compteB), /dernière session sur cette branche a été coupée/);
});

test('secours depuis main : passe par une branche dédiée, et refuse un secret', () => {
  ecrire(compteA, 'fuite.txt', FAUX_JETON);
  assert.equal(lancer(compteA, 'outils/secours.mjs', {}, ['--pousser']).status, 1);
  assert.equal(git(compteA, 'branch', '--show-current'), 'main');
  rmSync(join(compteA, 'fuite.txt'));
  ecrire(compteA, 'ok.txt', 'ok');
  assert.equal(lancer(compteA, 'outils/secours.mjs', {}, ['--pousser']).status, 0);
  assert.match(git(compteA, 'branch', '--show-current'), /^secours\//);
  assert.match(git(compteA, 'ls-remote', '--heads', 'origin'), /refs\/heads\/secours\//);
});

test('coupure sans travail en attente : aucune note', () => {
  lancer(compteA, 'outils/secours.mjs', { error: 'rate_limit' });
  assert.ok(!existsSync(join(compteA, 'contexte/interruptions')));
});

test('quota : Claude est prévenu une seule fois par fenêtre, à partir de 85 %', () => {
  const retour = Math.floor(Date.now() / 1000) + 3600;
  const etat = (p) => lancer(compteA, 'hooks/ligne-etat.mjs', { session_id: 's1', model: { display_name: 'Opus' }, rate_limits: { five_hour: { used_percentage: p, resets_at: retour } } });
  const message = () => lancer(compteA, 'hooks/quota.mjs', { session_id: 's1' }).stdout;
  assert.match(etat(40).stdout, /Opus · main · 5 h 40 %/);
  assert.equal(message(), '');
  assert.match(etat(88).stdout, /→ \/passation/);
  assert.match(message(), /88 % du quota 5 heures/);
  assert.equal(message(), '');
  assert.equal(git(compteA, 'status', '--porcelain'), '', 'les fichiers de quota sont ignorés par git');
  assert.equal(lancer(compteA, 'hooks/quota.mjs', { session_id: 'autre' }).stdout, '');
});

test('le vérificateur accepte ce dépôt et signale un chantier invalide', () => {
  const verifier = () => lancer(compteA, 'outils/verifier.mjs');
  assert.equal(verifier().status, 0, verifier().stderr);
  ecrire(compteA, F, chantier('', 'x', 'fini'));
  assert.match(verifier().stderr, /statut « fini » inconnu/);
  ecrire(compteA, F, chantier('', 'x'));
  assert.match(verifier().stderr, /doit nommer sa branche/);
});
