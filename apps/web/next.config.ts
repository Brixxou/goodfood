import { join } from 'node:path';
import type { NextConfig } from 'next';

// Le thème est partagé avec l'application mobile, dans apps/theme.
const racine = join(import.meta.dirname, '..');

const configuration: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: racine,
  turbopack: { root: racine },
  poweredByHeader: false,
};

export default configuration;
