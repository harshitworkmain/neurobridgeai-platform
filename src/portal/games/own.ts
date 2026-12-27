/**
 * The models that learn from the platform's own play data: what goes into them and how their answers are used.
 * One file for the app, the server and the training run, so a number means the same when a model learns from it and when it is asked.
 * Until trained files exist, nothing here is used and the hand-written rules decide.
 */
import { CHANCE_SHARE, mean, spread, type Chosen, type GameEvent } from './engine.ts';

export type Raw = Record<string, number | null | undefined>;
export type Curve = { at: number[]; to: number[] };
/** The numbers of a small trained model. `server/models/portable.ts` describes the whole file. */
export type Numbers = {
    kind: 'logistic' | 'softmax' | 'additive'; inputs: string[]; fill: number[]; mean: number[]; scale: number[];
    /** Only for `additive`: each input is first read off its own curve, straight lines between the points `at` with the heights `to`. */
    curves?: Curve[];
    classes: (string | number)[]; all_classes?: (string | number)[]; coef: number[][]; intercept: number[]; cut?: number | null; floor?: number | null
};

const sigmoid = (v: number) => 1 / (1 + Math.exp(-v));
/** Reads a value off a curve. Before the first point and after the last one the curve is flat. */
export function readOff({ at, to }: Curve, v: number) {
    if (v <= at[0]) return to[0];
    for (let i = 1; i < at.length; i++) if (v <= at[i]) return to[i - 1] + (to[i] - to[i - 1]) * (v - at[i - 1]) / (at[i] - at[i - 1]);
    return to[to.length - 1];
}

/** The chance of each class, in the order of `all_classes` when the file has it, else of `classes`. */
export function chances(model: Numbers, raw: Raw): number[] {
    const z = model.inputs.map((name, i) => {
        const value = raw[name];
        const sized = ((typeof value === 'number' && Number.isFinite(value) ? value : model.fill[i]) - model.mean[i]) / (model.scale[i] || 1);
        return model.kind === 'additive' ? readOff(model.curves![i], sized) : sized;
    });
    const sums = model.coef.map((weights, k) => weights.reduce((sum, w, i) => sum + w * z[i], model.intercept[k]));
    if (model.kind !== 'softmax') {
        const p = sigmoid(sums[0]);
        return [1 - p, p];
    }
    const top = Math.max(...sums);
    const e = sums.map(v => Math.exp(v - top));
    const total = e.reduce((a, b) => a + b, 0);
    const p = e.map(v => v / total);
    if (!model.all_classes) return p;
    const raised = model.all_classes.map(name => Math.max(model.classes.includes(name) ? p[model.classes.indexOf(name)] : 0, model.floor ?? 0));
    const whole = raised.reduce((a, b) => a + b, 0);
    return raised.map(v => v / whole);
}

// ---------- What every round gives, whatever the game ----------

/** How the touches and changes of a round are spread over time. Used to tell a child's own play from a helped round. */
export function rhythm(all: GameEvent[]): Raw {
    // Looks come by the clock, from the camera, and are not the child's touches
    const events = all.filter(e => e.type !== 'look' && e.type !== 'gaze');
    const gaps = events.slice(1).map((e, i) => e.t - events[i].t);
    return {
        duration_s: (events.at(-1)?.t ?? 0) / 1000, events: events.length,
        gap_mean_ms: mean(gaps), gap_spread_ms: spread(gaps), gap_max_ms: gaps.length ? Math.max(...gaps) : null
    };
}
/** The app knows a child's newest rounds only, so a habit is worked out from this many at most. */
export const ROUNDS_KNOWN = 200;
/** How often someone helped in the child's earlier rounds, of those where a grown-up said so. Near one in ten while the child is new. */
export function helpedBefore(answers: (boolean | null)[]) {
    const said = answers.slice(-ROUNDS_KNOWN).filter(a => a !== null);
    return (said.filter(Boolean).length + 0.5) / (said.length + 5);
}
/** `answers`: whether someone helped in each round of this child before this one, oldest first. */
export const checkerInputs = (events: GameEvent[], round: { level: number; success: number | null; touch: boolean }, ageMonths: number, answers: (boolean | null)[]): Raw =>
    ({ ...rhythm(events), success: round.success, level: round.level, age_months: ageMonths, touch: +round.touch, own_helped: helpedBefore(answers) });

// ---------- A sitting: rounds with less than half an hour between them ----------

export const SITTING_GAP = 30;
/** `at` is in minutes on any clock: only the differences count. */
export type Past = { game: string; mode: string; level: number; finished: boolean; at: number };
/** The rounds of the present sitting, oldest first. `before` must be oldest first. */
export function sittingOf(before: Past[], now: number): Past[] {
    let from = before.length, next = now;
    while (from > 0 && next - before[from - 1].at < SITTING_GAP) next = before[--from].at;
    return before.slice(from);
}
/** What is known before a round starts, for the model that suggests a break. */
export function pauseInputs(before: Past[], now: number, next: { game: string; mode: string; level: number }, ageMonths: number): Raw {
    const sitting = sittingOf(before, now), known = before.slice(-ROUNDS_KNOWN);
    let run = 0;
    while (run < sitting.length && sitting[sitting.length - 1 - run].game === next.game) run++;
    return {
        sitting_rounds: sitting.length, sitting_unfinished: sitting.filter(r => !r.finished).length, last_unfinished: sitting.length ? +!sitting.at(-1)!.finished : null,
        sitting_minutes: sitting.length ? now - sitting[0].at : 0, same_game_run: run, measure: +(next.mode === 'measure'), level: next.level, age_months: ageMonths,
        // The child's own habit, pulled towards one in five while the child is new
        own_unfinished: (known.filter(r => !r.finished).length + 1) / (known.length + 5)
    };
}
/** True when the model thinks this round would probably be given up. */
export const suggestsBreak = (model: Numbers, inputs: Raw) => chances(model, inputs)[1] >= (model.cut ?? 0.5);

// ---------- Choosing the level ----------

/** A round was too hard, about right or too easy. The same limits as the hand-written rule. */
export const BANDS = ['hard', 'right', 'easy'] as const;
export const band = (success: number) => success < 0.5 ? 'hard' : success >= 0.85 ? 'easy' : 'right';
export const ROUNDS_COUNTED = 20;
export const chooserInputs = (level: number, last: { level: number; success: number }, roundsBefore: number, ageMonths: number): Raw =>
    ({ level, last_level: last.level, last_success: last.success, step: level - last.level, rounds_before: Math.min(roundsBefore, ROUNDS_COUNTED), age_months: ageMonths });

/** Two chances closer than this count as level */
const LEVEL_TIE = 1e-6;
function nearest(ruleLevel: number, lastLevel: number, chance: (level: number) => number) {
    const near = [lastLevel - 1, lastLevel, lastLevel + 1].filter(level => level >= 1 && level <= 5);
    return near.reduce((best, level) => chance(level) > chance(best) + LEVEL_TIE || (level === ruleLevel && chance(level) >= chance(best) - LEVEL_TIE) ? level : best, near[0]);
}
/** The level next to the last one where the model expects "about right" most. The rule's level wins a tie. */
export function proposeLevel(model: Numbers, ruleLevel: number, last: { level: number; success: number }, roundsBefore: number, ageMonths: number) {
    const right = (model.all_classes ?? model.classes).indexOf('right');
    return nearest(ruleLevel, last.level, level => chances(model, chooserInputs(level, last, roundsBefore, ageMonths))[right]);
}
/**
 * The second kind of level chooser: the child's ability and each level's difficulty on one scale, as in Elo ratings and the Rasch model.
 * On that scale the share right (as log-odds) is ability minus difficulty. `line` is the usual ability at an age in months (constant, slope),
 * `within` how much one child differs from round to round and `between` how much children of one age differ, both as variances.
 */
export type Ability = { kind: 'ability'; difficulty: number[]; line: [number, number]; within: number; between: number };
export type Scored = { level: number; success: number };
/** Only this many of the child's newest finished Play rounds of a game are used, because the app has to fetch each of them. */
export const ABILITY_ROUNDS = 10;
const logOdds = (share: number) => { const p = Math.min(0.98, Math.max(0.02, share)); return Math.log(p / (1 - p)); };
/** The chance that this level comes out about right (half to 85% right). `history` is oldest first. */
export function rightChance(model: Ability, level: number, history: Scored[], ageMonths: number) {
    const seen = history.slice(-ABILITY_ROUNDS), pull = model.within / model.between;
    const total = seen.reduce((sum, r) => sum + logOdds(r.success) + model.difficulty[r.level - 1], 0);
    const ability = (total + pull * (model.line[0] + model.line[1] * ageMonths)) / (seen.length + pull);
    const usual = ability - model.difficulty[level - 1], spread = Math.sqrt(model.within + model.within / (seen.length + pull));
    return normal((logOdds(0.85) - usual) / spread) - normal((logOdds(0.5) - usual) / spread);
}
/** The level next to the last one that is most likely to be about right. The rule's level wins a tie. */
export const proposeByAbility = (model: Ability, ruleLevel: number, history: Scored[], ageMonths: number) =>
    nearest(ruleLevel, history.at(-1)!.level, level => rightChance(model, level, history, ageMonths));

/**
 * As `withChance`, but around the model's level. The rule's level is still saved, and so is how likely the used level was,
 * so a later study can compare the model with the rule.
 */
export function withModel(modelId: string, rule: { level: number; levelReason: string }, proposal: number, random = Math.random): Chosen & { levelModel: string } {
    const near = [proposal - 1, proposal, proposal + 1].filter(level => level >= 1 && level <= 5);
    const levelByChance = random() < CHANCE_SHARE;
    const level = levelByChance ? near[Math.floor(random() * near.length)] : proposal;
    return {
        level, levelReason: 'model', ruleLevel: rule.level, levelByChance, levelModel: modelId,
        levelProbability: CHANCE_SHARE / near.length + (level === proposal ? 1 - CHANCE_SHARE : 0)
    };
}

// ---------- One child over time, and one child among children of the same age ----------

export type ProgressRow = {
    game: string; gameVersion: number; measure: string; pairs: number;
    /** 1: children differ much more than one child's own ups and downs. Under 0.75 the number does not follow one child well. */
    icc: number;
    /** The usual size of a child's own ups and downs (standard error of measurement) */
    error: number;
    /** How much the second round differs from the first only because the game is known by then */
    practice: number;
    /**
     * Made from 60 pairs on, and then used in place of the three numbers above. `scale` puts a value on a bell curve by its rank among the
     * children's rounds. The later value is then expected at line[0] + line[1] * first + line[2] * age, and `miss` is how far off that usually is.
     */
    regression?: { scale: Curve; line: [number, number, number]; miss: number; icc: number };
};
export const STEADY = 0.75;
/** Whether two Measure rounds differ by more than a good or bad day explains, at 95%. `ageMonths` is the age at the first of them. */
export function realChange(row: ProgressRow, first: number, later: number, ageMonths: number): 'more' | 'less' | 'same' | null {
    const { regression } = row;
    if (!((regression ?? row).icc >= STEADY) || !((regression?.miss ?? row.error) > 0)) return null;
    const z = regression // regression-based change on rank-based normal scores, else the reliable change index
        ? (readOff(regression.scale, later) - regression.line[0] - regression.line[1] * readOff(regression.scale, first) - regression.line[2] * ageMonths) / regression.miss
        : (later - first - row.practice) / (row.error * Math.SQRT2);
    return z > 1.96 ? 'more' : z < -1.96 ? 'less' : 'same';
}

export type AgeRow = {
    game: string; gameVersion: number; measure: string; children: number;
    /** Youngest and oldest child it learned from, in months. No answer outside. */
    ages: [number, number];
    centre: number; width: number;
    /** With u = (age - centre) / width: the usual value is mean[0] + mean[1]u + mean[2]u², its spread exp(spread[0] + spread[1]u) */
    mean: number[]; spread: number[];
    /**
     * For numbers that do not follow a bell curve. `shift` is added first. 'reshaped': the value is bent by one power (Box-Cox) and the two curves are about
     * the bent value. 'lms' is the method of growth charts: the usual value is exp(mean curve), and `power` is the skew.
     */
    bend?: { way: 'reshaped' | 'lms'; power: number; shift: number };
};
/** Box-Cox: bends a value so that a lopsided spread becomes even */
const bent = (v: number, power: number) => Math.abs(power) > 1e-6 ? (v ** power - 1) / power : Math.log(v);
const poly = (c: number[], u: number) => c.reduceRight((sum, v) => sum * u + v, 0);
/** How far a value is from the usual one at that age, in spreads. */
export function ageDistance(row: AgeRow, ageMonths: number, value: number): number | null {
    if (ageMonths < row.ages[0] || ageMonths > row.ages[1]) return null;
    const u = (ageMonths - row.centre) / row.width;
    const spread = Math.exp(poly(row.spread, u));
    if (!row.bend) return (value - poly(row.mean, u)) / spread;
    const { way, power, shift } = row.bend, moved = Math.max(value + shift, 1e-6);
    return (way === 'lms' ? bent(moved / Math.exp(poly(row.mean, u)), power) : bent(moved, power) - poly(row.mean, u)) / spread;
}
/** Abramowitz and Stegun 7.1.26: right to about seven places */
function normal(z: number) {
    const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), x = Math.abs(z) / Math.SQRT2;
    const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}
/** Of 100 children of the same age, how many have a lower value. Between 1 and 99. */
export function centile(row: AgeRow, ageMonths: number, value: number): number | null {
    const z = ageDistance(row, ageMonths, value);
    return z === null ? null : Math.min(99, Math.max(1, Math.round(normal(z) * 100)));
}

/** A round as a few numbers that keep most of what differs between rounds of that game. Other models can build on it. */
export type MapRow = { game: string; gameVersion: number; rounds: number; inputs: string[]; mean: number[]; scale: number[]; parts: number[][]; kept: number[] };
export const placeOnMap = (row: MapRow, measures: Raw) => {
    const z = row.inputs.map((name, i) => (Number.isFinite(measures[name] as number) ? (measures[name] as number) - row.mean[i] : 0) / (row.scale[i] || 1));
    return row.parts.map(part => part.reduce((sum, w, i) => sum + w * z[i], 0));
};

export type Tables = { progress: ProgressRow[]; age: AgeRow[]; maps: MapRow[] };
/** What a server with trained files hands to the app. Empty until then. */
export type OwnModels = { level: ((Numbers | Ability) & { id: string; variant: string })[]; pause: (Numbers & { id: string }) | null; checker: (Numbers & { id: string }) | null; tables: Tables | null };
export const tableRow = <T extends { game: string; gameVersion: number; measure: string }>(rows: T[] | undefined, game: { key: string; version: number }, measure: string) =>
    rows?.find(r => r.game === game.key && r.gameVersion === game.version && r.measure === measure);
