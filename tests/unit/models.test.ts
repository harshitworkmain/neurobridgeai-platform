/** The code around the trained models, tried with model files typed by hand. No trained model is needed, and none is in the repository. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stateAt } from '../../src/portal/games/engine.ts';
import { lettersLogic, QUESTIONS } from '../../src/portal/games/letters.logic.ts';
import { MOVES, movesLogic } from '../../src/portal/games/moves.logic.ts';
import {
    attentionAnswer, attentionMeasured, dyslexiaAnswer, fingerprint, movementAnswer, reference, speechAnswer, STORY_PARTS, storyAnswer, summarise, touchAnswer, type Note
} from '../../server/models/heads.ts';
import { attentionMeasures, boardShare, dragMeasures, dyslexiaInputs, evenPoses, movementMeasures, storyMeasures, tabletQuestions, tapMeasures } from '../../server/models/inputs.ts';
import { verified } from '../../server/models/heads.ts';
import { ACCURACY, ADVISORY, counts, MINIMUM } from '../../server/models/accuracy.ts';
import { chances, HEADS, parseModel, pick, readModels, type Head } from '../../server/models/portable.ts';
import { joinWords, parseWords } from '../../server/models/words.ts';
import { speechService } from '../../server/models/speech.ts';
import { clapping, fixtures, LONG_STORY, shelfOf, yesNo } from '../support/models.ts';
import { body, bubbleRound, lettersRound, movesRound, starRound, steadyStars, traceRound } from '../support/rounds.ts';

const shelf = shelfOf(fixtures());
const phone = { width: 380, height: 800, touch: true }, tablet = { width: 820, height: 1100, touch: true }, laptop = { width: 1400, height: 800, touch: false };
const close = (a: number, b: number, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('a model file gives the chances a person can work out by hand', () => {
    const model = parseModel(yesNo('touch', 'x', { a: 2, b: -1 }, 0.5));
    // 2 * 1 - 1 * 3 + 0.5 = -0.5
    close(chances(model, { a: 1, b: 3 })[1], 1 / (1 + Math.exp(0.5)));
    // A missing input takes the file's own filler, here 0
    close(chances(model, { a: 1 })[1], 1 / (1 + Math.exp(-2.5)));
    close(chances(model, { a: 1, b: null })[1], 1 / (1 + Math.exp(-2.5)));
    const many = shelf.models.find(m => m.head === 'story')!;
    close(chances(many, storyMeasures(LONG_STORY)!).reduce((a, b) => a + b, 0), 1);
});

test('a file whose own example comes out differently is refused, and so is a file of another shape', () => {
    const good = JSON.parse(yesNo('touch', 'x', { a: 2 }));
    assert.throws(() => parseModel(JSON.stringify({ ...good, examples: [{ raw: { a: 1 }, proba: [0.5, 0.5] }] })), /comes out differently/);
    assert.throws(() => parseModel(JSON.stringify({ ...good, coef: [[1, 2]] })), /do not fit/);
    assert.throws(() => parseModel(JSON.stringify({ ...good, mean: [] })), /one number for each input/);
    assert.throws(() => parseModel(JSON.stringify({ ...good, format: 2 })));
    assert.throws(() => parseModel('import os'));

    const folder = mkdtempSync(join(tmpdir(), 'models-'));
    mkdirSync(join(folder, 'touch'));
    writeFileSync(join(folder, 'touch', 'a.json'), yesNo('touch', 'phone taps', { tap_miss_w: 1 }));
    writeFileSync(join(folder, 'b.json'), yesNo('weather', 'x', { a: 1 }));
    writeFileSync(join(folder, 'c.json'), '{"format":1}');
    writeFileSync(join(folder, 'own.json'), yesNo('own-round-checker', 'x', { a: 1 }));
    writeFileSync(join(folder, 'notes.txt'), 'not a model');
    const read = readModels(folder);
    assert.deepEqual(read.models.map(m => m.head).sort(), ['own-round-checker', 'touch']);
    assert.deepEqual(read.refused.map(r => r.file), ['b.json', 'c.json']);
    assert.deepEqual(readModels(join(folder, 'missing')).models, []);
});

test('a changed file gives a head a new fingerprint, so its notes are made again', () => {
    const other = shelfOf([...fixtures(), yesNo('touch', 'phone both', { tap_miss_w: 1 })]);
    assert.notEqual(fingerprint(shelf, 'touch'), fingerprint(other, 'touch'));
    assert.equal(fingerprint(shelf, 'story'), fingerprint(other, 'story'));
});

test('a head whose model is right for fewer than 75% of new people, or is held back for a reason, is advisory, and no other', () => {
    assert.deepEqual(['story', 'attention', 'looking', 'dyslexia'].filter(head => !ADVISORY.includes(head as Head)), []);
    assert.deepEqual(['movement', 'touch'].filter(head => ADVISORY.includes(head as Head)), []);
    // Just over the line, and held for a weakness the app cannot notice
    assert.ok(ACCURACY.looking.right >= MINIMUM && ACCURACY.looking.held);
    assert.equal(HEADS.length, 7);
    assert.equal(MINIMUM, 0.75);
    for (const [head, { right, held }] of Object.entries(ACCURACY)) assert.equal(ADVISORY.includes(head as Head), right < 0.75 || !!held, head);
    // The touch models are not equally good: taps alone are right for 71% and 72%
    assert.deepEqual([['phone', 'taps'], ['phone', 'drags'], ['phone', 'both'], ['tablet', 'taps'], ['watch', 'taps']].map(([device, from]) => counts('touch', { device, from })), [false, true, true, false, false]);
});

test('touch: the size of the board comes from the touches themselves', () => {
    const events = bubbleRound(5, 2, 0.5);
    close(boardShare(events, tablet)!, 0.8, 1e-9);
    close(boardShare(events, { width: 1100, height: 820 })!, 0.8 * 1100 / 820, 1e-9); // on its side, measured by the shorter side
    assert.equal(boardShare(events.slice(0, 1), tablet), null);
    assert.equal(boardShare([], tablet), null);
});

test('touch: Bubble Pop gives how far from the middle the finger lands, in screen widths', () => {
    const round = { seed: 5, level: 2, events: bubbleRound(5, 2, 0.5), device: phone };
    const raw = tapMeasures(round)!;
    // Half a radius of a bubble 0.18 of the board wide, on a board 0.8 of the screen wide
    close(raw.tap_miss_w as number, 0.5 * 0.09 * 0.8, 1e-6);
    close(raw.tap_miss_spread_w as number, 0, 1e-6);
    assert.equal(tapMeasures({ ...round, events: bubbleRound(5, 2, 0.5, 7) }), null, 'seven bubbles are too few');
});

test('touch: a hand close to the middle counts as an adult’s, on the model for that device', () => {
    const answer = (off: number, device = phone) => touchAnswer(shelf, 'bubbles', { seed: 5, level: 2, events: bubbleRound(5, 2, off), device });
    const near = answer(0.05), far = answer(0.9);
    assert.deepEqual([near.state, near.output.flagged, near.output.device, near.output.from, near.model], ['done', true, 'phone', 'taps', 'phone taps']);
    assert.deepEqual([far.state, far.output.flagged], ['done', false]);
    assert.ok((near.output.chance as number) > (far.output.chance as number));
    assert.equal(answer(0.05, tablet).model, 'tablet taps');
    assert.equal(answer(0.05, { width: 800, height: 380, touch: true }).model, 'phone taps', 'a phone on its side is still a phone');
    assert.equal(answer(0.05, { width: 1100, height: 820, touch: true }).model, 'tablet taps');
    assert.deepEqual(answer(0.05, laptop).output, { reason: 'not_touch' });
    assert.deepEqual(touchAnswer(shelf, 'bubbles', { seed: 5, level: 2, events: bubbleRound(5, 2, 0.05, 3), device: phone }).output, { reason: 'too_few' });
    assert.deepEqual(touchAnswer(shelfOf([]), 'bubbles', { seed: 5, level: 2, events: bubbleRound(5, 2, 0.05), device: phone }).output, { reason: 'no_model' });
});

test('touch: Trace Trail counts only its two straight lines, each drawn in one go', () => {
    const steady = dragMeasures({ seed: 5, level: 1, events: traceRound(5), device: phone })!;
    const shaky = dragMeasures({ seed: 5, level: 1, events: traceRound(5, 0.02), device: phone })!;
    close(steady.drag_wobble as number, 0, 1e-9);
    assert.ok((shaky.drag_wobble as number) > 0.01);
    close(steady.drag_extra_path as number, 1, 1e-6);
    assert.ok((shaky.drag_extra_path as number) > 1);
    assert.equal(dragMeasures({ seed: 5, level: 3, events: [], device: phone }), null);
    // The Measure round opens with the two lines, so it is read like level 1
    assert.deepEqual(dragMeasures({ seed: 5, level: 3, events: traceRound(5, 0.02, 3), device: phone })!.drag_wobble !== null, true);
    assert.equal(touchAnswer(shelf, 'trace', { seed: 5, level: 3, events: traceRound(5, 0, 3), device: phone }).state, 'done');
    assert.equal(dragMeasures({ seed: 5, level: 4, events: traceRound(5, 0, 4), device: phone }), null, 'letters have no straight lines of their own');
    const answer = touchAnswer(shelf, 'trace', { seed: 5, level: 1, events: traceRound(5), device: phone });
    assert.deepEqual([answer.model, answer.output.from, answer.output.flagged], ['phone drags', 'drags', true]);
    // With a round of Bubble Pop from the same sitting, the model for both is asked. Without one, or from another device, it is not.
    const both = shelfOf([...fixtures(), yesNo('touch', 'phone taps and drags', { tap_miss_w: 1, drag_wobble: 1 })]);
    const lines = { seed: 5, level: 3, events: traceRound(5, 0, 3), device: phone }, taps = { seed: 5, level: 2, events: bubbleRound(5, 2, 0.05), device: phone };
    const together = touchAnswer(both, 'trace', lines, taps);
    assert.deepEqual([together.output.from, together.model], ['both', 'phone taps and drags']);
    assert.equal(touchAnswer(both, 'bubbles', taps, lines).model, 'phone taps and drags');
    assert.deepEqual([touchAnswer(both, 'trace', lines).model, touchAnswer(both, 'trace', lines, { ...taps, device: tablet }).model], ['phone drags', 'phone drags']);
    // Without a model for both, the round's own numbers are used, never the other round's alone
    assert.equal(touchAnswer(shelf, 'bubbles', taps, lines).model, 'phone taps');
    // There is no made-up model for drags on a tablet
    assert.deepEqual(touchAnswer(shelf, 'trace', { seed: 5, level: 1, events: traceRound(5), device: tablet }).output, { reason: 'no_model' });
});

test('attention: Star Catcher is read as the studies read their tasks', () => {
    const times = [400, 500, 600];
    const raw = attentionMeasures({ seed: 5, level: 2, events: starRound(5, 2, ({ star, i }) => star ? times[i % 3] : null), device: phone })!;
    close(raw.median_rt as number, 0.5, 0.11);
    assert.equal(raw.missed, 0);
    assert.equal(raw.errors, 0);
    assert.equal(raw.too_fast, 0);
    assert.ok((raw.rt_variation as number) > 0.1 && (raw.rt_variation as number) < 0.3);

    // A quarter of the stars missed, and every cloud touched
    const careless = attentionMeasures({ seed: 5, level: 2, events: starRound(5, 2, ({ star, i }) => star && i % 4 === 0 ? null : 450), device: phone })!;
    assert.ok((careless.missed as number) > 0.15 && (careless.missed as number) < 0.4);
    close(careless.errors as number, 8 / (8 + 24 - Math.round((careless.missed as number) * 24)), 1e-9);

    // Touches quicker than 150 ms are guesses: counted, and left out of the times
    const guessing = attentionMeasures({ seed: 5, level: 2, events: starRound(5, 2, ({ star, i }) => star ? (i % 8 === 1 ? 100 : 450) : null), device: phone })!;
    assert.ok((guessing.too_fast as number) > 0);
    close(guessing.median_rt as number, 0.45, 1e-9);
    assert.equal(attentionMeasures({ seed: 5, level: 2, events: [], device: phone }), null, 'a round that was not played');
});

test('attention: a round waits until enough children have played the level, and is then set beside them', () => {
    const steady = attentionMeasured({ seed: 5, level: 2, events: steadyStars(5, 2), device: phone, finished: true });
    assert.equal(steady.state, 'waiting');
    assert.deepEqual(attentionMeasured({ seed: 5, level: 2, events: steadyStars(5, 2), device: phone, finished: false }).output, { reason: 'not_finished' });

    const measures = steady.output.measures as Record<string, number>;
    const rows = (children: number, each: number) => Array.from({ length: children * each }, (_, i) => ({ childId: `child-${i % children}`, measures }));
    assert.equal(reference(rows(9, 5)), null, 'nine children are too few');
    assert.equal(reference(rows(10, 2)), null, 'twenty rounds are too few');
    const ref = reference(rows(10, 3))!;
    assert.deepEqual([ref.rounds, ref.children], [30, 10]);
    assert.equal(attentionAnswer(shelf, measures, null).state, 'waiting');

    const same = attentionAnswer(shelf, measures, ref);
    assert.deepEqual([same.state, same.model, same.output.above], ['done', 'one load', false], 'an average round never stands out, although the model scores it above its own cut-off');
    close(same.output.score as number, 0.5, 1e-9);
    const unsteady = attentionMeasured({ seed: 6, level: 2, events: steadyStars(6, 2, 450, 250), device: phone, finished: true }).output.measures as Record<string, number>;
    assert.ok((attentionAnswer(shelf, unsteady, ref).output.score as number) > 0.9);
    assert.equal(attentionAnswer(shelf, unsteady, ref).output.above, true);
    const steadier = attentionMeasured({ seed: 6, level: 2, events: steadyStars(6, 2, 450, 5), device: phone, finished: true }).output.measures as Record<string, number>;
    assert.deepEqual([attentionAnswer(shelf, steadier, ref).output.above, attentionAnswer(shelf, steadier, ref).state], [false, 'done']);
    // Forty different rounds: a tenth of them stand out, and no more
    const mixed = Array.from({ length: 40 }, (_, i) => ({ childId: `child-${i % 10}`, measures: { ...measures, rt_variation: 0.05 + i / 100 } }));
    const among = reference(mixed)!;
    assert.deepEqual(mixed.map((r, i) => attentionAnswer(shelf, r.measures, among).output.above ? i : -1).filter(i => i >= 0), [36, 37, 38, 39]);
});

test('attention: a short round still finds the one-load model, and never the model that needs two difficulties', () => {
    // Fewer than 20 good answers: only the four simplest measures exist
    const few = attentionMeasures({ seed: 5, level: 2, events: starRound(5, 2, ({ star, i }) => star && i < 20 ? 450 + i : null), device: phone })!;
    assert.equal(few.slow_tail, undefined);
    const ref = { rounds: 30, children: 10, mean: { rt_variation: 0.1 }, all: [few] };
    assert.equal(attentionAnswer(shelf, few, ref).model, 'one load');
    assert.deepEqual(attentionAnswer(shelfOf([yesNo('attention', 'two loads', { rt_variation: 1, load_cost: 1 })]), few, ref).output, { reason: 'no_model' });
});

test('dyslexia: only a finished Measure round of Letter Detective is read, with the model that fits what is known', () => {
    const counts = (wrongEvery: number) => stateAt(lettersLogic, 5, 3, lettersRound(5, 3, wrongEvery)).counts;
    const careful = counts(0), careless = counts(2);
    assert.equal(careful.length, QUESTIONS);
    const raw = dyslexiaInputs(careful, 7)!;
    assert.equal(Object.keys(raw).length, 1 + QUESTIONS * 6);
    assert.equal(raw.q1_score, careful[0].hits);
    close(raw.q1_clicks as number, Math.log1p(careful[0].clicks));
    assert.equal(dyslexiaInputs(careful.slice(1), 7), null);

    const good = dyslexiaAnswer(shelf, careful, 7, laptop), poor = dyslexiaAnswer(shelf, careless, 7, laptop);
    assert.deepEqual([good.state, good.model, good.output.flagged, good.output.wrong, good.output.version], ['done', 'desktop games and age', false, 0, 'desktop']);
    assert.deepEqual([poor.output.flagged, poor.model], [true, 'desktop games and age']);
    assert.ok((poor.output.wrong as number) > 20);
    assert.equal(dyslexiaAnswer(shelf, careful, null, laptop).model, 'desktop games only', 'without an age, the model that needs none');
    assert.deepEqual(dyslexiaAnswer(shelf, null, 7, laptop).output, { reason: 'not_finished' });
    assert.deepEqual(dyslexiaAnswer(shelfOf([yesNo('dyslexia', 'desktop all answers', { q1_hits: 1, native_language: 1 })]), careful, 7, laptop).output, { reason: 'no_model' });

    // A finger on a screen gets the tablet study's model, which counts every touch as the score and knows only the questions that study asked at this age
    const finger = dyslexiaInputs(careless, 7, true)!;
    assert.equal(finger.q1_score, careless[0].clicks);
    assert.deepEqual([finger.q13_hits, finger.q29_hits, finger.q31_clicks], [null, null, null], 'not asked of a seven-year-old on a tablet');
    assert.equal(dyslexiaInputs(careless, 13, true)!.q31_hits, careless[30].hits);
    assert.deepEqual(tabletQuestions(7).length, 19);
    assert.deepEqual(tabletQuestions(10).length, 27);
    assert.deepEqual(tabletQuestions(null), tabletQuestions(15));
    const touched = dyslexiaAnswer(shelf, careless, 10, tablet);
    assert.deepEqual([touched.model, touched.output.version, touched.output.flagged], ['tablet games and age', 'tablet', true]);
    // Nobody in the study played on a phone, upright or held sideways
    assert.deepEqual(dyslexiaAnswer(shelf, careless, 10, phone).output, { reason: 'phone' });
    assert.deepEqual(dyslexiaAnswer(shelf, careless, 10, { width: 800, height: 360, touch: true }).output, { reason: 'phone' });
    // The study had children of 7 to 17, so nothing is said about a younger or an older one
    assert.deepEqual(dyslexiaAnswer(shelf, careless, 6.9, laptop).output, { reason: 'age' });
    assert.deepEqual(dyslexiaAnswer(shelf, careless, 18, laptop).output, { reason: 'age' });
});

test('story: only English stories of 15 words or more are read, part by part', () => {
    const long = storyAnswer(shelf, LONG_STORY, 'en');
    assert.equal(long.state, 'done');
    const parts = long.output.parts as Record<string, { chances: number[]; score: number; there: boolean }>;
    assert.deepEqual(Object.keys(parts), ['Char', 'Sett', 'IE', 'Plan', 'Act', 'Con', 'ENP']);
    assert.ok(Object.values(parts).every(p => p.there && p.score === 3 && p.chances.length === 4));
    assert.equal(long.output.words, LONG_STORY.match(/[A-Za-z']+/g)!.length);

    const short = storyAnswer(shelf, 'The alien came down. He saw a girl. They played a game and then he went home.', 'en');
    assert.ok(Object.values(short.output.parts as typeof parts).every(p => !p.there));
    assert.deepEqual(storyAnswer(shelf, 'The alien came down.', 'en').output, { reason: 'too_short' });
    assert.deepEqual(storyAnswer(shelf, LONG_STORY, 'hi').output, { reason: 'language' });
    assert.deepEqual(storyAnswer(shelfOf([]), LONG_STORY, 'en').output, { reason: 'no_model' });
    // One part without its file means no answer, not a guess for that part
    assert.deepEqual(storyAnswer(shelfOf(fixtures().filter(f => !f.includes('(Plan)'))), LONG_STORY, 'en').output, { reason: 'no_model' });
});

test('story: the word counts join the part files, and a file that does not repeat its examples is refused', () => {
    const plain = storyAnswer(shelf, LONG_STORY, 'en').output.parts as Record<string, { chances: number[]; score: number; there: boolean }>;
    // Only "alien" is known here, and it speaks for the highest score. The weight of the part file is 1 and that of the words 2.
    const write = (edit: (examples: Record<string, unknown>[]) => void = () => {}) => {
        const parts = Object.fromEntries(Object.entries(STORY_PARTS).map(([part, from]) => {
            const measures = plain[part].chances.slice(from).reduce((a, b) => a + b, 0), p = [0, 1, 2, 3].map(k => Math.exp(k === 3 ? -9 : 0)), sum = p.reduce((a, b) => a + b, 0);
            const four = p.map(v => Math.max(0.002, v / sum)), words = four.slice(from).reduce((a, b) => a + b, 0) / four.reduce((a, b) => a + b, 0);
            const kept = Math.min(0.9999, measures), joined = Math.log(kept / (1 - kept)) + 2 * Math.log(words / (1 - words));
            return [part.toLowerCase(), {
                clearly_there_from_score: from, classes: [0, 1, 2, 3], coef: [[0], [0], [0], [-9]], intercept: [0, 0, 0, 0], join: { measures: 1, words: 2, constant: 0 }, cut: 100,
                examples: [{ story_number_in_the_examples_of_the_part_file: 0, chance_measures: measures, chance_words: words, joined, clearly_there: false }]
            }];
        }));
        edit(Object.values(parts).flatMap(p => p.examples));
        return parseWords(JSON.stringify({ format: 1, head: 'story', variant: 'made up', floor: 0.002, trained_on: 'made up', words: { vocabulary: { alien: 0 }, idf: [2] }, parts }));
    };
    const joined = verified({ ...shelf, words: write() });
    assert.deepEqual(joined.refused, []);
    const answer = storyAnswer(joined, LONG_STORY, 'en'), parts = answer.output.parts as typeof plain;
    assert.match(answer.model, /word counts/);
    // The scores stay those of the part files. Only "clearly there" follows the joined number, and nothing reaches a cut of 100.
    assert.deepEqual(Object.values(parts).map(p => [p.score, p.there]), Object.values(plain).map(p => [p.score, false]));
    assert.ok(Object.values(plain).some(p => p.there));
    assert.notEqual(fingerprint(joined, 'story'), fingerprint(shelf, 'story'), 'old notes are made again');
    assert.equal(fingerprint(joined, 'touch'), fingerprint(shelf, 'touch'));

    const wrong = verified({ ...shelf, words: write(e => { e[0].chance_words = 0.5; }) });
    assert.deepEqual([wrong.words, wrong.refused.length], [undefined, 1]);
    assert.equal(storyAnswer(wrong, LONG_STORY, 'en').model, 'Logistic regression');
    assert.equal(verified({ ...shelfOf([]), words: write() }).words, undefined, 'without the part files there is nothing to join');
    // A word every JavaScript object has, and apostrophes the training stories did not have
    const model = { ...write(), words: { vocabulary: { didnt: 0 }, idf: [2] } };
    assert.equal(joinWords(model, 'Char', 'constructor', 0.5)!.words, joinWords(model, 'Char', 'nothing known', 0.5)!.words);
    assert.equal(joinWords(model, 'Char', 'didn’t', 0.5)!.words, joinWords(model, 'Char', "Didn't", 0.5)!.words);
    assert.notEqual(joinWords(model, 'Char', 'didn’t', 0.5)!.words, joinWords(model, 'Char', 'nothing known', 0.5)!.words);
});

test('story: a part the training stories never scored still gets a small chance', () => {
    const noThree = JSON.parse(fixtures().find(f => f.includes('(Char)'))!);
    const three = { ...noThree, classes: [0, 1, 2], all_classes: [0, 1, 2, 3], coef: noThree.coef.slice(0, 3), intercept: [0, 0, 0], examples: [{ raw: { words: 3 }, proba: [0, 0, 0] }] };
    three.examples[0].proba = chances(three, { words: 3 });
    const others = fixtures().filter(f => !f.includes('(Char)'));
    const { Char } = storyAnswer(shelfOf([...others, JSON.stringify(three)]), LONG_STORY, 'en').output.parts as Record<string, { chances: number[] }>;
    assert.ok(Char.chances[3] > 0.001 && Char.chances[3] < 0.01);
    close(Char.chances.reduce((a, b) => a + b, 0), 1);
});

test('movement: the saved body points become 64 even poses around the hips', () => {
    const frames = Array.from({ length: 40 }, (_, i) => ({ t: i * 100, points: body(0.3 * Math.sin(i / 3)).map(p => p.map(v => v * 2)), hips: [0.5 + i / 400, 0.4, 0] }));
    const even = evenPoses(frames)!;
    assert.deepEqual([even.pose.length, even.pose[0].length, even.travel.length, even.travel[0].length], [64, 39, 64, 3]);
    // The body is one unit tall from hips to shoulders, whatever the unit was, and the hips are the middle
    close(even.pose[0][4], -1, 1e-9);
    close(even.pose[0][21] + even.pose[0][24], 0, 1e-9);
    close(even.travel[0][0] + even.travel[63][0], 0, 1e-9);
    assert.equal(evenPoses(frames.slice(0, 19)), null, 'too few moments');
    assert.equal(movementMeasures(even).length, 139);
    assert.ok(movementMeasures(clapping()).every(Number.isFinite));
});

test('movement: the camera’s answer is set beside the move that was asked, and a turn without the camera has none', () => {
    const { events, turns } = movesRound(5, 3, ['copied', 'not', 'partly', 'copied'], [0, 2]);
    const s = stateAt(movesLogic, 5, 3, events);
    assert.ok(movesLogic.done(s));
    assert.deepEqual(movesLogic.measures(s), { movesShown: 4, copied: 2, partly: 1, differentMoves: 5, movesFollowed: 2 });
    const answer = movementAnswer(shelf, turns.map((move, i) => ({ move, mark: s.results[i], poses: s.poses[i] })));
    assert.equal(answer.state, 'done');
    const moves = answer.output.moves as { asked: string; mark: string; chance: number | null; seen: string | null; seenChance: number | null }[];
    assert.deepEqual(moves.map(m => m.asked), turns);
    assert.deepEqual(moves.map(m => m.seen), ['squat', null, 'squat', null], 'the made-up model always sees a squat');
    assert.deepEqual(moves.map(m => m.mark), ['copied', 'not', 'partly', 'copied']);
    assert.equal(answer.output.followed, 2);
    assert.equal(answer.output.matched, [0, 2].filter(i => turns[i] === 'squat').length);
    // Only the moves this game can ask for share the chance, so a move of the study that is not in the game gets none
    assert.ok(moves[0].seenChance! > 0.5 && moves[0].seenChance! <= 1 && moves[0].chance! <= moves[0].seenChance!);
    assert.ok(Object.keys(MOVES).includes(moves[0].seen!));

    // A round with a clap has a fifth turn, so one round is enough for a clear sign
    const five = movesRound(1, 3, Array(5).fill('copied'), [0, 1, 2, 3, 4]), done = stateAt(movesLogic, 1, 3, five.events);
    assert.ok(five.turns.includes('clap') && movesLogic.done(done));
    assert.equal(movesLogic.success(done), 1);
    const noted = summarise([note('movement', movementAnswer(shelf, five.turns.map((move, i) => ({ move, mark: done.results[i], poses: done.poses[i] }))).output)]).heads.find(h => h.head === 'movement')!;
    assert.deepEqual([noted.signal, noted.facts], ['clear', { notes: 1, moves: 4, other: 3 }]);

    const without = movesRound(5, 3, ['copied', 'copied', 'copied', 'copied']);
    const plain = stateAt(movesLogic, 5, 3, without.events);
    assert.deepEqual(movementAnswer(shelf, without.turns.map((move, i) => ({ move, mark: plain.results[i], poses: plain.poses[i] }))).output, { reason: 'no_camera' });
    assert.deepEqual(movementAnswer(shelfOf([]), []).output, { reason: 'no_model' });
});

test('speech: sounds at or above the cut-off are the ones to listen to first', async () => {
    const reply = { model: 'GRU', modelId: 'abc', cut: 0.6, words: [{ word: 'cat', sounds: [{ sound: 'k', start: 0, end: 0.1, chance: 0.8 }, { sound: 'ae', start: 0.1, end: 0.2, chance: 0.2 }, { sound: 't', start: 0.2, end: 0.3, chance: 0.6 }] }] };
    const answer = speechAnswer(reply);
    assert.deepEqual(answer.output.flagged, [{ word: 'cat', sound: 'k', chance: 0.8 }, { word: 'cat', sound: 't', chance: 0.6 }]);
    assert.equal(answer.output.sounds, 3);
    assert.deepEqual(speechAnswer({ ...reply, words: [] }).output, { reason: 'too_few' });

    assert.equal(speechService(''), null, 'off until its address is set');
    const asked: { url: string; headers: Record<string, string>; body: { audio: string; mimeType: string; text: string } }[] = [];
    const answers = [new Response(JSON.stringify(reply)), new Response('{}', { status: 422 }), new Response('{}', { status: 500 }), new Response('{"model":1}')];
    const service = speechService('http://speech.test:8000', 'secret', (async (url: URL, init: RequestInit) => {
        asked.push({ url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
        return answers.shift()!;
    }) as never)!;
    assert.deepEqual(await service(Buffer.from('sound'), 'audio/webm', 'cat'), reply);
    assert.deepEqual([asked[0].url, asked[0].headers.Authorization, asked[0].body], ['http://speech.test:8000/score', 'Bearer secret', { audio: Buffer.from('sound').toString('base64'), mimeType: 'audio/webm', text: 'cat' }]);
    assert.equal(await service(Buffer.from('x'), 'audio/webm', 'cat'), null, 'the service could not score it');
    await assert.rejects(service(Buffer.from('x'), 'audio/webm', 'cat'), /500/);
    await assert.rejects(service(Buffer.from('x'), 'audio/webm', 'cat'), 'an answer of another shape is not trusted');
});

const note = (head: Head, output: Record<string, unknown>, state: Note['state'] = 'done'): Note => ({ head, state, output, happenedAt: '2026-12-26T10:00:00Z' });
const touched = (flagged: boolean, from = 'drags') => note('touch', { flagged, device: 'phone', from });
const times = (n: number, make: () => Note) => Array.from({ length: n }, make);

test('the overall line: only heads that are accurate enough set it', () => {
    assert.deepEqual(summarise([]).overall, { level: 'unknown', first: [], advisory: [] });
    const calm = [touched(false), note('story', { parts: { Char: { there: true } } })];
    assert.equal(summarise(calm).overall.level, 'nothing');
    const some = summarise([...calm, touched(true)]);
    assert.deepEqual([some.overall.level, some.overall.first], ['watch', ['touch']]);
    const clear = summarise([note('movement', { moves: Array(4).fill({ asked: 'squat', seen: 'clap' }) }), touched(true)]);
    assert.deepEqual([clear.overall.level, clear.overall.first], ['look', ['movement', 'touch']]);
    const spoken = summarise(times(3, () => note('speech', { flagged: [{ sound: 'k' }, { sound: 'k' }, { sound: 's' }] })));
    assert.deepEqual(spoken.overall, ADVISORY.includes('speech') ? { level: 'unknown', first: [], advisory: ['speech'] } : { level: 'look', first: ['speech'], advisory: [] });
    assert.deepEqual(spoken.heads.find(h => h.head === 'speech')!.facts, { notes: 3, sounds: [{ sound: 'k', times: 3 }, { sound: 's', times: 3 }] });
    // Notes that are waiting or have no answer count for nothing
    assert.equal(summarise([note('touch', { reason: 'too_few' }, 'no_answer'), note('attention', { measures: {} }, 'waiting')]).overall.level, 'unknown');
});

test('the overall line: attention and dyslexia can only add a remark, however strongly they speak', () => {
    const loud = [...times(10, () => note('attention', { above: true })), note('dyslexia', { flagged: true })];
    const alone = summarise(loud);
    assert.deepEqual(alone.overall, { level: 'unknown', first: [], advisory: ['attention', 'dyslexia'] });
    assert.ok(alone.heads.filter(h => ['attention', 'dyslexia'].includes(h.head)).every(h => h.signal === 'some'), 'an advisory head never stands out clearly');
    const withOthers = summarise([...loud, touched(false), note('movement', { moves: [] })]);
    assert.equal(withOthers.overall.level, 'nothing');
    assert.deepEqual(withOthers.overall.first, []);
    const remarks = Object.fromEntries(withOthers.heads.map(h => [h.head, h.remarks]));
    assert.deepEqual(remarks, { speech: ['dyslexia'], movement: ['attention'], touch: ['attention'], story: ['dyslexia'], attention: [], looking: [], dyslexia: ['attention'] });
    // Two of three attention rounds above the line, and one dyslexia round below it
    const mixed = summarise([note('attention', { above: true }), note('attention', { above: true }), note('attention', { above: false }), note('dyslexia', { flagged: false })]);
    assert.deepEqual(mixed.overall.advisory, ['attention']);
    assert.deepEqual(summarise([note('attention', { above: true }), note('attention', { above: true })]).overall.advisory, [], 'two rounds are too few to say anything');
});

test('the overall line: touch counts by the model that was used', () => {
    const touchOf = (notes: Note[]) => { const { heads, overall } = summarise(notes), { advisory, signal } = heads.find(h => h.head === 'touch')!; return [advisory, signal, overall.level, overall.advisory]; };
    // Three phone rounds of taps alone would be a clear sign, but that model is not good enough to say so
    assert.deepEqual(touchOf(times(3, () => touched(true, 'taps'))), [true, 'some', 'unknown', ['touch']]);
    // Once there is a round for a better model, the weaker notes are left out
    assert.deepEqual(touchOf([...times(3, () => touched(true, 'taps')), touched(false)]), [false, 'none', 'nothing', []]);
});

test('the overall line: the story head reads the newest story and only adds a remark, and movement needs four moves', () => {
    const parts = (missing: number) => Object.fromEntries(['Char', 'Sett', 'IE', 'Plan', 'Act', 'Con', 'ENP'].map((p, i) => [p, { there: i >= missing }]));
    const story = (missing: number[]) => summarise(missing.map(n => note('story', { parts: parts(n) })));
    assert.deepEqual(story([4, 0]).overall, { level: 'unknown', first: [], advisory: ['story'] });
    const [speech, , , told] = story([4, 0]).heads;
    assert.deepEqual([told.head, told.advisory, told.signal, speech.remarks], ['story', true, 'some', ['story']]);
    assert.deepEqual([story([1]).overall.advisory, story([0, 7]).overall.advisory], [['story'], []]);
    const moves = (other: number, of: number) => note('movement', { moves: Array.from({ length: of }, (_, i) => ({ asked: 'squat', seen: i < other ? 'clap' : 'squat' })) });
    assert.equal(summarise([moves(2, 3)]).overall.level, 'nothing');
    assert.equal(summarise([moves(1, 4)]).overall.level, 'watch');
    assert.equal(summarise([moves(2, 4)]).overall.level, 'look');
    assert.equal(summarise([note('movement', { moves: [{ asked: 'squat', seen: null }, { asked: 'squat', seen: null }] })]).overall.level, 'unknown');
    // The model did not recognise clapping on another study's videos, so those turns say nothing about the child
    const claps = note('movement', { moves: Array(4).fill({ asked: 'clap', seen: 'squat' }) });
    assert.equal(summarise([claps]).overall.level, 'unknown');
    assert.deepEqual(summarise([claps, moves(1, 4)]).heads.find(h => h.head === 'movement')!.facts, { notes: 2, moves: 4, other: 1 });
});

// The trained files are not in the repository. On a machine that has them in models/, this tries each of them on a round played by a script.
test('the trained model files load, repeat their own examples and answer', { skip: !existsSync('models/touch') && 'no trained files in models/ on this machine' }, () => {
    const real = verified(readModels('models'));
    assert.deepEqual(real.refused, []);
    assert.deepEqual(HEADS.filter(h => h !== 'speech' && h !== 'looking').map(h => pick(real, h).length), [1, 6, 7, 2, 4]);
    const chance = (v: unknown) => assert.ok(typeof v === 'number' && v > 0 && v < 1, `${v} is not a chance`);

    for (const device of [phone, tablet]) {
        const taps = touchAnswer(real, 'bubbles', { seed: 5, level: 2, events: bubbleRound(5, 2, 0.3), device });
        const drags = touchAnswer(real, 'trace', { seed: 5, level: 1, events: traceRound(5, 0.01), device });
        assert.deepEqual([taps.state, drags.state], ['done', 'done']);
        assert.match(taps.model, /taps$/);
        assert.match(drags.model, /drags$/);
        const together = touchAnswer(real, 'trace', { seed: 5, level: 3, events: traceRound(5, 0.01, 3), device }, { seed: 5, level: 2, events: bubbleRound(5, 2, 0.3), device });
        assert.deepEqual([together.output.from, /taps and drags/.test(together.model)], ['both', true]);
        chance(together.output.chance);
        chance(taps.output.chance);
        chance(drags.output.chance);
    }
    // A finger that lands far from the middle looks less like an adult's
    const tap = (off: number) => touchAnswer(real, 'bubbles', { seed: 5, level: 2, events: bubbleRound(5, 2, off), device: phone }).output.chance as number;
    assert.ok(tap(0.1) > tap(0.9));

    const measures = attentionMeasures({ seed: 5, level: 2, events: steadyStars(5, 2), device: phone })!;
    const steady = attentionAnswer(real, measures, { rounds: 30, children: 10, mean: measures as Record<string, number>, all: [measures] });
    assert.match(steady.model, /^one load/);
    chance(steady.output.score);

    const counts = stateAt(lettersLogic, 5, 3, lettersRound(5, 3, 3)).counts;
    const byMouse = dyslexiaAnswer(real, counts, 9, laptop), byFinger = dyslexiaAnswer(real, counts, 9, tablet);
    assert.deepEqual([byMouse.model, byFinger.model.slice(0, 20)], ['desktop games and age', 'tablet games and age']);
    assert.deepEqual([byMouse.output.questions, byFinger.output.questions], [32, 27]);
    chance(byMouse.output.chance);
    chance(byFinger.output.chance);
    assert.equal(dyslexiaAnswer(real, counts, null, laptop).model, 'desktop games only');

    assert.ok(real.words, 'the word counts repeat the 42 examples of their file');
    const story = storyAnswer(real, LONG_STORY, 'en');
    const parts = story.output.parts as Record<string, { chances: number[]; score: number }>;
    assert.equal(Object.keys(parts).length, 7);
    for (const part of Object.values(parts)) {
        close(part.chances.reduce((a, b) => a + b, 0), 1);
        assert.ok(part.chances.every(v => v >= 0.0019) && [0, 1, 2, 3].includes(part.score));
    }

    const { events, turns } = movesRound(5, 3, ['copied', 'copied', 'copied', 'copied'], [0, 1, 2, 3]);
    const s = stateAt(movesLogic, 5, 3, events);
    const seen = movementAnswer(real, turns.map((move, i) => ({ move, mark: s.results[i], poses: s.poses[i] })));
    assert.deepEqual([seen.state, seen.output.followed], ['done', 4]);
    for (const move of seen.output.moves as { chance: number; seenChance: number; seen: string }[]) {
        chance(move.chance);
        assert.ok(move.seenChance >= move.chance && Object.keys(MOVES).includes(move.seen));
    }
});
