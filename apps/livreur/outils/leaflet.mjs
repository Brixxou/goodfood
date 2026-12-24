// Copie Leaflet dans un fichier TypeScript : npm run leaflet
// La carte s'affiche ainsi sans rien télécharger d'autre que ses images.
import { readFileSync, writeFileSync } from 'node:fs';

function texte(nom) {
  const contenu = readFileSync(new URL(`../node_modules/leaflet/dist/${nom}`, import.meta.url), 'utf8');
  // Ces textes sont placés dans une page HTML : une balise fermante la couperait.
  if (/<\/(script|style)/i.test(contenu)) throw new Error(`${nom} contient une balise fermante.`);
  return JSON.stringify(contenu.replace(/^\/\/# sourceMappingURL.*$/m, ''));
}

writeFileSync(
  new URL('../src/carte/leaflet.genere.ts', import.meta.url),
  `// Fichier généré par npm run leaflet, à ne pas modifier.
export const LEAFLET_JS = ${texte('leaflet.js')};
export const LEAFLET_CSS = ${texte('leaflet.css')};
`,
);
