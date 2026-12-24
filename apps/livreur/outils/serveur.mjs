// Sert la version navigateur pour les tests et relaie /api vers la passerelle.
// Un téléphone appelle la passerelle directement ; un navigateur le refuserait, car l'origine est différente.
import { createReadStream, existsSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../dist-web', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.png': 'image/png' };

createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const relais = request(
      { port: 8080, path: req.url, method: req.method, headers: { ...req.headers, host: 'localhost:8080' } },
      (reponse) => {
        res.writeHead(reponse.statusCode, reponse.headers);
        reponse.pipe(res);
      },
    );
    relais.on('error', () => res.writeHead(502).end());
    req.pipe(relais);
    return;
  }
  const demande = join(site, normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname)));
  const fichier = extname(demande) && existsSync(demande) ? demande : join(site, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
  createReadStream(fichier).pipe(res);
}).listen(8090, '127.0.0.1');
