// UserPromptSubmit : au-delà de 85 % d'un quota, demande une fois par fenêtre de mettre le chantier à l'abri.
// La valeur vient de la status line, donc du terminal ; ailleurs, ce hook ne dit rien.
import { existsSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { entreeHook, racineDepuis } from '../outils/lib.mjs';

const SEUIL = 85;
const e = entreeHook();
const dossier = join(racineDepuis(e.cwd ?? process.cwd()), '.claude/local');
const fichier = join(dossier, `quota-${(e.session_id ?? '').replace(/[^\w-]/g, '')}.json`);
if (!existsSync(fichier)) process.exit(0);

for (const nom of readdirSync(dossier)) {
  if (nom.startsWith('quota-') && Date.now() - statSync(join(dossier, nom)).mtimeMs > 8 * 86_400_000) unlinkSync(join(dossier, nom));
}

const etat = JSON.parse(readFileSync(fichier, 'utf8'));
const temoin = fichier.replace(/\.json$/, '.dit');
const dejaDit = existsSync(temoin) ? readFileSync(temoin, 'utf8').split('\n') : [];
const alertes = [['5 heures', etat.cinq], ['7 jours', etat.sept]].filter(([nom, f]) =>
  f?.used_percentage >= SEUIL && !(f.resets_at && f.resets_at * 1000 < Date.now()) && !dejaDit.includes(`${nom}@${f.resets_at}`));
if (!alertes.length) process.exit(0);

writeFileSync(temoin, [...dejaDit, ...alertes.map(([nom, f]) => `${nom}@${f.resets_at}`)].join('\n'));
const detail = alertes.map(([nom, f]) => `${Math.round(f.used_percentage)} % du quota ${nom}`).join(', ');
process.stdout.write(`${detail} de cet abonnement est consommé : la session peut être coupée sans préavis. Avant d'entamer une nouvelle partie du travail, applique le skill passation pour qu'un autre compte puisse reprendre, puis continue la demande.\n`);
