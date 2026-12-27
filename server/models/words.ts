/**
 * A second reader for typed stories. The seven story files look at how a story is built (inputs.ts); this one looks at which words
 * and pairs of words are in it. For each part the two chances are joined, and the joined number says whether the part is clearly there.
 * The steps are in the file's own "how" list, and it brings six worked examples for each part.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';

const row = z.array(z.number());
const file = z.looseObject({
    format: z.literal(1), head: z.literal('story'), variant: z.string().min(1).max(120), floor: z.number().positive(), trained_on: z.string(),
    words: z.looseObject({ vocabulary: z.record(z.string(), z.int().min(0)), idf: row }),
    parts: z.record(z.string(), z.looseObject({
        clearly_there_from_score: z.int().min(1).max(3), classes: z.array(z.int().min(0).max(3)).min(2), coef: z.array(row).min(2), intercept: row,
        join: z.strictObject({ measures: z.number(), words: z.number(), constant: z.number() }), cut: z.number(),
        examples: z.array(z.looseObject({
            story_number_in_the_examples_of_the_part_file: z.int().min(0), chance_measures: z.number(), chance_words: z.number(), joined: z.number(), clearly_there: z.boolean()
        })).min(1)
    }))
});
export type StoryWords = z.infer<typeof file> & { id: string };

export function parseWords(text: string): StoryWords {
    const model = file.parse(JSON.parse(text)), n = model.words.idf.length, places = Object.values(model.words.vocabulary);
    if (places.length !== n || new Set(places).size !== n || places.some(i => i >= n)) throw new Error('the word list and its weights do not fit');
    if (Object.values(model.parts).some(p => p.coef.length !== p.classes.length || p.intercept.length !== p.classes.length || p.coef.some(c => c.length !== n))) throw new Error('a part does not fit the word list');
    return { ...model, id: createHash('sha256').update(text).digest('hex').slice(0, 12) };
}

/** The weight of every known word and pair in the story, by its place in the word list. */
function weights({ words }: StoryWords, story: string): [number, number][] {
    // The stories it learned from were typed without apostrophes, as in "didnt"
    const found = story.replace(/['’]/g, '').toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) ?? [];
    const times = new Map<number, number>();
    for (const term of [...found, ...found.slice(1).map((word, i) => `${found[i]} ${word}`)]) {
        // A story may hold a word such as "constructor", which every object has
        if (!Object.hasOwn(words.vocabulary, term)) continue;
        const place = words.vocabulary[term];
        times.set(place, (times.get(place) ?? 0) + 1);
    }
    const list = [...times].map(([place, n]): [number, number] => [place, (1 + Math.log(n)) * words.idf[place]]);
    const length = Math.hypot(...list.map(([, v]) => v)) || 1;
    return list.map(([place, v]) => [place, v / length]);
}

const logit = (p: number) => { const kept = Math.min(0.9999, Math.max(0.0001, p)); return Math.log(kept / (1 - kept)); };

/** `measures`: the chance of the part's own file that the part is clearly there. Null when this file does not know the part. */
export function joinWords(model: StoryWords, part: string, story: string, measures: number) {
    const p = Object.entries(model.parts).find(([name]) => name.toLowerCase() === part.toLowerCase())?.[1];
    if (!p) return null;
    const x = weights(model, story);
    const scores = p.coef.map((c, k) => x.reduce((sum, [place, v]) => sum + c[place] * v, p.intercept[k]));
    const top = Math.max(...scores), raised = scores.map(s => Math.exp(s - top)), all = raised.reduce((a, b) => a + b, 0);
    const four = [0, 1, 2, 3].map(score => { const k = p.classes.indexOf(score); return Math.max(model.floor, k < 0 ? 0 : raised[k] / all); });
    const words = four.slice(p.clearly_there_from_score).reduce((a, b) => a + b, 0) / four.reduce((a, b) => a + b, 0);
    const joined = p.join.measures * logit(measures) + p.join.words * logit(words) + p.join.constant;
    return { words, joined, there: joined >= p.cut };
}
