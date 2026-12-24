/**
 * How steady is each number a game reports? Compares two Measure rounds of the same child, 1 to 30 days apart.
 *   npm run research:repeat -- EXPORTFOLDER
 * ICC near 1: differences between children are much larger than a child's own ups and downs. Below about 0.75 a number
 * should not be used to follow one child. Few pairs give an unsteady ICC, so look at `pairs` first.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Game, GameEvent } from '../../src/portal/games/engine.ts';

export type RoundRow = { child: string; day: number; game: string; gameVersion: number; mode: string; level: number; seed: number; endReason: string; helped: boolean | null; events: GameEvent[] };

/** One-way ICC for single measurements, and the usual size of a child's own change (standard error of measurement). */
export function steadiness(pairs: [number, number][]) {
    const n = pairs.length;
    if (n < 2) return { pairs: n, icc: null, error: null };
    const grand = pairs.flat().reduce((a, b) => a + b, 0) / (2 * n);
    const between = 2 * pairs.reduce((sum, [a, b]) => sum + ((a + b) / 2 - grand) ** 2, 0) / (n - 1);
    const within = pairs.reduce((sum, [a, b]) => sum + (a - b) ** 2 / 2, 0) / n;
    return { pairs: n, icc: between + within === 0 ? null : (between - within) / (between + within), error: Math.sqrt(within) };
}

export function repeatTest(rounds: RoundRow[], measures: (r: RoundRow) => Record<string, number | null>) {
    const good = rounds.filter(r => r.mode === 'measure' && r.endReason === 'finished' && r.helped !== true).sort((a, b) => a.day - b.day);
    const byChild = new Map<string, RoundRow[]>();
    for (const r of good) {
        const key = `${r.game} v${r.gameVersion}|${r.child}`;
        byChild.set(key, [...byChild.get(key) ?? [], r]);
    }
    const numbers = new Map<string, [number, number][]>();
    for (const [key, list] of byChild) {
        const second = list.find(r => r.day > list[0].day && r.day - list[0].day <= 30);
        if (!second) continue;
        const [a, b] = [measures(list[0]), measures(second)];
        for (const name of Object.keys(a)) {
            if (a[name] === null || b[name] === null) continue;
            const label = `${key.split('|')[0]}: ${name}`;
            numbers.set(label, [...numbers.get(label) ?? [], [a[name], b[name]!]]);
        }
    }
    return [...numbers].sort(([a], [b]) => a.localeCompare(b)).map(([number, pairs]) => ({ number, ...steadiness(pairs) }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const folder = process.argv[2];
    if (!folder) { console.error('Use: npm run research:repeat -- EXPORTFOLDER'); process.exit(1); }
    // The same code the app uses, so the numbers cannot drift apart
    const { build } = await import('esbuild');
    const outfile = fileURLToPath(new URL('../../node_modules/.cache/games-for-research.mjs', import.meta.url));
    await build({ stdin: { contents: "export { games } from './index.ts'; export { stateAt } from './engine.ts';", resolveDir: fileURLToPath(new URL('../../src/portal/games', import.meta.url)) }, bundle: true, format: 'esm', packages: 'external', jsx: 'automatic', outfile, logLevel: 'error' });
    const { games, stateAt } = await import(pathToFileURL(outfile).href) as { games: Record<string, Game<unknown>>; stateAt: typeof import('../../src/portal/games/engine.ts').stateAt };
    const rounds = readFileSync(join(folder, 'rounds.jsonl'), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as RoundRow);
    const current = rounds.filter(r => games[r.game]?.version === r.gameVersion);
    if (current.length < rounds.length) console.warn(`${rounds.length - current.length} rounds were played with other versions of the games and are left out.`);
    const table = repeatTest(current, r => games[r.game].measures(stateAt(games[r.game], r.seed, r.level, r.events)));
    console.table(table.map(x => ({ ...x, icc: x.icc?.toFixed(2) ?? '-', error: x.error?.toFixed(1) ?? '-' })));
}
