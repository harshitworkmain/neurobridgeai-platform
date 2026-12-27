/**
 * Small models that run inside this server: a row of numbers goes in, chances come out.
 * Nothing is trained here. The files are made by the training runs and hold only numbers, so opening one cannot run code.
 * Every file brings a few worked examples, and a file whose examples do not come out the same is refused.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { parseWords, type StoryWords } from './words.ts';
import { ageDistance, chances, realChange, rightChance, type Ability, type OwnModels, type Raw, type Tables } from '../../src/portal/games/own.ts';

export { chances, type Raw };

export const HEADS = ['speech', 'movement', 'touch', 'story', 'attention', 'looking', 'dyslexia'] as const;
export type Head = typeof HEADS[number];

const row = z.array(z.number());
const curve = z.strictObject({ at: row.min(1), to: row.min(1) }).refine(c => c.at.length === c.to.length && c.at.every((v, i) => !i || v > c.at[i - 1]), 'the points of a curve must rise');
const file = z.looseObject({
    format: z.literal(1),
    head: z.string(),
    variant: z.string().min(1).max(160),
    kind: z.enum(['logistic', 'softmax', 'additive']),
    inputs: z.array(z.string().min(1)).min(1),
    /** Used when an input is missing */
    fill: row,
    mean: row,
    scale: row,
    classes: z.array(z.union([z.string(), z.number()])).min(2),
    /** Set when some classes never occurred in training. The chances then come in this order, and none is below `floor`. */
    all_classes: z.array(z.union([z.string(), z.number()])).optional(),
    curves: z.array(curve).optional(),
    coef: z.array(row).min(1),
    intercept: row,
    cut: z.number().nullish(),
    floor: z.number().nullish(),
    trained_on: z.string(),
    scores: z.record(z.string(), z.unknown()).optional(),
    examples: z.array(z.looseObject({ raw: z.record(z.string(), z.number().nullable()).optional(), proba: row })).min(1)
});
export type Portable = z.infer<typeof file> & { id: string };

/** How many of the inputs were really measured, so a result can say what it rests on. */
export const known = (model: Portable, raw: Raw) => model.inputs.filter(name => Number.isFinite(raw[name] as number)).length;

export const TOLERANCE = 1e-6;
export function largestGap(a: number[], b: number[]) {
    return a.length === b.length ? Math.max(...a.map((v, i) => Math.abs(v - b[i]))) : Infinity;
}

/** Reads one file. Throws with a reason a person can act on. */
export function parseModel(text: string): Portable {
    const model = file.parse(JSON.parse(text));
    const n = model.inputs.length;
    const rows = model.kind === 'softmax' ? model.classes.length : 1;
    if ([model.fill, model.mean, model.scale].some(list => list.length !== n)) throw new Error('fill, mean and scale must have one number for each input');
    if (model.coef.length !== rows || model.intercept.length !== rows || model.coef.some(c => c.length !== n)) throw new Error('coef and intercept do not fit the inputs and classes');
    if (model.kind !== 'softmax' && model.classes.length !== 2) throw new Error(`a model of the kind ${model.kind} has two classes`);
    if (model.kind === 'additive' ? model.curves?.length !== n : model.curves) throw new Error('an additive model, and no other, has a curve for each input');
    if (model.all_classes && (model.kind !== 'softmax' || model.classes.some(name => !model.all_classes!.includes(name)))) throw new Error('all_classes must hold every class of a softmax model');
    const withId = { ...model, id: createHash('sha256').update(text).digest('hex').slice(0, 12) };
    // Examples that name the inputs are checked here. A head with its own raw material, such as a story or a pose, checks the others.
    for (const [i, example] of model.examples.entries()) {
        if (!example.raw) continue;
        const gap = largestGap(chances(withId, example.raw), example.proba);
        if (!(gap <= TOLERANCE)) throw new Error(`example ${i + 1} comes out differently (by ${gap})`);
    }
    return withId;
}

const text = z.string().min(1).max(80), count = z.int().min(0);
const abilityFile = z.looseObject({
    format: z.literal(1), head: z.literal('own-level'), variant: text, kind: z.literal('ability'), trained_on: z.string(),
    difficulty: row.length(5), line: z.tuple([z.number(), z.number()]), within: z.number().positive(), between: z.number().positive(),
    examples: z.array(z.strictObject({ history: z.array(z.tuple([z.int().min(1).max(5), z.number().min(0).max(1)])), ageMonths: z.number(), level: z.int().min(1).max(5), chance: z.number() })).min(1)
});
export type AbilityFile = Ability & { id: string; variant: string };
/** The kind of level chooser that puts a child's ability and a level's difficulty on one scale. */
export function parseAbility(text: string): AbilityFile {
    const { kind, variant, difficulty, line, within, between, examples } = abilityFile.parse(JSON.parse(text));
    const model = { kind, variant, difficulty, line, within, between, id: createHash('sha256').update(text).digest('hex').slice(0, 12) };
    for (const [i, e] of examples.entries()) {
        const gap = Math.abs(rightChance(model, e.level, e.history.map(([level, success]) => ({ level, success })), e.ageMonths) - e.chance);
        if (!(gap <= TOLERANCE)) throw new Error(`example ${i + 1} comes out differently (by ${gap})`);
    }
    return model;
}

const tablesFile = z.looseObject({
    format: z.literal(1), head: z.literal('own-tables'), kind: z.literal('tables'), trained_on: z.string(),
    progress: z.array(z.strictObject({ game: text, gameVersion: count, measure: text, pairs: count, icc: z.number(), error: z.number().min(0), practice: z.number(),
        regression: z.strictObject({ scale: curve, line: z.tuple([z.number(), z.number(), z.number()]), miss: z.number().positive(), icc: z.number() }).optional() })),
    age: z.array(z.strictObject({
        game: text, gameVersion: count, measure: text, children: count, ages: z.tuple([z.number(), z.number()]), centre: z.number(), width: z.number().positive(),
        mean: row.min(1).max(3), spread: row.min(1).max(2),
        bend: z.strictObject({ way: z.enum(['reshaped', 'lms']), power: z.number(), shift: z.number() }).optional()
    })),
    maps: z.array(z.strictObject({ game: text, gameVersion: count, rounds: count, inputs: z.array(text).min(1), mean: row, scale: row, parts: z.array(row).min(1), kept: row })),
    /** Worked examples of the comparison with children of the same age */
    examples: z.array(z.strictObject({ game: text, gameVersion: count, measure: text, ageMonths: z.number(), value: z.number(), distance: z.number() })),
    /** Worked examples of the comparison of two rounds of one child */
    changes: z.array(z.strictObject({ game: text, gameVersion: count, measure: text, ageMonths: z.number(), first: z.number(), later: z.number(), change: z.enum(['more', 'less', 'same']).nullable() })).default([])
});

/** The tables of the models that learn from the platform's own play data. Checked like the other files: the examples must come out the same. */
export function parseTables(text: string): Tables & { id: string } {
    const { progress, age, maps, examples, changes } = tablesFile.parse(JSON.parse(text));
    if (maps.some(m => [m.mean, m.scale, ...m.parts].some(list => list.length !== m.inputs.length) || m.kept.length !== m.parts.length)) throw new Error('a map does not fit its inputs');
    if (age.length && !examples.length) throw new Error('the comparison by age has no worked example');
    for (const [i, example] of examples.entries()) {
        const made = age.find(r => r.game === example.game && r.gameVersion === example.gameVersion && r.measure === example.measure);
        const distance = made && ageDistance(made, example.ageMonths, example.value);
        if (typeof distance !== 'number' || !(Math.abs(distance - example.distance) <= TOLERANCE)) throw new Error(`example ${i + 1} comes out differently`);
    }
    for (const [i, e] of changes.entries()) {
        const made = progress.find(r => r.game === e.game && r.gameVersion === e.gameVersion && r.measure === e.measure);
        if (!made || realChange(made, e.first, e.later, e.ageMonths) !== e.change) throw new Error(`change ${i + 1} comes out differently`);
    }
    return { progress, age, maps, id: createHash('sha256').update(text).digest('hex').slice(0, 12) };
}

export type Shelf = { models: Portable[]; refused: { file: string; why: string }[]; folder: string; tables?: Tables & { id: string }; abilities?: AbilityFile[]; words?: StoryWords };

/** Every model file in the folder and the folders inside it. A file that cannot be trusted is left out and named. */
export function readModels(folder = process.env.MODELS_DIR || 'models', madeUp = false): Shelf {
    const shelf: Shelf = { models: [], refused: [], folder };
    if (!existsSync(folder)) return shelf;
    for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' }).sort()) {
        if (!name.endsWith('.json')) continue;
        try {
            const text = readFileSync(join(folder, name), 'utf8');
            const about = JSON.parse(text) as { kind?: string; simulated?: boolean; words?: unknown } | null;
            // The training code is tried out on made-up children. What it makes then must never reach a real child.
            if (about?.simulated && !madeUp) throw new Error('made from made-up data, to test the training code only');
            if (about?.kind === 'tables') {
                if (shelf.tables) throw new Error('there is a file with tables already');
                shelf.tables = parseTables(text);
                continue;
            }
            if (about?.kind === 'ability') {
                (shelf.abilities ??= []).push(parseAbility(text));
                continue;
            }
            if (about?.words) {
                if (shelf.words) throw new Error('there is a file with story words already');
                shelf.words = parseWords(text);
                continue;
            }
            const model = parseModel(text);
            if (!(HEADS as readonly string[]).includes(model.head) && !model.head.startsWith('own-')) throw new Error(`unknown head "${model.head}"`);
            shelf.models.push(model);
        } catch (err) {
            shelf.refused.push({ file: name, why: err instanceof z.ZodError ? 'not in the model file format' : (err as Error).message });
        }
    }
    return shelf;
}

export const pick = (shelf: Shelf, head: string, fits: (m: Portable) => boolean = () => true) => shelf.models.filter(m => m.head === head && fits(m));

/** The files that learned from the platform's own play data, as the app needs them. All empty until a training run has made them. */
export function ownModels(shelf: Shelf): OwnModels {
    const numbers = ({ id, variant, kind, inputs, fill, mean, scale, curves, classes, all_classes, coef, intercept, cut, floor }: Portable) =>
        ({ id, variant, kind, inputs, fill, mean, scale, curves, classes, all_classes, coef, intercept, cut, floor });
    const { progress = [], age = [], maps = [] } = shelf.tables ?? {};
    return {
        level: [...shelf.abilities ?? [], ...pick(shelf, 'own-level').map(numbers)], pause: pick(shelf, 'own-break').map(numbers)[0] ?? null, checker: pick(shelf, 'own-round-checker').map(numbers)[0] ?? null,
        tables: shelf.tables ? { progress, age, maps } : null
    };
}
