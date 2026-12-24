// Compare les docs officielles à la dernière version vérifiée, section par section.
//   node .claude/outils/veille.mjs                 liste ce qui a changé
//   node .claude/outils/veille.mjs --enregistrer   enregistre l'état actuel comme vérifié
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const chemin = (nom) => fileURLToPath(new URL(`../${nom}`, import.meta.url));
const lireJson = (nom, defaut) => { try { return JSON.parse(readFileSync(chemin(nom), 'utf8')); } catch { return defaut; } };
const systeme = lireJson('systeme.json');
const empreintes = lireJson('empreintes.json', {});
const enregistrer = process.argv.includes('--enregistrer');

// curl plutôt que fetch : il respecte le proxy des sessions cloud, et il est livré avec Windows, macOS et Linux.
function telecharger(url) {
  return execFileSync('curl', ['--silent', '--show-error', '--fail', '--location', '--max-time', '40', url],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Empreinte de chaque section ## et ###, en ignorant les titres placés dans des blocs de code. */
function sections(texte) {
  const resultat = {};
  let titre = '(début)';
  let corps = [];
  let dansCode = false;
  const clore = () => {
    let cle = titre;
    for (let n = 2; cle in resultat; n += 1) cle = `${titre} (${n})`;
    resultat[cle] = createHash('sha256').update(corps.join('\n').replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 10);
  };
  for (const ligne of texte.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(ligne)) dansCode = !dansCode;
    if (!dansCode && /^#{2,3} /.test(ligne)) { clore(); titre = ligne.trim(); corps = []; } else corps.push(ligne);
  }
  clore();
  return resultat;
}

const nouvelles = {};
let changements = 0;
let echecs = 0;
for (const { url, regit } of systeme.sources) {
  let actuelles;
  try {
    actuelles = sections(telecharger(url));
  } catch (erreur) {
    echecs += 1;
    nouvelles[url] = empreintes[url];
    console.log(`\n${url}\n  injoignable : ${String(erreur.stderr || erreur.message).trim().split('\n')[0]}`);
    continue;
  }
  nouvelles[url] = actuelles;
  const avant = empreintes[url] ?? {};
  const lignes = [
    ...Object.keys(actuelles).filter((t) => !(t in avant)).map((t) => `  + ${t}`),
    ...Object.keys(actuelles).filter((t) => t in avant && avant[t] !== actuelles[t]).map((t) => `  ~ ${t}`),
    ...Object.keys(avant).filter((t) => !(t in actuelles)).map((t) => `  - ${t}`),
  ];
  if (!lignes.length) continue;
  changements += lignes.length;
  if (!enregistrer) console.log(`\n${url}\n  concerne : ${regit.join(', ')}\n${lignes.join('\n')}`);
}

// Un nouvel Opus se voit à l'apparition de son guide de prompting dans l'index.
const versionDe = (nom) => (nom.match(/\d+/g) ?? []).map(Number);
const plusRecent = (a, b) => { const [x, y] = [versionDe(a), versionDe(b)]; return x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0); };
try {
  const guides = [...new Set(telecharger(systeme.index_modeles).match(/prompting-claude-opus-\d+(?:-\d+)?/g) ?? [])].sort(plusRecent);
  const dernier = guides.at(-1);
  if (dernier && plusRecent(dernier, systeme.guide_modele) > 0) {
    changements += 1;
    console.log(`\nNouveau modèle : ${dernier} est paru, le système suit encore ${systeme.guide_modele}.`);
  }
} catch { echecs += 1; console.log('\nIndex des modèles injoignable.'); }

if (enregistrer) {
  if (echecs) { console.error(`\n${echecs} page(s) injoignable(s) : rien n'est enregistré.`); process.exit(1); }
  systeme.verifie_le = new Date().toISOString().slice(0, 10);
  writeFileSync(chemin('empreintes.json'), `${JSON.stringify(nouvelles, null, 1)}\n`);
  writeFileSync(chemin('systeme.json'), `${JSON.stringify(systeme, null, 2)}\n`);
  console.log(`État enregistré, vérifié le ${systeme.verifie_le}.`);
} else {
  console.log(changements ? `\n${changements} changement(s) depuis le ${systeme.verifie_le}.` : `\nRien n'a changé depuis le ${systeme.verifie_le}.`);
  if (echecs) process.exitCode = 1;
}
