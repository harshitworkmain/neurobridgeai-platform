/**
 * Turns what the app saves into the numbers each model was trained on. Every function here mirrors a function of the
 * training code in docs/ml, named beside it, and must change only together with it.
 */
import { stateAt, type GameEvent } from '../../src/portal/games/engine.ts';
import { bubblesLogic } from '../../src/portal/games/bubbles.logic.ts';
import { starsLogic } from '../../src/portal/games/stars.logic.ts';
import { SAMPLES, traceLogic, type State as TraceState } from '../../src/portal/games/trace.logic.ts';
import type { Raw } from './portable.ts';

export type Device = { width: number; height: number; touch: boolean };
export type RoundIn = { level: number; seed: number; events: GameEvent[]; device: Device };

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const mean = (list: number[]) => list.length ? sum(list) / list.length : NaN;
/** Spread around the mean. `sample` divides by n - 1, as pandas does; without it by n, as numpy does. */
const sd = (list: number[], sample = false) => {
    const m = mean(list), n = list.length - Number(sample);
    return n > 0 ? Math.sqrt(sum(list.map(x => (x - m) ** 2)) / n) : NaN;
};
const median = (list: number[]) => {
    if (!list.length) return NaN;
    const sorted = [...list].sort((a, b) => a - b), half = sorted.length >> 1;
    return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};
const clip = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const numbersOnly = (raw: Record<string, number>): Raw => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Number.isFinite(v) ? v : null]));

// ---------- Attention: docs/ml/attention/code/features.py, run_measures ----------

/** Seconds. A quicker answer is a guess, not a reaction. */
const FAST = 0.15;
/** Everything the one-load attention model may ask for */
export const ATTENTION_NAMES = ['median_rt', 'rt_variation', 'missed', 'errors', 'slow_tail', 'lapses', 'too_fast', 'trial_to_trial', 'drift', 'slowing_after_error'];
/** Fewer good answers than this say too little about steadiness. */
export const ATTENTION_ANSWERS = 20;

/**
 * One Star Catcher round as the studies' tasks saw a run: a star asks for a tap, and a tap on a cloud is a wrong answer.
 * The round has one difficulty, so the "one load" model is the one that fits. Values are not centred yet.
 */
export function attentionMeasures({ seed, level, events }: RoundIn): Raw | null {
    const s = stateAt(starsLogic, seed, level, events);
    const trials = s.trials.map((x, i) => ({ ...x, i })).filter(x => x.until <= s.now).map(x => {
        const tapped = x.i in s.answers;
        return { star: x.star, rt: tapped ? s.answers[x.i] / 1000 : null, correct: x.star === tapped };
    });
    const stars = trials.filter(x => x.star);
    const answered = trials.filter(x => x.rt !== null);
    if (stars.length < 12 || !answered.length) return null;
    const good = answered.filter(x => x.rt! >= FAST).map(x => x.rt!);
    const out: Record<string, number> = {
        median_rt: median(good),
        rt_variation: good.length > 5 ? sd(good, true) / mean(good) : NaN,
        missed: stars.filter(x => x.rt === null).length / stars.length,
        errors: 1 - mean(answered.map(x => Number(x.correct)))
    };
    if (good.length >= ATTENTION_ANSWERS) {
        const m = mean(good), spread = sd(good);
        const skew = clip(mean(good.map(x => (x - m) ** 3)) / spread ** 3, 0.01, 1.9);
        out.slow_tail = spread * Math.cbrt(skew / 2);
        const mid = median(good), mad = median(good.map(x => Math.abs(x - mid)));
        out.lapses = good.filter(x => x > mid + 3 * 1.4826 * mad).length / good.length;
        out.too_fast = answered.filter(x => x.rt! < FAST).length / answered.length;
        out.trial_to_trial = Math.sqrt(mean(good.slice(1).map((x, i) => (x - good[i]) ** 2))) / m;
        // The slope of a straight line through the answers, with the round running from 0 to 1
        const at = good.map((_, i) => i / (good.length - 1)), am = mean(at);
        out.drift = sum(good.map((x, i) => (at[i] - am) * (x - m))) / sum(at.map(a => (a - am) ** 2));
        const after = trials.filter((x, i) => i > 0 && !trials[i - 1].correct && trials[i - 1].rt !== null && x.rt !== null && x.rt >= FAST).map(x => x.rt!);
        out.slowing_after_error = after.length >= 3 ? mean(after) - m : NaN;
    }
    return numbersOnly(out);
}

// ---------- Touch: docs/ml/touch/code/features.py, person and drag ----------

/** Fewer than this is too little to tell one hand from another. */
export const TOUCH_TAPS = 8, TOUCH_DRAGS = 2;

/**
 * The board's width as a share of the screen's shorter side. The studies held every device upright, so a screen on its side is measured the same way. Every touch saves its place twice, on the board and on the screen,
 * so the size of the board follows from any two touches that differ.
 */
export function boardShare(events: GameEvent[], { width, height }: Pick<Device, 'width' | 'height'>): number | null {
    const both = events.flatMap(e => typeof e.data.x === 'number' && typeof e.data.px === 'number' ? [[e.data.x, e.data.px]] : []);
    const mx = mean(both.map(p => p[0])), mp = mean(both.map(p => p[1]));
    const across = sum(both.map(p => (p[0] - mx) ** 2));
    const slope = sum(both.map(p => (p[0] - mx) * (p[1] - mp))) / across;
    return both.length >= 2 && across > 1e-4 && slope > 0.05 && slope <= 1.01 ? Math.min(1, slope) * width / Math.min(width, height) : null;
}

/** Bubble Pop: how far from the middle of a bubble the finger lands, in screen widths. */
export function tapMeasures({ seed, level, events, device }: RoundIn): Raw | null {
    const s = stateAt(bubblesLogic, seed, level, events);
    const share = boardShare(events, device);
    if (share === null || s.offCenter.length < TOUCH_TAPS) return null;
    const miss = s.offCenter.map(part => part * s.size / 2 * share);
    return { tap_miss_w: mean(miss), tap_miss_spread_w: sd(miss) };
}

type Mark = { x: number; y: number; t: number };
/** One straight pull from the start of a line to its end, as the study's drag-and-drop. */
function drag(p: Mark[], start: [number, number], stop: [number, number], share: number) {
    const step = p.slice(1).map((m, i) => Math.hypot(m.x - p[i].x, m.y - p[i].y));
    const dt = p.slice(1).map((m, i) => m.t - p[i].t);
    const straight = Math.hypot(stop[0] - start[0], stop[1] - start[1]);
    const unit = [(stop[0] - start[0]) / straight, (stop[1] - start[1]) / straight];
    const speed = step.flatMap((d, i) => dt[i] > 0 ? [d / dt[i]] : []);
    const last = p[p.length - 1];
    return {
        time: Math.log(Math.max(last.t - p[0].t, 1) / (straight * share)),
        // The study's floor of one pixel, on a board about 800 pixels wide
        extra_path: sum(step) / Math.max(Math.hypot(last.x - p[0].x, last.y - p[0].y), 1 / 800),
        wobble: mean(p.map(m => Math.abs((m.x - start[0]) * unit[1] - (m.y - start[1]) * unit[0]))) / straight,
        uneven_speed: speed.length > 2 && mean(speed) > 0 ? sd(speed) / mean(speed) : NaN,
        pauses: sum(dt.filter((_, i) => step[i] === 0)) / Math.max(sum(dt), 1)
    };
}

/** Trace Trail: only the two straight lines, drawn in one go, are like the study's drags. */
export function dragMeasures({ seed, level, events, device }: RoundIn): Raw | null {
    const share = boardShare(events, device);
    if (share === null) return null;
    const drags: ReturnType<typeof drag>[] = [];
    let s: TraceState = traceLogic.start(seed, level);
    for (const event of events) {
        const next = traceLogic.apply(s, event);
        if (next.at > s.at) {
            const shape = s.shapes[s.at], path = s.paths[s.at], closed = next.done[next.done.length - 1];
            const added = event.type === 'down' || (event.type === 'move' && s.drawing);
            const marks: Mark[] = added ? [...s.marks, { x: Number(event.data.x), y: Number(event.data.y), t: event.t }] : s.marks;
            if (['line', 'slope'].includes(shape) && closed.reached === 1 && closed.lifts === 0 && marks.length >= 5) drags.push(drag(marks, path[0], path[SAMPLES - 1], share));
        }
        s = next;
    }
    if (drags.length < TOUCH_DRAGS) return null;
    const of = (key: keyof ReturnType<typeof drag>) => drags.map(d => d[key]).filter(Number.isFinite);
    return numbersOnly({
        drag_time_w: mean(of('time')), drag_time_spread: sd(of('time')), drag_extra_path: mean(of('extra_path')), drag_wobble: mean(of('wobble')),
        drag_uneven_speed: mean(of('uneven_speed')), drag_pauses: mean(of('pauses'))
    });
}

/** The shorter side of a tablet's screen, at least. The studies used a phone 330 units wide and a tablet 810 wide. A phone on its side is wide too, so the width alone does not tell. */
const TABLET_SIDE = 600;
export const touchDevice = (device: Device) => !device.touch ? null : Math.min(device.width, device.height) < TABLET_SIDE ? 'phone' : 'tablet';

// ---------- Story: docs/ml/story/code/features.py, clean and measures ----------

const WORDS: Record<string, string> = {
    joining_words: 'and then', cause_words: 'because so since cause',
    time_words: 'when while after before until later first next finally suddenly soon once', contrast_words: 'but although though however instead',
    thinking_words: 'think thinks thought know knows knew want wants wanted decide decides decided wonder wondered hope hoped believe believed remember remembered forgot wish wished',
    feeling_words: 'scared afraid happy sad mad angry excited surprised worried nervous frightened glad curious like liked love loved',
    speech_words: 'say says said tell tells told ask asks asked yell yelled scream screamed shout shouted call called',
    plan_words: 'try tries tried trying going gonna need needs needed decide decided plan planned lets', place_words: 'in on at under behind near by inside outside there park',
    people_pronouns: 'he she they him her them his their', first_person: 'i me my we us our', articles: 'a an the',
    describing_words: 'big little small scary green weird strange purple blue red pink huge tiny old new young nice mean funny pretty long tall four five two three one many some'
};
const KINDS = Object.entries(WORDS).map(([kind, listed]) => [kind, new Set(listed.split(' '))] as const);

export const cleanStory = (text: string) => text.replace(/[^A-Za-z0-9 .!?,'-]/g, ' ').replace(/\s+/g, ' ').trim();
/** A story shorter than this is not scored. The shortest stories the model learned from were longer. */
export const STORY_WORDS = 15;

export function storyMeasures(story: string): Raw | null {
    const text = cleanStory(story);
    const words = text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
    const sentences = text.split(/[.!?]+/).filter(part => part.trim());
    if (words.length < STORY_WORDS || !sentences.length) return null;
    const n = words.length, kinds = new Set(words).size;
    const row: Record<string, number> = {
        words: Math.log(n), different_words: Math.log(kinds), word_variety: kinds / Math.sqrt(2 * n), sentences: Math.log(sentences.length),
        sentence_length: n / sentences.length, longest_sentence: Math.log(Math.max(...sentences.map(part => part.trim().split(/\s+/).length))),
        word_length: mean(words.map(w => w.length)), names: Math.log1p((text.match(/(?<=[a-z,] )[A-Z][a-z]+/g) ?? []).length)
    };
    for (const [kind, listed] of KINDS) row[kind] = Math.log1p(words.filter(w => listed.has(w)).length);
    return row;
}

// ---------- Dyslexia: docs/ml/round-2/dyslexia-games/code/prepare.py, load ----------

export const QUESTIONS = 32;
export type Answers = { clicks: number; hits: number; misses: number }[];
/** The study had children of 7 to 17 years. A model says nothing about a child outside those ages. */
export const DYSLEXIA_AGES = [7, 18];
const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** The study's tablet game asked younger children fewer questions, and nobody question 29. The tablet model knows only those answers. */
export const tabletQuestions = (ageYears: number | null) =>
    ageYears !== null && ageYears < 9 ? [...span(1, 12), ...span(14, 17), 22, 23, 30]
        : ageYears !== null && ageYears < 12 ? [...span(1, 20), 22, 23, 24, 26, 27, 28, 30] : span(1, 32).filter(q => q !== 29);

/**
 * One row for the 32 questions of Letter Detective, as the study's computer game or its tablet game counted them.
 * In the computer files the score of a question is its number of right answers, in the tablet files its number of touches.
 */
export function dyslexiaInputs(answers: Answers, ageYears: number | null, tablet = false): Raw | null {
    if (answers.length !== QUESTIONS) return null;
    const raw: Raw = { age: ageYears };
    const asked = tablet ? tabletQuestions(ageYears) : span(1, QUESTIONS);
    answers.forEach(({ clicks, hits, misses }, i) => {
        const q = `q${i + 1}_`, share = (part: number) => Math.min(1, part / Math.max(clicks, 1)), known = asked.includes(i + 1);
        const row = { clicks: Math.log1p(clicks), hits, misses: Math.log1p(misses), score: tablet ? clicks : hits, hit_share: share(hits), miss_share: share(misses) };
        for (const [name, value] of Object.entries(row)) raw[q + name] = known ? value : null;
    });
    return raw;
}

// ---------- Movement: docs/ml/round-2/movement-named-moves/code/convert.py (even) and tournament.py (measures) ----------

export const STEPS = 64, POINTS = 13;
/** The body points the browser can follow, in the order the model reads them */
export const BODY = ['head', 'left shoulder', 'right shoulder', 'left elbow', 'right elbow', 'left wrist', 'right wrist', 'left hip', 'right hip', 'left knee', 'right knee', 'left ankle', 'right ankle'] as const;
/** One moment: where the 13 points are (in any unit) and where the middle of the hips is in the picture */
export type Frame = { t: number; points: number[][]; hips: number[] };
const SHOULDERS = [1, 2], HIPS = [7, 8];
const middle = (points: number[][], [a, b]: number[]) => points[a].map((v, k) => (v + points[b][k]) / 2);
const far = (a: number[], b: number[]) => Math.hypot(...a.map((v, k) => v - b[k]));

/** 64 evenly spaced poses with the hips at the origin and the body one unit tall from hips to shoulders, plus how the body travels. */
export function evenPoses(frames: Frame[]): { pose: number[][]; travel: number[][] } | null {
    if (frames.length < 20 || frames[frames.length - 1].t <= frames[0].t) return null;
    const size = median(frames.map(f => far(middle(f.points, SHOULDERS), middle(f.points, HIPS))));
    if (!(size > 0)) return null;
    const home = frames[0].hips.map((_, k) => mean(frames.map(f => f.hips[k])));
    const flat = frames.map(f => { const hips = middle(f.points, HIPS); return f.points.flatMap(p => p.map((v, k) => (v - hips[k]) / size)); });
    const moved = frames.map(f => f.hips.map((v, k) => v - home[k]));
    const at = (rows: number[][], when: number) => {
        let i = 1;
        while (i < frames.length - 1 && frames[i].t < when) i++;
        const [a, b] = [frames[i - 1].t, frames[i].t], part = b > a ? (when - a) / (b - a) : 0;
        return rows[i - 1].map((v, k) => v + (rows[i][k] - v) * part);
    };
    const [from, to] = [frames[0].t, frames[frames.length - 1].t];
    const grid = Array.from({ length: STEPS }, (_, i) => from + (to - from) * i / (STEPS - 1));
    return { pose: grid.map(when => at(flat, when)), travel: grid.map(when => at(moved, when)) };
}

/** Size of each wave in a row of 64 numbers, for 1 to 16 waves in the clip */
function waves(series: number[]) {
    const m = mean(series);
    return Array.from({ length: 16 }, (_, k) => {
        let re = 0, im = 0;
        series.forEach((v, t) => { const a = 2 * Math.PI * (k + 1) * t / series.length; re += (v - m) * Math.cos(a); im -= (v - m) * Math.sin(a); });
        return Math.hypot(re, im);
    });
}
/** Height of the wrists, elbows, knees and head, and of the whole body */
const RHYTHM = [5, 6, 3, 4, 9, 10, 0].map(point => point * 3 + 1).concat(POINTS * 3 + 1);

/** For one person: the average pose, how much and how fast each point moves, and how regular the hands, knees and head are. */
export function movementMeasures({ pose, travel }: { pose: number[][]; travel: number[][] }): number[] {
    const x = pose.map((p, t) => [...p, ...travel[t]]);
    const column = (k: number) => x.map(r => r[k]);
    const width = POINTS * 3;
    const all = Array.from({ length: width + 3 }, (_, k) => column(k));
    const speed = all.map(c => mean(c.slice(1).map((v, t) => Math.abs(v - c[t]))));
    const spec = RHYTHM.map(k => waves(all[k]));
    const tone = spec.map(w => sum(w.map((v, k) => v * (k + 1))) / (sum(w) + 1e-6));
    const peak = spec.map(w => Math.max(...w) / (sum(w) + 1e-6));
    return [...all.slice(0, width).map(mean), ...all.slice(0, width).map(c => sd(c)), ...speed, ...all.slice(width).map(c => sd(c)), ...tone, ...peak];
}
