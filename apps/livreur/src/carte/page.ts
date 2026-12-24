import type { Itineraire } from '../api/client';
import { couleurs } from '../theme';
import { LEAFLET_CSS, LEAFLET_JS } from './leaflet.genere';

const TUILES =
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM' +
  '&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';

/**
 * La carte est une page web autonome, la même sur iPhone et Android, sans clé Google.
 * Sans réseau, le fond disparaît mais le tracé reste, car il est écrit dans la page.
 */
export function pageCarte({ points, source }: Itineraire): string {
  // Seulement des nombres venus du contrat : rien d'exécutable ne peut entrer ici.
  const trace = JSON.stringify(points.map(({ lat, lng }) => [Number(lat), Number(lng)]));
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>Trajet</title>
<style>${LEAFLET_CSS}
html, body, #carte { height: 100%; margin: 0; background: ${couleurs.encart}; }
.repere { display: block; width: max-content; transform: translate(-50%, -130%); padding: 6px 12px;
  border-radius: 999px; font: 700 14px system-ui, sans-serif; box-shadow: 0 2px 8px #0003; }
.depart { background: ${couleurs.blanc}; color: ${couleurs.vert}; }
.arrivee { background: ${couleurs.vert}; color: ${couleurs.blanc}; }
</style></head><body><div id="carte"></div>
<script>${LEAFLET_JS}</script>
<script>
const points = ${trace};
const carte = L.map('carte', { zoomControl: false });
// En haut : le panneau de la course couvre le bas de la carte.
carte.attributionControl.setPrefix(false).setPosition('topright');
L.tileLayer(${JSON.stringify(TUILES)}, { maxZoom: 19, attribution: '© IGN' }).addTo(carte);
const pointilles = ${source === 'secours'} ? '4 12' : null;
L.polyline(points, { color: '${couleurs.blanc}', weight: 10 }).addTo(carte);
const trace = L.polyline(points, { color: '${couleurs.vert}', weight: 6, dashArray: pointilles }).addTo(carte);
const repere = (point, texte, classe) => {
  L.circleMarker(point, { radius: 7, color: '${couleurs.vert}', weight: 4, fillColor: '#fff', fillOpacity: 1 }).addTo(carte);
  const html = '<span class="repere ' + classe + '">' + texte + '</span>';
  L.marker(point, { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html }) }).addTo(carte);
};
repere(points[0], 'Restaurant', 'depart');
repere(points[points.length - 1], 'Client', 'arrivee');
const cadrer = () => carte.invalidateSize() && carte.fitBounds(trace.getBounds(), { paddingTopLeft: [48, 64], paddingBottomRight: [48, 32], maxZoom: 17 });
cadrer();
addEventListener('resize', cadrer);
</script></body></html>`;
}
