/**
 * First step of training the models that learn from the platform's own play data: turns a research export into one row of numbers for each round.
 *   npm run research:features -- EXPORTFOLDER NEWFOLDER
 * The numbers come from the games' own rules and from the same code the app uses when it asks a model, so they cannot drift apart.
 * Nothing is trained here. The second step is `python -m own_data.train`, see ml/own_data/README.md.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { GameEvent, Logic } from '../../src/portal/games/engine.ts';
import { checkerInputs, chooserInputs, pauseInputs, ABILITY_ROUNDS, type Past, type Raw, type Scored } from '../../src/portal/games/own.ts';

export const FEATURES_FORMAT = 2;
export type ExportRound = {
    child: string; ageMonths: number; day: number; gapMinutes: number | null; round: string; game: string; gameVersion: number; mode: string; level: number; levelReason: string;
    ruleLevel: number | null; levelByChance: boolean | null; levelProbability: number | null; levelModel?: string | null; seed: number; endReason: string; helped: boolean | null;
    device: { touch?: boolean; calm?: boolean }; events: GameEvent[]
};
type Games = Record<string, Logic<unknown> | undefined>;
type StateAt = <S>(game: Pick<Logic<S>, 'start' | 'apply'>, seed: number, level: number, events: GameEvent[]) => S;

/** One row for each round played with the present version of its game. Rounds must be in the order of the export. */
export function featureRows(rounds: ExportRound[], sets: Map<string, string>, games: Games, stateAt: StateAt) {
    const before = new Map<string, { past: Past[]; now: number; last: Map<string, { level: number; success: number | null; finished: boolean; n: number }>; own: Map<string, (Scored & { helped: boolean })[]>; answers: (boolean | null)[] }>();
    const rows = [];
    for (const r of rounds) {
        if (!before.has(r.child)) before.set(r.child, { past: [], now: 0, last: new Map(), own: new Map(), answers: [] });
        const child = before.get(r.child)!;
        child.now += r.gapMinutes ?? 0;
        const game = games[r.game];
        const finished = r.endReason === 'finished';
        const current = game?.version === r.gameVersion;
        if (game && current) {
            const state = stateAt(game, r.seed, r.level, r.events);
            const success = game.unscored ? null : game.success(state);
            const last = r.mode === 'play' ? child.last.get(r.game) : undefined;
            rows.push({
                child: r.child, set: sets.get(r.child) ?? 'train', ageMonths: r.ageMonths, day: r.day, game: r.game, gameVersion: r.gameVersion, mode: r.mode, level: r.level,
                levelReason: r.levelReason, ruleLevel: r.ruleLevel, levelByChance: r.levelByChance, levelProbability: r.levelProbability, levelModel: r.levelModel ?? null,
                endReason: r.endReason, helped: r.helped, calm: !!r.device.calm, success, measures: game.measures(state) as Raw,
                checker: checkerInputs(r.events, { level: r.level, success, touch: !!r.device.touch }, r.ageMonths, child.answers),
                pause: pauseInputs(child.past, child.now, r, r.ageMonths),
                // Only where the app would ask the model: after a finished, scored Play round of the same game
                chooser: last && last.finished && last.success !== null ? chooserInputs(r.level, { level: last.level, success: last.success }, last.n, r.ageMonths) : null,
                // What the ability kind of level chooser would have seen: [level, share right], oldest first, the last round always among them
                history: last && last.finished && last.success !== null
                    ? [...(child.own.get(r.game) ?? []).slice(0, -1).filter(x => !x.helped), child.own.get(r.game)!.at(-1)!].slice(-ABILITY_ROUNDS).map(x => [x.level, x.success]) : null
            });
            if (r.mode === 'play') child.last.set(r.game, { level: r.level, success, finished, n: (child.last.get(r.game)?.n ?? 0) + 1 });
            if (r.mode === 'play' && finished && success !== null) child.own.set(r.game, [...(child.own.get(r.game) ?? []), { level: r.level, success, helped: r.helped === true }]);
        }
        child.answers.push(r.helped);
        child.past.push({ game: r.game, mode: r.mode, level: r.level, finished, at: child.now });
    }
    return rows;
}

const lines = <T>(file: string) => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as T);

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const [folder, out] = process.argv.slice(2);
    if (!folder || !out) { console.error('Use: npm run research:features -- EXPORTFOLDER NEWFOLDER'); process.exit(1); }
    const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as { version: string; format: number };
    if (manifest.format !== 3) { console.error(`This export has format ${manifest.format}. Make a new one: the minutes between rounds came with format 3.`); process.exit(1); }
    const { build } = await import('esbuild');
    const outfile = fileURLToPath(new URL('../../node_modules/.cache/games-for-research.mjs', import.meta.url));
    await build({ stdin: { contents: "export { games } from './index.ts'; export { stateAt } from './engine.ts';", resolveDir: fileURLToPath(new URL('../../src/portal/games', import.meta.url)) }, bundle: true, format: 'esm', packages: 'external', jsx: 'automatic', outfile, logLevel: 'error' });
    const { games, stateAt } = await import(pathToFileURL(outfile).href) as { games: Games; stateAt: StateAt };
    const sets = new Map(lines<{ child: string; set: string }>(join(folder, 'children.jsonl')).map(c => [c.child, c.set]));
    const rounds = lines<ExportRound>(join(folder, 'rounds.jsonl'));
    const rows = featureRows(rounds, sets, games, stateAt);
    mkdirSync(out); // stops if the folder exists
    writeFileSync(join(out, 'features.jsonl'), rows.map(r => `${JSON.stringify(r)}\n`).join(''));
    writeFileSync(join(out, 'features.json'), `${JSON.stringify({
        format: FEATURES_FORMAT, export: manifest.version, rounds: rows.length, leftOut: rounds.length - rows.length, children: new Set(rows.map(r => r.child)).size,
        games: Object.fromEntries(Object.entries(games).map(([key, g]) => [key, g!.version]))
    }, null, 2)}\n`);
    console.log(`${rows.length} rounds of ${new Set(rows.map(r => r.child)).size} children written to ${out}. ${rounds.length - rows.length} rounds of older versions of the games were left out.`);
}
