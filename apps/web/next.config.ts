import { join } from 'node:path';
import type { NextConfig } from 'next';

// Le thème est partagé avec l'application mobile, dans apps/theme.
const racine = join(import.meta.dirname, '..');

const configuration: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: racine,
  turbopack: { root: racine },
  poweredByHeader: false,
  headers: async () => [
    {
      source: '/:chemin*',
      headers: [
        // Le navigateur ne devine pas le type d'un fichier, et aucun autre site ne peut afficher celui-ci.
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
  ],
  // Avec npm run dev, le site n'est pas derrière la passerelle : il lui transmet lui-même /api.
  rewrites: async () =>
    process.env.NODE_ENV === 'development'
      ? [{ source: '/api/:chemin*', destination: 'http://localhost:8080/api/:chemin*' }]
      : [],
};

export default configuration;
