/** Made-up model files for tests. Their numbers were typed by hand and mean nothing: they only let the code around a model be tried. */
import { MOVES } from '../../src/portal/games/moves.logic.ts';
import { STORY_PARTS, verified } from '../../server/models/heads.ts';
import { ATTENTION_NAMES, movementMeasures, QUESTIONS, STEPS, storyMeasures } from '../../server/models/inputs.ts';
import { rightChance, type Ability } from '../../src/portal/games/own.ts';
import { chances, parseModel, type Portable, type Shelf } from '../../server/models/portable.ts';

type Extra = Record<string, unknown>;
const base = (head: string, variant: string, inputs: string[], extra: Extra) => {
    const zero = inputs.map(() => 0);
    return { format: 1, head, variant, inputs, fill: zero, mean: zero, scale: inputs.map(() => 1), trained_on: 'made up for a test', examples: [] as unknown[], ...extra };
};
const withExample = (model: ReturnType<typeof base>, example: (m: Portable) => unknown) => JSON.stringify({ ...model, examples: [example(model as unknown as Portable)] });
const rawExample = (m: Portable) => {
    const raw = Object.fromEntries(m.inputs.map((name, i) => [name, (i % 7 + 1) / 10]));
    return { raw, proba: chances(m, raw) };
};

/** A yes-or-no model: the weights for the inputs it reads, and where the chance is one half. */
export const yesNo = (head: string, variant: string, weights: Record<string, number>, intercept = 0, extra: Extra = {}) =>
    withExample(base(head, variant, Object.keys(weights), { kind: 'logistic', classes: [0, 1], coef: [Object.values(weights)], intercept: [intercept], cut: 0.5, ...extra }), rawExample);

export const LONG_STORY = 'Once there was a little green alien who came down from the sky. He was sad because he wanted a friend. Then he saw a girl in the park and she was scared. '
    + 'The alien said hello, so they decided to play a game. After that they were happy, and finally the alien went home.';
/** Scores a story part higher the longer the story is: about 30 words is the middle. */
const storyPart = (part: string) => withExample(
    base('story', `Made up (${part})`, ['words'], { kind: 'softmax', classes: [0, 1, 2, 3], coef: [[-4], [-2], [2], [4]], intercept: [0, 0, 0, 0], mean: [Math.log(30)], floor: 0.002, cut: 0.5 }),
    m => ({ text: LONG_STORY, proba: chances(m, storyMeasures(LONG_STORY)!) }));

/** A body that claps: 64 poses of 13 points, and no travel. */
export const clapping = () => ({
    pose: Array.from({ length: STEPS }, (_, t) => Array.from({ length: 39 }, (_, k) => Math.sin(k) + (k === 16 || k === 19 ? 0.3 * Math.sin(t / 2) : 0))),
    travel: Array.from({ length: STEPS }, () => [0, 0, 0])
});
/** Always most sure of `sees`, whatever the body does. */
const movement = (sees: keyof typeof MOVES) => {
    const classes = ['Drumming', ...Object.values(MOVES)], inputs = Array.from({ length: 139 }, (_, i) => `m${i}`);
    const coef = classes.map((_, k) => inputs.map((_, i) => ((k * 7 + i * 3) % 11 - 5) / 500));
    return withExample(base('movement', 'mp13', inputs, { kind: 'softmax', classes, coef, intercept: classes.map(name => name === MOVES[sees] ? 3 : 0) }), m => {
        const numbers = movementMeasures(clapping());
        return { ...clapping(), proba: chances(m, Object.fromEntries(m.inputs.map((name, i) => [name, numbers[i]]))) };
    });
};

const questions = (weight: number) => Object.fromEntries(Array.from({ length: QUESTIONS }, (_, i) => [`q${i + 1}_miss_share`, weight]));
export const fixtures = (sees: keyof typeof MOVES = 'squat') => [
    // A hand that lands close to the middle counts as an adult's
    yesNo('touch', 'phone taps', { tap_miss_w: -400, tap_miss_spread_w: 0 }, 4), yesNo('touch', 'tablet taps', { tap_miss_w: -400, tap_miss_spread_w: 0 }, 4),
    yesNo('touch', 'phone drags', { drag_time_w: 0, drag_time_spread: 0, drag_extra_path: 0, drag_wobble: -200, drag_uneven_speed: 0, drag_pauses: 0 }, 2),
    // Unsteadier than the other children counts
    yesNo('attention', 'one load', Object.fromEntries(ATTENTION_NAMES.map(name => [name, name === 'rt_variation' ? 40 : 0]))),
    // Asks for an easy-against-hard comparison, which one round cannot give, so it must never be picked
    yesNo('attention', 'two loads', { rt_variation: 40, load_cost: 1 }),
    // More than an eighth of the touches wrong counts
    yesNo('dyslexia', 'desktop games only', questions(1), -4), yesNo('dyslexia', 'desktop games and age', { age: 0, ...questions(1) }, -4),
    // The study's tablet game never asked question 29
    yesNo('dyslexia', 'tablet games and age', { age: 0, ...questions(1), q29_miss_share: 0, q1_score: 0 }, -4),
    // Needs answers this app never asks for, so it must never be picked
    yesNo('dyslexia', 'desktop all answers', { ...questions(1), native_language: 1 }, -4),
    ...Object.keys(STORY_PARTS).map(storyPart), movement(sees)
];

export const shelfOf = (files: string[]): Shelf => verified({ models: files.map(parseModel), refused: [], folder: 'test' });

/** Made-up files of the models that learn from the platform's own play data. */
export const ownTables = () => {
    const age = [{ game: 'memory', gameVersion: 1, measure: 'pairs', children: 120, ages: [36, 96], centre: 60, width: 12, mean: [10, 2], spread: [Math.log(2), 0] }];
    return JSON.stringify({
        format: 1, head: 'own-tables', kind: 'tables', trained_on: 'made up for a test',
        progress: [{ game: 'memory', gameVersion: 1, measure: 'pairs', pairs: 40, icc: 0.9, error: 1, practice: 0.5 }, { game: 'memory', gameVersion: 1, measure: 'tries', pairs: 40, icc: 0.4, error: 1, practice: 0 }],
        age, maps: [{ game: 'memory', gameVersion: 1, rounds: 400, inputs: ['pairs', 'tries'], mean: [10, 20], scale: [2, 5], parts: [[1, 0], [0, 1]], kept: [0.6, 0.4] }],
        // At 72 months the usual value is 10 + 2 * 1 = 12 and the spread 2
        examples: [{ game: 'memory', gameVersion: 1, measure: 'pairs', ageMonths: 72, value: 15, distance: 1.5 }]
    });
};
/** Thinks a level is about right when it is one above the last after an easy round, and the same otherwise. */
export const ownLevel = (game = 'memory', step = 3) => withExample(
    base('own-level', game, ['last_success', 'step'], { kind: 'softmax', classes: ['easy', 'hard', 'right'], coef: [[0, -step], [0, step], [0, 0]], intercept: [0, 0, 1] }), rawExample);
/** Calls a very short or a very long round helped. */
export const ownAdditive = () => withExample(base('own-round-checker', 'made up', ['duration_s'],
    { kind: 'additive', classes: [0, 1], fill: [60], mean: [60], scale: [30], curves: [{ at: [-1, 0, 3], to: [2, -2, 2] }], coef: [[1]], intercept: [0], cut: 0.5 }), rawExample);
/** A usual child of 60 months has ability 0, and each level is one step harder than the one before. */
export const ownAbility = (game = 'trace') => {
    const model: Ability = { kind: 'ability', difficulty: [-2, -1, 0, 1, 2], line: [-3, 0.05], within: 0.5, between: 1 };
    const history: [number, number][] = [[2, 0.8], [3, 0.6]];
    return JSON.stringify({ format: 1, head: 'own-level', variant: game, ...model, trained_on: 'made up for a test',
        examples: [{ history, ageMonths: 70, level: 3, chance: rightChance(model, 3, history.map(([level, success]) => ({ level, success })), 70) }] });
};
export const ownFiles = () => [
    ownLevel(), ownAbility(), ownTables(),
    // A break after three rounds in one sitting, and "helped" for a round that went very well
    yesNo('own-break', 'all games', { sitting_rounds: 1 }, -2.5), yesNo('own-round-checker', 'all games', { success: 10 }, -9)
];
