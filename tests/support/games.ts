/** Node cannot read .tsx files, so bundle the games once before testing them. */
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const outfile = 'node_modules/.cache/games-under-test.mjs';
await build({
    stdin: { contents: "export { games } from './index.ts'; export { WORDS } from './rhyme.tsx';", resolveDir: 'src/portal/games' },
    bundle: true, format: 'esm', packages: 'external', jsx: 'automatic', outfile, logLevel: 'error' });
export const { games: all, WORDS } = await import(pathToFileURL(outfile).href) as typeof import('../../src/portal/games/index.ts') & typeof import('../../src/portal/games/rhyme.tsx');
