/** Lets the real model files answer without an account, a database or the app's server. The answers come from the same code the server uses. */
import { attentionAnswer, attentionMeasured, dyslexiaAnswer, lookingAnswer, movementAnswer, reference, storyAnswer, touchAnswer, type Answer, type Reference, type Turn } from '../../server/models/heads.ts';
import { attentionMeasures, type Device, type RoundIn } from '../../server/models/inputs.ts';
import { chances, pick, type Head, type Shelf } from '../../server/models/portable.ts';
import { bubblesLogic } from '../../src/portal/games/bubbles.logic.ts';
import { stateAt, type Logic } from '../../src/portal/games/engine.ts';
import { lettersLogic, QUESTIONS } from '../../src/portal/games/letters.logic.ts';
import { starsLogic } from '../../src/portal/games/stars.logic.ts';
import { traceLogic } from '../../src/portal/games/trace.logic.ts';
import { play, type Skill } from '../scenarios/player.ts';

export type GameName = 'bubbles' | 'trace' | 'stars' | 'letters';
/** One game as the page or a made-up child played it. `before` is the other touch game of the same sitting. */
export type PlayedRound = RoundIn & { game: GameName; finished: boolean; age: number | null; before?: RoundIn };
export type Named = { head: Head; answer: Answer };

const none = (reason: string): Answer => ({ state: 'no_answer', model: '', output: { reason } });

/** What the attention model compares a round with. On the platform these are other real children, and here they are made up. */
let others: Reference | null = null;
export const OTHERS = 40;
export function madeUpOthers(): Reference {
    if (others) return others;
    const rows = Array.from({ length: OTHERS }, (_, i) => {
        const skill: Skill = { ...STEADY, pace: 480 + 25 * (i % 9), uneven: 0.1 + 0.05 * (i % 8), missed: 0.03 * (i % 5), hasty: 0.05 * (i % 4) };
        const { events } = play(starsLogic as never, 300 + i, starsLogic.measureLevel, skill, TABLET);
        return { childId: String(i % (OTHERS / 2)), measures: attentionMeasures({ seed: 300 + i, level: starsLogic.measureLevel, events, device: TABLET })! };
    });
    return others = reference(rows)!;
}

/** The same steps as server/models/score.ts, for one round. */
export function answerRound(shelf: Shelf, r: PlayedRound): Named[] {
    if (r.game === 'bubbles' || r.game === 'trace') return [{ head: 'touch', answer: touchAnswer(shelf, r.game, r, r.before) }];
    const looked: Named[] = r.events.some(e => e.type === 'look') ? [{ head: 'looking', answer: lookingAnswer(r.game, r.events) }] : [];
    if (r.game === 'stars') {
        const measured = attentionMeasured(r);
        return [{ head: 'attention', answer: measured.state === 'waiting' ? attentionAnswer(shelf, measured.output.measures as never, madeUpOthers()) : measured }, ...looked];
    }
    const s = stateAt(lettersLogic, r.seed, r.level, r.events);
    return [{ head: 'dyslexia', answer: dyslexiaAnswer(shelf, s.at === QUESTIONS ? s.counts : null, r.age, r.device) }, ...looked];
}
export const answerStory = (shelf: Shelf, text: string): Named[] => [{ head: 'story', answer: storyAnswer(shelf, text, 'en') }];
export const answerMoves = (shelf: Shelf, turns: Turn[]): Named[] => [{ head: 'movement', answer: movementAnswer(shelf, turns) }];

// ---------- Samples ----------

export const TABLET: Device = { width: 820, height: 1180, touch: true }, PHONE: Device = { width: 390, height: 844, touch: true }, LAPTOP: Device = { width: 1366, height: 768, touch: false };
const STEADY: Skill = { right: 0.95, pace: 600, uneven: 0.15, missed: 0.02, hasty: 0.05, off: 0.25, wobble: 0.004, letsGo: 0, followed: false };
const QUICK: Partial<Skill> = { pace: 170 };
const logics: Record<GameName, Logic<any>> = { bubbles: bubblesLogic, trace: traceLogic, stars: starsLogic, letters: lettersLogic };
const madeUp = (game: GameName, change: Partial<Skill>, device: Device, age = 9): PlayedRound => {
    const level = logics[game].measureLevel, seed = 1015, { events, finished } = play(logics[game] as never, seed, level, { ...STEADY, ...change }, device);
    return { game, seed, level, device, events, finished, age };
};
const both = (change: Partial<Skill>, device: Device) => ({ ...madeUp('trace', change, device), before: madeUp('bubbles', change, device) });

const GOOD_STORY = 'Once there was a girl called Maya who lived near a big park. One day she lost her little brown dog. She was sad because she loved him. '
    + 'So she decided to look behind the trees and she called his name. Then she heard a bark and found him under a bench. After that they went home and she was very happy.';
const THIN_STORY = 'Dog and tree. Run run. The ball is there. It is red and it is a ball. And the car. And one more car. The end.';

/** `real`: the example comes from a real person in the study. All others are made up, so they show that a model works and not how often it is right. */
export type Sample = { head: Head; what: string; real: boolean; expect: string; got: string; ok: boolean; named: Named };
type Case = { head: Head; what: string; expect: string; got: (output: Record<string, any>) => string; run: (shelf: Shelf) => Named[] };

const hand = (o: Record<string, any>) => o.flagged ? 'like an adult' : 'like a young child';
const steady = (o: Record<string, any>) => o.above ? 'among the least steady' : 'as steady as most';
const reading = (o: Record<string, any>) => o.flagged ? 'worth a reading check' : 'nothing noted';
const story = (o: Record<string, any>) => Object.values(o.parts as Record<string, { there: boolean }>).filter(p => p.there).length >= 4 ? 'most parts found' : 'most parts missing';
const looks = (out: (i: number) => number | null) => Array.from({ length: 40 }, (_, i) => ({ t: (i + 1) * 1000, type: 'look', data: { x: 0.5, y: 0.5, out: out(i) } }));
const watched = (out: (i: number) => number | null): PlayedRound => {
    const own = madeUp('stars', {}, LAPTOP);
    return { ...own, events: [{ t: 0, type: 'gaze', data: { model: 'made-up looks', error: 3 } }, ...own.events, ...looks(out)].sort((a, b) => a.t - b.t) };
};
const cases: Case[] = [
    { head: 'touch', what: 'a sure hand on a tablet, taps only', expect: 'like an adult', got: hand, run: s => answerRound(s, madeUp('bubbles', {}, TABLET)) },
    { head: 'touch', what: 'a slow and shaky hand on a tablet', expect: 'like a young child', got: hand, run: s => answerRound(s, both({ off: 0.95, wobble: 0.045, pace: 1500, uneven: 0.8 }, TABLET)) },
    { head: 'touch', what: 'a quick and sure hand on a phone', expect: 'like an adult', got: hand, run: s => answerRound(s, both(QUICK, PHONE)) },
    { head: 'attention', what: 'steady answers in Star Catcher', expect: 'as steady as most', got: steady, run: s => answerRound(s, madeUp('stars', {}, TABLET)) },
    { head: 'attention', what: 'very uneven answers, many stars missed', expect: 'among the least steady', got: steady, run: s => answerRound(s, madeUp('stars', { uneven: 0.9, missed: 0.3, hasty: 0.6, pace: 750 }, TABLET)) },
    { head: 'dyslexia', what: 'age 9, reads letters well', expect: 'nothing noted', got: reading, run: s => answerRound(s, madeUp('letters', { right: 0.97, pace: 900 }, LAPTOP)) },
    { head: 'dyslexia', what: 'age 9, slow and often wrong', expect: 'worth a reading check', got: reading, run: s => answerRound(s, madeUp('letters', { right: 0.4, pace: 2200 }, LAPTOP)) },
    { head: 'story', what: 'a whole story', expect: 'most parts found', got: story, run: s => answerStory(s, GOOD_STORY) },
    { head: 'story', what: 'words without a story', expect: 'most parts missing', got: story, run: s => answerStory(s, THIN_STORY) },
    { head: 'looking', what: 'looks at the game', expect: 'mostly at the game', got: o => o.on > o.seconds / 2 ? 'mostly at the game' : 'mostly elsewhere', run: s => answerRound(s, watched(() => 0)).slice(1) },
    { head: 'looking', what: 'looks away most of the time', expect: 'mostly elsewhere', got: o => o.on > o.seconds / 2 ? 'mostly at the game' : 'mostly elsewhere', run: s => answerRound(s, watched(i => i % 4 ? 25 : 0)).slice(1) }
];

/** Every sample with what was expected before the model was asked. A head without its file says so. */
export function samples(shelf: Shelf): Sample[] {
    const list = cases.map(({ head, what, expect, got, run }): Sample => {
        const named = head !== 'looking' && !pick(shelf, head).length ? { head, answer: none('no_model') } : run(shelf)[0];
        const said = named.answer.state === 'done' ? got(named.answer.output) : `no answer (${named.answer.output.reason ?? named.answer.state})`;
        return { head, what, real: false, expect, got: said, ok: said === expect, named };
    });
    // The movement file brings body points of real children from the study
    const [model] = pick(shelf, 'movement');
    for (const e of (model?.examples ?? []) as { true_move?: string; raw?: Record<string, number | null> }[]) {
        if (!e.true_move || !e.raw) continue;
        const p = chances(model, e.raw), best = p.indexOf(Math.max(...p)), seen = String(model.classes[best]);
        list.push({ head: 'movement', what: `a child of the study doing "${e.true_move}"`, real: true, expect: e.true_move, got: seen, ok: seen === e.true_move, named: { head: 'movement', answer: { state: 'done', model: model.variant, output: { best: seen, chance: p[best] } } } });
    }
    return list;
}
/** For the first lines on the screen: how sure the model was, where it gives one number */
export function sureness({ head, answer: { state, output: o } }: Named): string {
    if (state !== 'done') return '';
    const percent = (v: unknown) => `${Math.round(Number(v) * 100)}%`;
    if (head === 'touch') return `${percent(o.chance)} adult, line at ${percent(o.cut)}`;
    if (head === 'attention') return `score ${percent(o.score)}, line at ${percent(o.cut)}`;
    if (head === 'dyslexia') return `${percent(o.chance)}, line at ${percent(o.cut)}`;
    if (head === 'movement') return percent(o.chance);
    if (head === 'story') return `${Object.values(o.parts as Record<string, { there: boolean }>).filter(p => p.there).length} of 7 parts`;
    return head === 'looking' ? `${o.on} of ${o.seconds} seconds at the game` : '';
}
