// Bundles the `nvb` command line into the runtime package: dist/ngxviewbuilder/runtime/bin/nvb.mjs.
// One file with everything it needs (the view checks, the expression parser, the schema and
// the AI assistant templates), so `npx nvb` works without Angular and without a build step.
//
// Run after the runtime library build (npm run build:ngx-view-builder-runtime does both).

import { chmodSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import esbuild from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'projects/ngx-view-builder-runtime/package.json'), 'utf8'));
const outfile = join(root, 'dist/ngxviewbuilder/runtime/bin/nvb.mjs');

const banner = [
  '#!/usr/bin/env node',
  `/*! @ngxviewbuilder/runtime ${pkg.version} nvb | Copyright (c) 2026 Heyde Labs, MB | MIT License */`,
  // jexl is CommonJS; a bundled require needs one in an ES module.
  "import { createRequire as __nvbCreateRequire } from 'node:module'; const require = __nvbCreateRequire(import.meta.url);",
].join('\n');

await esbuild.build({
  entryPoints: [join(root, 'projects/ngx-view-builder-runtime/cli/nvb.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  // Readable on purpose: the source is MIT. Keeps the bundled libraries' license notices.
  legalComments: 'eof',
  loader: { '.md': 'text', '.json': 'json' },
  define: { NVB_VERSION: JSON.stringify(pkg.version) },
  banner: { js: banner },
  logLevel: 'warning',
});

chmodSync(outfile, 0o755);
console.log(`nvb bundled into ${outfile}`);
