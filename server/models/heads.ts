/**
 * The seven heads. Each one reads one thing the app saved, a game round, a typed story or a voice recording, and writes a note
 * for the child's professionals. A note is a hint for a person to check, never a diagnosis, and there is no combined score.
 * Attention, looking and dyslexia are advisory: their accuracy is low, so they only add a remark and never decide anything.
 */
import { createHash } from 'node:crypto';
import { lookingIn } from '../../src/portal/gaze.logic.ts';
import { MOVES, type Move, type Pose } from '../../src/portal/games/moves.logic.ts';
import {
    ATTENTION_NAMES, attentionMeasures, dragMeasures, DYSLEXIA_AGES, dyslexiaInputs, evenPoses, movementMeasures, storyMeasures, tapMeasures, touchDevice, type Answers, type Device, type Frame, type RoundIn
} from './inputs.ts';
import type { GameEvent } from '../../src/portal/games/engine.ts';
import { ADVISORY, chances, HEADS, known, largestGap, pick, type Head, type Portable, type Raw, type Shelf } from './portable.ts';

/** Raise this when a change here or in inputs.ts could alter a note, so that old notes are made again. */
const CODE = 3;

export type State = 'done' | 'waiting' | 'no_answer';
export type Answer = { state: State; model: string; output: Record<string, unknown> };
/** Why a head gave no answer. The app has words for each. */
export type Reason = 'no_model' | 'not_touch' | 'too_few' | 'not_finished' | 'language' | 'too_short' | 'no_camera' | 'helped' | 'no_service' | 'age' | 'phone';
const none = (reason: Reason): Answer => ({ state: 'no_answer', model: '', output: { reason } });
const done = (model: Portable | string, output: Record<string, unknown>): Answer => ({ state: 'done', model: typeof model === 'string' ? model : model.variant, output });

/** A note made with other model files or other code is made again. */
export const fingerprint = (shelf: Shelf, head: Head) =>
    createHash('sha256').update([CODE, ...pick(shelf, head).map(m => m.id).sort()].join(' ')).digest('hex').slice(0, 12);

// ---------- Touch: does the hand look like an adult's? ----------

/** `other`: a round of the other touch game from the same sitting. Taps and drags together tell more than either alone. */
export function touchAnswer(shelf: Shelf, game: 'bubbles' | 'trace', round: RoundIn, other?: RoundIn): Answer {
    const device = touchDevice(round.device);
    if (!device) return none('not_touch');
    const own = game === 'bubbles' ? tapMeasures(round) : dragMeasures(round);
    if (!own) return none('too_few');
    const more = other && touchDevice(other.device) === device ? (game === 'bubbles' ? dragMeasures(other) : tapMeasures(other)) : null;
    const raw = { ...more, ...own }, both = (m: Portable) => more !== null && m.inputs.some(name => name in more);
    // A model that needs only the other round's numbers would say nothing about this one
    const [model] = pick(shelf, 'touch', m => m.variant.toLowerCase().includes(device) && m.inputs.every(name => name in raw) && m.inputs.some(name => name in own))
        .sort((a, b) => Number(both(b)) - Number(both(a)));
    if (!model) return none('no_model');
    const adult = chances(model, raw)[1], cut = model.cut ?? 0.5;
    return done(model, { chance: adult, cut, flagged: adult >= cut, device, from: both(model) ? 'both' : game === 'bubbles' ? 'taps' : 'drags' });
}

// ---------- Attention (advisory): how steady were the answers, beside other children on this platform? ----------

/** The model saw each study's task beside that task's own average. Here the average comes from the platform's rounds at the same level. */
export type Reference = { rounds: number; children: number; mean: Record<string, number>; all: Raw[] };
export const REFERENCE_ROUNDS = 30, REFERENCE_CHILDREN = 10;
/** A round stands out only among this share of the least steady rounds. */
const LEAST_STEADY = 0.1;

export function reference(rows: { childId: string; measures: Raw }[]): Reference | null {
    const children = new Set(rows.map(r => r.childId)).size;
    if (rows.length < REFERENCE_ROUNDS || children < REFERENCE_CHILDREN) return null;
    const names = [...new Set(rows.flatMap(r => Object.keys(r.measures)))];
    const mean = Object.fromEntries(names.flatMap(name => {
        const values = rows.map(r => r.measures[name]).filter((v): v is number => typeof v === 'number');
        return values.length ? [[name, values.reduce((a, b) => a + b, 0) / values.length]] : [];
    }));
    return { rounds: rows.length, children, mean, all: rows.map(r => r.measures) };
}

/** First step: measure the round. The answer waits until enough children have played the same level. */
export function attentionMeasured(round: RoundIn & { finished: boolean }): Answer {
    if (!round.finished) return none('not_finished');
    const measures = attentionMeasures(round);
    return measures ? { state: 'waiting', model: '', output: { measures } } : none('too_few');
}
// The round has one difficulty, so only a model that asks for no easy-against-hard comparison fits
const attentionModel = (shelf: Shelf) => pick(shelf, 'attention', m => m.inputs.every(name => ATTENTION_NAMES.includes(name)))[0];
function attentionScore(model: Portable, measures: Raw, ref: Reference) {
    return chances(model, Object.fromEntries(Object.entries(measures).map(([name, v]) => [name, typeof v === 'number' && name in ref.mean ? v - ref.mean[name] : null])))[1];
}
/**
 * The score a round must pass to stand out: nine in ten of the reference rounds are at or below it. The model's own cut-off
 * does not fit here. It was set on studies where every other child had ADHD, and an exactly average child is already above it.
 */
export function attentionLine(shelf: Shelf, ref: Reference): number | null {
    const model = attentionModel(shelf);
    if (!model) return null;
    const scores = ref.all.map(measures => attentionScore(model, measures, ref)).sort((a, b) => a - b);
    return scores[Math.ceil(scores.length * (1 - LEAST_STEADY)) - 1];
}
export function attentionAnswer(shelf: Shelf, measures: Raw, ref: Reference | null, line = ref && attentionLine(shelf, ref)): Answer {
    const model = attentionModel(shelf);
    if (!model) return none('no_model');
    if (!ref) return { state: 'waiting', model: '', output: { measures } };
    const score = attentionScore(model, measures, ref);
    return done(model, { score, cut: line, above: line !== null && score > line + 1e-9, measures, reference: { rounds: ref.rounds, children: ref.children } });
}

// ---------- Looking (advisory): was the child looking at the game? ----------

/**
 * The eye model runs in the browser, so the server reads only its looks, one a second. It says how long the child looked at the game,
 * elsewhere or could not be seen, and never whether that is good or bad: no study has set a limit for children.
 */
export function lookingAnswer(game: string, events: GameEvent[]): Answer {
    const looking = lookingIn(events);
    if (!looking) return none('too_few');
    const { model, error } = events.find(e => e.type === 'gaze')?.data ?? {};
    return done(String(model ?? ''), { game, ...looking, error: error ?? null });
}
/** Looking away for this share of a round, in most of the latest rounds, is worth a remark. Set by hand. */
const AWAY = 1 / 3;

// ---------- Dyslexia (advisory): the 32 questions of Letter Detective ----------

/** The shorter side of a tablet's screen, at least. A phone held sideways is wide too, so the width alone does not tell. */
const TABLET_SIDE = 600;
/** The study had one game for computers and one for tablets, and each has its own model. Nobody in it played on a phone. */
export function dyslexiaAnswer(shelf: Shelf, answers: Answers | null, ageYears: number | null, device: Device): Answer {
    const { touch } = device;
    const raw = answers && dyslexiaInputs(answers, ageYears, touch);
    if (!raw) return none('not_finished');
    if (ageYears !== null && (ageYears < DYSLEXIA_AGES[0] || ageYears >= DYSLEXIA_AGES[1])) return none('age');
    if (touch && Math.min(device.width, device.height) < TABLET_SIDE) return none('phone');
    // Only a model that needs nothing but the game and the age. The language answers of the study mean nothing here.
    const version = touch ? 'tablet' : 'desktop';
    const usable = pick(shelf, 'dyslexia', m => m.variant.toLowerCase().includes(version) && m.inputs.every(name => name in raw));
    const model = usable.find(m => m.inputs.includes('age') === (ageYears !== null)) ?? usable[0];
    if (!model) return none('no_model');
    const chance = chances(model, raw)[1], cut = model.cut ?? 0.5;
    const count = (key: keyof Answers[number]) => answers.reduce((sum, a) => sum + a[key], 0);
    return done(model, { chance, cut, flagged: chance >= cut, version, questions: known(model, raw) / 6 | 0, touches: count('clicks'), right: count('hits'), wrong: count('misses') });
}

// ---------- Story: draft scores for seven parts of a story ----------

/** The parts of a story, and the score from which a part counts as clearly there */
export const STORY_PARTS = { Char: 2, Sett: 1, IE: 2, Plan: 2, Act: 2, Con: 2, ENP: 2 } as const;
export type StoryPart = keyof typeof STORY_PARTS;
/** A file names its part in brackets, as in "Setting (Sett)". */
const partModel = (shelf: Shelf, part: string) => pick(shelf, 'story', m => m.variant.toLowerCase().includes(`(${part.toLowerCase()})`))[0];

/** Chances for the scores 0 to 3, also when a score never occurred in the training stories. */
function fourScores(model: Portable, raw: Raw) {
    const p = [0, 0, 0, 0];
    chances(model, raw).forEach((v, i) => { p[Number((model.all_classes ?? model.classes)[i])] = v; });
    // A file that lists all four scores has raised the small chances already
    if (model.all_classes) return p;
    const floored = p.map(v => Math.max(v, model.floor ?? 0.002)), total = floored.reduce((a, b) => a + b, 0);
    return floored.map(v => v / total);
}
export function storyAnswer(shelf: Shelf, text: string, language: string): Answer {
    if (!pick(shelf, 'story').length) return none('no_model');
    if (language !== 'en') return none('language');
    const raw = storyMeasures(text);
    if (!raw) return none('too_short');
    const parts: Record<string, { chances: number[]; score: number; there: boolean }> = {};
    for (const [part, from] of Object.entries(STORY_PARTS)) {
        const model = partModel(shelf, part);
        if (!model) return none('no_model');
        const p = fourScores(model, raw), score = Math.floor(p.reduce((sum, v, k) => sum + v * k, 0) + 0.5);
        // The file's cut-off is for the chance that the part scores `from` or more
        parts[part] = { chances: p, score, there: p.slice(from).reduce((a, b) => a + b, 0) >= (model.cut ?? 0.5) };
    }
    return done('Logistic regression', { parts, words: Math.round(Math.exp(raw.words as number)) });
}

// ---------- Movement: which move did the camera see? ----------

export type Turn = { move: Move; mark: string | null; poses: Pose[] };
const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1];
/** The saved poses of one turn, in the units the model was trained on. */
export function framesOf(poses: Pose[]): Frame[] {
    if (!poses.length) return [];
    const size = median(poses.map(p => p.hs));
    return poses.map(p => ({ t: p.t, points: p.points, hips: [p.hx / size, p.hy / size, 0] }));
}
/** `flat`: the camera gives no depth for where the body is in the room, so what rests on it counts as not measured. */
function movementChances(model: Portable, poses: { pose: number[][]; travel: number[][] }, flat = false) {
    const numbers = movementMeasures(poses);
    return chances(model, Object.fromEntries(model.inputs.map((name, i) => [name, flat && name.endsWith('travel_z') ? null : numbers[i]])));
}
export function movementAnswer(shelf: Shelf, turns: Turn[]): Answer {
    const [model] = pick(shelf, 'movement');
    if (!model) return none('no_model');
    const index = (move: Move) => model.classes.indexOf(MOVES[move]);
    // Only the moves this game can ask for, as the study limited each answer to the moves of the session
    const possible = (Object.keys(MOVES) as Move[]).filter(move => index(move) >= 0);
    const moves = turns.map(({ move, mark, poses }) => {
        const even = evenPoses(framesOf(poses));
        if (!even || index(move) < 0) return { asked: move, mark, chance: null, seen: null, seenChance: null };
        const p = movementChances(model, even, true), total = possible.reduce((sum, m) => sum + p[index(m)], 0);
        const seen = possible.reduce((best, m) => p[index(m)] > p[index(best)] ? m : best);
        return { asked: move, mark, chance: p[index(move)] / total, seen, seenChance: p[index(seen)] / total };
    });
    const followed = moves.filter(m => m.seen !== null);
    if (!followed.length) return none('no_camera');
    return done(model, { moves, followed: followed.length, matched: followed.filter(m => m.seen === m.asked).length });
}

// ---------- Speech: which sounds should the therapist listen to first? ----------

export type Sound = { sound: string; start: number; end: number; chance: number };
export type SpeechReply = { model: string; modelId: string; cut: number; words: { word: string; sounds: Sound[] }[] };
export function speechAnswer(reply: SpeechReply): Answer {
    const sounds = reply.words.flatMap(w => w.sounds);
    if (!sounds.length) return none('too_few');
    const flagged = reply.words.flatMap(w => w.sounds.filter(x => x.chance >= reply.cut).map(x => ({ word: w.word, sound: x.sound, chance: x.chance })));
    return done(reply.model, { cut: reply.cut, sounds: sounds.length, flagged, words: reply.words });
}

// ---------- Files that bring their own kind of example ----------

/** A movement file shows poses and a story file shows a text, so their examples are checked with the same code that will feed them. */
export function verified(shelf: Shelf): Shelf {
    const refused = [...shelf.refused];
    const models = shelf.models.filter(model => {
        const gaps = model.examples.flatMap(example => {
            const e = example as { pose?: (number[] | number[][])[]; travel?: number[][]; text?: string; proba: number[] };
            // A pose may come as 13 points of three numbers or as one row of 39
            if (model.head === 'movement' && e.pose && e.travel) return [largestGap(movementChances(model, { pose: e.pose.map(moment => moment.flat()), travel: e.travel }), e.proba)];
            if (model.head === 'story' && typeof e.text === 'string') { const raw = storyMeasures(e.text); return [raw ? largestGap(chances(model, raw), e.proba) : Infinity]; }
            return [];
        });
        // Poses are saved with seven digits, so the last digits of a chance may differ
        const worst = Math.max(0, ...gaps);
        if (worst > 1e-4) refused.push({ file: `${model.head}/${model.variant}`, why: `an example comes out differently (by ${worst})` });
        return worst <= 1e-4;
    });
    return { ...shelf, models, refused };
}

// ---------- The overall picture ----------

export type Note = { head: Head; state: State; output: Record<string, any>; happenedAt: string };
export type Signal = 'clear' | 'some' | 'none' | 'unknown';
export type HeadSummary = { head: Head; advisory: boolean; signal: Signal; facts: Record<string, unknown>; remarks: Head[] };
/** Which other heads an advisory head speaks to */
const ADVISES: Partial<Record<Head, Head[]>> = { attention: ['touch', 'movement', 'dyslexia'], looking: ['attention', 'dyslexia'], dyslexia: ['speech', 'story'] };
const RECENT = 10;

function signalOf(head: Head, notes: Note[]): { signal: Signal; facts: Record<string, unknown> } {
    const recent = notes.filter(n => n.state === 'done').slice(0, RECENT);
    if (!recent.length) return { signal: 'unknown', facts: { notes: 0 } };
    const share = (hits: number, of: number) => of ? hits / of : 0;
    if (head === 'touch') {
        const flagged = recent.filter(n => n.output.flagged).length;
        return { signal: flagged >= 3 && share(flagged, recent.length) >= 0.5 ? 'clear' : flagged ? 'some' : 'none', facts: { notes: recent.length, flagged } };
    }
    if (head === 'speech') {
        const counts = new Map<string, number>();
        for (const n of recent) for (const sound of new Set((n.output.flagged as { sound: string }[]).map(f => f.sound))) counts.set(sound, (counts.get(sound) ?? 0) + 1);
        const sounds = [...counts].sort((a, b) => b[1] - a[1]).map(([sound, times]) => ({ sound, times }));
        return { signal: sounds.some(x => x.times >= 3) ? 'clear' : sounds.length ? 'some' : 'none', facts: { notes: recent.length, sounds: sounds.slice(0, 8) } };
    }
    if (head === 'story') {
        const parts = recent[0].output.parts as Record<string, { there: boolean }>;
        // In the order a story has them: the database keeps none
        const missing = Object.keys(STORY_PARTS).filter(part => parts[part] && !parts[part].there);
        return { signal: missing.length >= 4 ? 'clear' : missing.length ? 'some' : 'none', facts: { notes: recent.length, missing } };
    }
    if (head === 'movement') {
        const moves = recent.flatMap(n => (n.output.moves as { asked: string; seen: string | null }[]).filter(m => m.seen !== null));
        const other = moves.filter(m => m.seen !== m.asked).length;
        return { signal: moves.length >= 4 && share(other, moves.length) >= 0.5 ? 'clear' : moves.length >= 4 && share(other, moves.length) >= 0.25 ? 'some' : 'none', facts: { notes: recent.length, moves: moves.length, other } };
    }
    if (head === 'looking') {
        const away = recent.filter(n => share(n.output.elsewhere + n.output.unseen, n.output.seconds) >= AWAY).length;
        return { signal: recent.length >= 3 && share(away, recent.length) > 0.5 ? 'some' : 'none', facts: { notes: recent.length, away } };
    }
    if (head === 'attention') {
        const above = recent.filter(n => n.output.above).length;
        return { signal: recent.length >= 3 && share(above, recent.length) > 0.5 ? 'some' : 'none', facts: { notes: recent.length, above } };
    }
    return { signal: recent[0].output.flagged ? 'some' : 'none', facts: { notes: recent.length, flagged: Boolean(recent[0].output.flagged) } };
}

export type Overall = { level: 'look' | 'watch' | 'nothing' | 'unknown'; first: Head[]; advisory: Head[] };

/**
 * What stands out, head by head, newest notes first. Only the four main heads set the overall level. An advisory head
 * can add a remark to the heads it speaks to and to the overall picture, and can never raise the level by itself.
 */
export function summarise(notes: Note[]): { heads: HeadSummary[]; overall: Overall } {
    const heads: HeadSummary[] = HEADS.map(head => ({ head, advisory: ADVISORY.includes(head), remarks: [], ...signalOf(head, notes.filter(n => n.head === head)) }));
    const speaking = heads.filter(h => h.advisory && h.signal === 'some');
    for (const h of heads) h.remarks = speaking.filter(a => ADVISES[a.head]?.includes(h.head)).map(a => a.head);
    const main = heads.filter(h => !h.advisory);
    const level = main.some(h => h.signal === 'clear') ? 'look' : main.some(h => h.signal === 'some') ? 'watch' : main.every(h => h.signal === 'unknown') ? 'unknown' : 'nothing';
    const first = [...main.filter(h => h.signal === 'clear'), ...main.filter(h => h.signal === 'some')].map(h => h.head);
    return { heads, overall: { level, first, advisory: speaking.map(h => h.head) } };
}
