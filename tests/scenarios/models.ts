/** Rounds and stories no child would make. Every model must answer with sensible numbers or say why it does not. */
import { randomUUID } from 'node:crypto';
import { scoreNew } from '../../server/models/score.ts';
import { bubblesLogic } from '../../src/portal/games/bubbles.logic.ts';
import type { GameEvent } from '../../src/portal/games/engine.ts';
import { lettersLogic } from '../../src/portal/games/letters.logic.ts';
import { movesLogic, poseData } from '../../src/portal/games/moves.logic.ts';
import { starsLogic } from '../../src/portal/games/stars.logic.ts';
import { body, bubbleRound, lettersRound, movesRound, starRound, traceRound } from '../support/rounds.ts';
import { round } from './signed-in.ts';
import { check, table } from './tables.ts';
import type { World } from './world.ts';

const SEED = 11, MARKS = movesLogic.start(SEED, 1).turns.map(() => 'copied');
const LEVEL: Record<string, number> = { bubbles: bubblesLogic.measureLevel, stars: starsLogic.measureLevel, letters: lettersLogic.measureLevel, trace: 1, moves: 1 };
const everyTurn = (events: GameEvent[], change: (e: GameEvent, i: number, turn: number) => GameEvent | null) => {
    let i = 0, turn = 0;
    return events.flatMap(e => { if (e.type === 'shown') { turn++; i = 0; } if (e.type !== 'pose') return [e]; const c = change(e, i++, turn); return c ? [c] : []; });
};
const pose = (e: GameEvent, points: number[][], size = 0.2) => ({ ...e, data: poseData(points, 0.5, 0.4, size) });

/** What the scenario is, as events. `how` names it in odd-rounds.csv. */
function events(game: string, how: string): GameEvent[] {
    const stars = () => starRound(SEED, LEVEL.stars, ({ star, i }) => star ? 500 + 60 * Math.sin(i) : null), end = starsLogic.next(starsLogic.start(SEED, LEVEL.stars))!.at;
    const bubbles = bubbleRound(SEED, LEVEL.bubbles, 0.3), moves = () => movesRound(SEED, LEVEL.moves, MARKS, MARKS.map((_, i) => i)).events;
    const swap = (change: (d: GameEvent['data']) => GameEvent['data']) => bubbles.map(e => e.type === 'tap' ? { ...e, data: change(e.data) } : e);
    const trace = (speed: number) => traceRound(SEED).map(e => ({ ...e, t: Math.min(3_600_000, Math.round(e.t * speed)) }));
    const looks = (n: number, out: number): GameEvent[] => [{ t: 0, type: 'gaze', data: { model: 'eyes', error: 3 } }, ...Array.from({ length: n }, (_, i) => ({ t: (i + 1) * 1000, type: 'look', data: { x: 0.5, y: 0.5, out } }))];
    const merge = (a: GameEvent[], b: GameEvent[]) => [...a, ...b].sort((x, y) => x.t - y.t);
    const made: Record<string, () => GameEvent[]> = {
        nothing: () => [], 'same place': () => swap(() => ({ x: 0.5, y: 0.5, px: 0.4, py: 0.25 })), 'far away': () => swap(d => ({ ...d, x: 1e9, y: -1e9 })), 'no place': () => swap(() => ({})), words: () => swap(() => ({ x: 'left', y: 'up', px: 'a', py: 'b' })),
        'no time': () => trace(0), 'very slow': () => trace(1000),
        hammering: () => [...Array.from({ length: 2900 }, (_, i) => ({ t: i * 10, type: 'tap', data: {} })), { t: Math.max(end, 29_000), type: 'end', data: {} }], 'given up': () => stars().filter(e => e.t < 5000),
        'clouds only': () => starRound(SEED, LEVEL.stars, ({ star, i }) => star ? null : 500 + 60 * Math.sin(i)), most: () => { const own = stars(); return merge(own, Array.from({ length: 3000 - own.length }, (_, i) => ({ t: i, type: 'nudge', data: {} }))); },
        'no such tile': () => lettersRound(SEED, LEVEL.letters).map(e => e.type === 'tap' && e.t % 3 === 0 ? { ...e, data: { tile: 99 } } : e),
        'no touch': () => { let s = lettersLogic.start(SEED, LEVEL.letters), t = 0; const list: GameEvent[] = []; while (!lettersLogic.done(s) && list.length < 500) { const auto = s.started === null ? { at: t + 500, type: 'go' } : lettersLogic.next(s); if (!auto) break; t = auto.at; list.push({ t, type: auto.type, data: {} }); s = lettersLogic.apply(s, list.at(-1)!); } return list; },
        'ten questions': () => lettersRound(SEED, LEVEL.letters, 0, 10),
        still: () => everyTurn(moves(), e => pose(e, body(0))), 'one point': () => everyTurn(moves(), e => pose(e, body(0).map(() => [0, 0, 0]))), huge: () => everyTurn(moves(), (e, i) => pose(e, body(0.3 * Math.sin(i / 3)).map(p => p.map(v => v * 1000)), 0.9)),
        jumping: () => everyTurn(moves(), (e, i) => pose(e, body(0).map((p, k) => p.map(v => v + Math.sin(i * 97 + k * 31))))), half: () => everyTurn(moves(), e => { const data = { ...e.data }; for (let k = 0; k < 20; k++) delete data[`p${k}`]; return { ...e, data }; }),
        'one second': () => everyTurn(moves(), (e, i) => i < 10 ? e : null), away: () => merge(stars(), looks(30, 40)), '19 looks': () => merge(stars(), looks(19, 0)), '20 looks': () => merge(stars(), looks(20, 0))
    };
    return made[how]();
}
/** Every number in an answer, however deep */
const numbers = (v: unknown): number[] => typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : [];
/** JSON has no word for a number that is not finite and writes null, so nulls where a number belongs are counted too. */
const holes = (o: any): number => ['chance', 'score'].filter(k => k in o && typeof o[k] !== 'number').length;

export async function models(w: World) {
    const parent = await w.person('Odd rounds parent');
    const { newChild } = await import('./signed-in.ts');
    const childId = await newChild(w, parent, 'Odd rounds', new Date(Date.now() - 8.5 * 365.25 * 86_400_000).toISOString().slice(0, 10));
    for (const purpose of ['care', 'camera']) await w.consent(parent, childId, purpose);
    await w.share(parent, childId);
    const rows = table('odd-rounds'), ids: string[] = [], stories = table('stories'), storyIds: string[] = [];
    for (const r of rows) {
        const one = round(r.game, LEVEL[r.game], SEED, events(r.game, r.how), r.how === 'given up' || r.how === 'ten questions' || r.how === 'nothing' ? { endReason: 'stopped' } : {});
        await w.ok(parent, 'post', `/children/${childId}/games`, one);
        ids.push(one.id);
        // Alone in its sitting, so no round lends its touches to another
        await w.db.execute(`update app.game_sessions set created_at = now() - interval '${rows.length - ids.length + 1} hours' where id = '${one.id}'`);
    }
    for (const r of stories) {
        const id = randomUUID(), { status } = await w.call(parent, 'post', `/children/${childId}/stories`, { id, sessionId: null, recordingId: null, language: r.language, body: r.text });
        storyIds.push(status === 200 ? id : status === 400 ? 'bad' : `error ${status}`);
    }
    for (let i = 0; i < 20 && await scoreNew(w.db, w.files, w.scorer, { childId }); i++);
    const notes = (await w.db.execute(`select head, source_id, state, output from app.model_notes where child_id = '${childId}'`) as unknown as { rows: any[] }).rows;
    check('Models', 'files', 'no model file is refused', [], w.scorer.shelf.refused.map(f => f.file), 'rule');
    const ready = new Map<string, boolean>((await w.ok(parent, 'get', '/models')).heads.map((h: any) => [h.head, h.ready]));
    for (const [i, r] of rows.entries()) {
        if (!ready.get(r.head)) continue;
        const note = notes.find(n => n.head === r.head && n.source_id === ids[i]);
        const answer = !note ? 'no note' : note.state === 'no_answer' ? note.output.reason : numbers(note.output).every(Number.isFinite) && !holes(note.output) ? 'a finite answer' : 'a broken number';
        // A round may be too little for a model even when it was played to the end. That is a fair answer too.
        check('Worst cases for the models', r.id, `${r.game}, ${r.scenario}`, r.expect, answer, 'made-up', answer === r.expect || r.expect === 'too_few' && answer === 'not_finished' || r.expect === 'a finite answer' && answer === 'too_few');
    }
    if (ready.get('story')) for (const [i, r] of stories.entries()) {
        const note = notes.find(n => n.source_id === storyIds[i]);
        check('Worst cases for the models', r.id, `story, ${r.scenario}`, r.expect, storyIds[i].length < 36 ? storyIds[i] : !note ? 'no note' : note.state === 'done' ? 'done' : note.output.reason);
    }
    return { rows, notes };
}
