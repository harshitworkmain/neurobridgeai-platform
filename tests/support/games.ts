/** Node cannot read .tsx files, so bundle the games once before testing them. */
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const outfile = 'node_modules/.cache/games-under-test.mjs';
await build({ entryPoints: ['src/portal/games/index.ts'], bundle: true, format: 'esm', packages: 'external', jsx: 'automatic', outfile, logLevel: 'error' });
export const { games: all } = await import(pathToFileURL(outfile).href) as typeof import('../../src/portal/games/index.ts');
