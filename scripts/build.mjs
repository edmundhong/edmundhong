import { build } from 'esbuild';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import cities from 'cities.json' with { type: 'json' };

const outdir = 'public/journal-build';
await mkdir(outdir, { recursive: true });
await build({
  entryPoints: ['journal/world.js', 'journal/studio.js'],
  outdir,
  bundle: true,
  minify: true,
  format: 'esm',
  splitting: true,
  target: ['es2022'],
  legalComments: 'linked',
});
const regions = JSON.parse(await readFile('node_modules/cities.json/admin1.json', 'utf8'));
const index = new Map(regions.map((r) => [r.code, r.name]));
const locations = cities.map(({ name, country, lat, lng, admin1 }) => [
  name,
  country,
  +lat,
  +lng,
  index.get(country + '.' + admin1) || '',
]);
await writeFile(outdir + '/places.json', JSON.stringify(locations));
