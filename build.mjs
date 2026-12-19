import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Dev layout: CardPack holds the toolchain, sources stay in ../src-js.
// Repo layout (ha-glass-weather-card): sources sit next to the build harness.
const dev = existsSync(resolve(here, '../src-js/src/index.ts'));
const entry = dev ? resolve(here, '../src-js/src/index.ts') : resolve(here, 'src/index.ts');
const outfile = dev
  ? resolve(here, '../../www/glass-weather-card.js')
  : resolve(here, 'dist/glass-weather-card.js');

await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  sourcemap: false,
  outfile,
  nodePaths: [resolve(here, 'node_modules')],
  loader: { '.css': 'text' },
  legalComments: 'none',
  banner: {
    js: '/*! Glass Weather Card for Home Assistant — inspired by flatwhite-ha (MIT, Copyright (c) 2026 Fabio Petriccione). Standalone Lit reimplementation. */',
  },
});
console.log('built', outfile);
