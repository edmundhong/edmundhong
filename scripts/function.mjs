import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { mkdir, writeFile } from 'node:fs/promises';

const { outputFiles } = await build({
  entryPoints: ['neon/index.js'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  minify: true,
  banner: {
    js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);",
  },
});
await mkdir('dist', { recursive: true });
await writeFile('dist/journal.zip', zipSync({ 'index.mjs': outputFiles[0].contents }));
