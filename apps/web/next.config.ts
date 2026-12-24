import { join } from 'node:path';
import type { NextConfig } from 'next';

// Le thème est partagé avec l'application mobile, dans apps/theme.
const racine = join(import.meta.dirname, '..');

const configuration: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: racine,
  turbopack: { root: racine },
  poweredByHeader: false,
  // Avec npm run dev, le site n'est pas derrière la passerelle : il lui transmet lui-même /api.
  rewrites: async () =>
    process.env.NODE_ENV === 'development'
      ? [{ source: '/api/:chemin*', destination: 'http://localhost:8080/api/:chemin*' }]
      : [],
};

export default configuration;
