// Status line : modèle, contexte, quotas de l'abonnement, branche.
// Écrit aussi le quota dans .claude/local/ pour que quota.mjs puisse prévenir Claude avant la coupure.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brancheCourante, entreeHook, racineDepuis } from '../outils/lib.mjs';

const e = entreeHook();
const racine = racineDepuis(e.workspace?.current_dir ?? e.cwd ?? process.cwd());
const pct = (v) => (typeof v === 'number' ? `${Math.round(v)} %` : null);
const heure = (s) => new Date(s * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const cinq = e.rate_limits?.five_hour;
const sept = e.rate_limits?.seven_day;

const morceaux = [e.model?.display_name, brancheCourante(racine)];
if (pct(e.context_window?.used_percentage)) morceaux.push(`contexte ${pct(e.context_window.used_percentage)}`);
if (pct(cinq?.used_percentage)) morceaux.push(`5 h ${pct(cinq.used_percentage)}${cinq.resets_at ? ` (retour ${heure(cinq.resets_at)})` : ''}`);
if (pct(sept?.used_percentage)) morceaux.push(`7 j ${pct(sept.used_percentage)}`);
if (Math.max(cinq?.used_percentage ?? 0, sept?.used_percentage ?? 0) >= 85) morceaux.push('→ /passation');
process.stdout.write(morceaux.filter(Boolean).join(' · '));

if (e.session_id && (cinq || sept)) {
  try {
    const dossier = join(racine, '.claude/local');
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, `quota-${e.session_id.replace(/[^\w-]/g, '')}.json`), JSON.stringify({ cinq, sept }));
  } catch { /* affichage seul : ne jamais casser la status line */ }
}
