/** The models that learn from the platform's own play data: what goes into them and how the app uses their answers. Tried with files typed by hand. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stateAt, withChance, type GameEvent, type Logic } from '../../src/portal/games/engine.ts';
import {
    ageDistance, band, centile, chances, checkerInputs, chooserInputs, helpedBefore, pauseInputs, placeOnMap, proposeByAbility, proposeLevel, readOff, realChange, rhythm, rightChance, sittingOf, suggestsBreak,
    tableRow, withModel, type Ability, type Past
} from '../../src/portal/games/own.ts';
import { ownModels, parseAbility, parseModel, parseTables, readModels } from '../../server/models/portable.ts';
import { featureRows, type ExportRound } from '../../server/research/features.ts';
import { ownAbility, ownAdditive, ownFiles, ownLevel, ownTables, shelfOf } from '../support/models.ts';

const past = (game: string, at: number, finished = true): Past => ({ game, mode: 'play', level: 2, finished, at });

test('a sitting ends after half an hour without a round', () => {
    const before = [past('a', 0), past('b', 40, false), past('b', 60)];
    assert.equal(sittingOf(before, 80).length, 2);
    assert.equal(sittingOf(before, 90).length, 0);
    assert.equal(sittingOf(before.slice(0, 2), 69).length, 1);
    // The same numbers as the made-up data for the training code gives (ml/own_data/test_tables.py)
    assert.deepEqual(pauseInputs(before, 80, { game: 'b', mode: 'play', level: 2 }, 50),
        { sitting_rounds: 2, sitting_unfinished: 1, last_unfinished: 0, sitting_minutes: 40, same_game_run: 2, measure: 0, level: 2, age_months: 50, own_unfinished: 2 / 8 });
    assert.deepEqual(pauseInputs([], 5, { game: 'b', mode: 'measure', level: 3 }, 50),
        { sitting_rounds: 0, sitting_unfinished: 0, last_unfinished: null, sitting_minutes: 0, same_game_run: 0, measure: 1, level: 3, age_months: 50, own_unfinished: 1 / 5 });
});

test('the rhythm of a round is told from its events', () => {
    const events = [0, 100, 400, 1000].map(t => ({ t, type: 'x', data: {} }));
    assert.deepEqual(rhythm(events), { duration_s: 1, events: 4, gap_mean_ms: 1000 / 3, gap_spread_ms: Math.sqrt(((100 - 1000 / 3) ** 2 + (300 - 1000 / 3) ** 2 + (600 - 1000 / 3) ** 2) / 2), gap_max_ms: 600 });
    assert.deepEqual(rhythm([]), { duration_s: 0, events: 0, gap_mean_ms: null, gap_spread_ms: null, gap_max_ms: null });
    assert.deepEqual(Object.keys(checkerInputs(events, { level: 2, success: 0.5, touch: true }, 60, [])).sort(),
        ['age_months', 'duration_s', 'events', 'gap_max_ms', 'gap_mean_ms', 'gap_spread_ms', 'level', 'own_helped', 'success', 'touch']);
    // A child's own habit starts from a middle value. A round nobody answered for says nothing.
    assert.deepEqual([helpedBefore([]), helpedBefore([null, true, false])], [0.1, 1.5 / 7]);
    assert.equal(helpedBefore([...Array(300).fill(true), ...Array(200).fill(false)]), 0.5 / 205, 'only as far back as the app knows');
});

test('the level model proposes a level next to the last one, and the rule wins a tie', () => {
    const model = parseModel(ownLevel());
    assert.deepEqual(['hard', 'hard', 'right', 'right', 'easy', 'easy'], [0, 0.49, 0.5, 0.84, 0.85, 1].map(band));
    // This made-up model likes the same level best whatever happened
    assert.equal(proposeLevel(model, 4, { level: 3, success: 0.9 }, 5, 60), 3);
    // A model that cannot tell the levels apart leaves the choice to the rule
    const flat = parseModel(ownLevel('memory', 0));
    assert.equal(proposeLevel(flat, 4, { level: 3, success: 0.9 }, 5, 60), 4);
    assert.equal(proposeLevel(flat, 2, { level: 3, success: 0.2 }, 5, 60), 2);
    assert.equal(proposeLevel(flat, 1, { level: 1, success: 0.2 }, 5, 60), 1);
    assert.equal(chooserInputs(4, { level: 3, success: 0.9 }, 50, 60).rounds_before, 20);
});

test('a level from the model is saved with the rule’s level and with how likely it was', () => {
    const rule = { level: 4, levelReason: 'easy' };
    assert.deepEqual(withModel('abc', rule, 3, () => 0.5), { level: 3, levelReason: 'model', ruleLevel: 4, levelByChance: false, levelModel: 'abc', levelProbability: 0.1 / 3 + 0.9 });
    const numbers = [0.05, 0.99];
    assert.deepEqual(withModel('abc', rule, 5, () => numbers.shift()!), { level: 5, levelReason: 'model', ruleLevel: 4, levelByChance: true, levelModel: 'abc', levelProbability: 0.1 / 2 + 0.9 });
    const other = [0.05, 0];
    assert.deepEqual(withModel('abc', rule, 5, () => other.shift()!), { level: 4, levelReason: 'model', ruleLevel: 4, levelByChance: true, levelModel: 'abc', levelProbability: 0.05 });
    // Without a model nothing changes
    assert.deepEqual(withChance(rule, () => 0.5), { level: 4, levelReason: 'easy', ruleLevel: 4, levelByChance: false, levelProbability: 0.1 / 3 + 0.9 });
});

test('real change is more than a good or bad day, and only for numbers that are steady', () => {
    const { progress } = parseTables(ownTables());
    const [pairs, tries] = progress;
    // One round differs from another by 1 * sqrt(2) on a usual day, and the second round is 0.5 higher by practice alone
    assert.equal(realChange(pairs, 10, 13, 60), 'same');
    assert.equal(realChange(pairs, 10, 13.5, 60), 'more');
    assert.equal(realChange(pairs, 10, 7.5, 60), 'less');
    assert.equal(realChange(tries, 10, 30, 60), null, 'a number with a low ICC does not follow one child');
});

test('with enough pairs, the later round is held against what the first one and the age lead to expect', () => {
    // A lopsided number: 1, 2, 4 and 8 are equally far apart on the bell scale. Usually the later value is the first one plus 0.01 for each month of age.
    const row = { ...parseTables(ownTables()).progress[0], icc: 0.1, regression: { scale: { at: [1, 2, 4, 8], to: [-1.5, -0.5, 0.5, 1.5] }, line: [-0.6, 1, 0.01] as [number, number, number], miss: 0.5, icc: 0.9 } };
    assert.deepEqual([8, 4, 2, 1].map(later => realChange(row, 2, later, 60)), ['more', 'more', 'same', 'less'].map((x, i) => i === 3 ? 'less' : x));
    assert.equal(realChange(row, 2, 1, 160), 'less');
    assert.equal(realChange(row, 2, 4, 90), 'same', 'more was expected of an older child');
    assert.equal(realChange({ ...row, regression: { ...row.regression, icc: 0.7 } }, 1, 8, 60), null);
});

test('an additive model reads each input off its own curve', () => {
    const curve = { at: [-1, 0, 2], to: [3, 0, 4] };
    assert.deepEqual([-5, -1, -0.5, 0, 1, 2, 9].map(v => readOff(curve, v)), [3, 3, 1.5, 0, 2, 4, 4]);
    const model = parseModel(ownAdditive());
    // Very short and very long rounds both count: no straight line could say that
    const chance = (s: number | null) => chances(model, { duration_s: s })[1];
    assert.ok(chance(10) > 0.7 && chance(60) < 0.3 && chance(200) > 0.7);
    assert.equal(chance(null), chance(60), 'an unknown value is filled in first');
    const file = JSON.parse(ownAdditive());
    assert.throws(() => parseModel(JSON.stringify({ ...file, curves: undefined })), /curve for each input/);
    assert.throws(() => parseModel(JSON.stringify({ ...file, curves: [{ at: [0, 0], to: [1, 2] }] })), /must rise/);
    assert.throws(() => parseModel(JSON.stringify({ ...file, kind: 'logistic' })), /curve for each input/);
});

test('the ability model weighs all of a child’s newest rounds, and the rule wins a tie', () => {
    const model = parseAbility(ownAbility());
    const at = (level: number, success: number) => ({ level, success });
    // Nothing known: a usual child of 60 months has ability 0, so level 2 (difficulty -1) comes out near 73% right
    assert.ok(rightChance(model, 2, [], 60) > rightChance(model, 4, [], 60));
    // One bad round after many good ones is a bad day for this model, and a reason to go down for the hand-written rule
    const good = Array(8).fill(at(3, 0.9));
    assert.equal(proposeByAbility(model, 2, [...good, at(3, 0.4)], 60), 4);
    assert.equal(proposeByAbility(model, 2, [at(3, 0.4)], 60), 2);
    assert.equal(proposeByAbility(model, 1, [at(1, 0)], 60), 1);
    const flat: Ability = { ...model, difficulty: [0, 0, 0, 0, 0] };
    assert.deepEqual([1, 2, 3].map(rule => proposeByAbility(flat, rule, [at(2, 0.7)], 60)), [1, 2, 3]);
    assert.equal(rightChance(model, 3, [...Array(5).fill(at(1, 0)), ...Array(10).fill(at(3, 0.7))], 60), rightChance(model, 3, Array(10).fill(at(3, 0.7)), 60), 'ten rounds are enough');
    assert.throws(() => parseAbility(ownAbility().replace(/"chance":0\.\d/, '"chance":0.0')), /comes out differently/);
});

test('a child is compared only with children of the ages the table learned from', () => {
    const { age, maps } = parseTables(ownTables());
    assert.equal(centile(age[0], 72, 12), 50);
    assert.equal(centile(age[0], 72, 15), 93);
    assert.equal(centile(age[0], 72, 9), 7);
    assert.equal(centile(age[0], 72, 100), 99);
    assert.equal(centile(age[0], 72, -100), 1);
    assert.equal(centile(age[0], 35, 12), null);
    assert.equal(centile(age[0], 97, 12), null);
    assert.equal(tableRow(age, { key: 'memory', version: 1 }, 'pairs'), age[0]);
    assert.equal(tableRow(age, { key: 'memory', version: 2 }, 'pairs'), undefined);
    assert.deepEqual(placeOnMap(maps[0], { pairs: 14, tries: null }), [2, 0]);
});

test('a lopsided number is bent before a child is placed among children of the same age', () => {
    const { age } = parseTables(ownTables());
    // On a log scale (power 0) the usual value is e^2 - 1, and one step up multiplies by e
    const reshaped = { ...age[0], mean: [2], spread: [0], bend: { way: 'reshaped' as const, power: 0, shift: 1 } };
    assert.ok(Math.abs(ageDistance(reshaped, 60, Math.E ** 3 - 1)! - 1) < 1e-9);
    const lms = { ...age[0], mean: [2], spread: [0], bend: { way: 'lms' as const, power: 1, shift: 1 } };
    assert.ok(Math.abs(ageDistance(lms, 60, 2 * Math.E ** 2 - 1)! - 1) < 1e-9);
    assert.ok(Number.isFinite(ageDistance(reshaped, 60, -50)!), 'a value below all that were seen');
});

test('files of these models are checked like the others, and files made from made-up children are refused', () => {
    assert.throws(() => parseTables(ownTables().replace('"distance":1.5', '"distance":1.4')), /comes out differently/);
    assert.throws(() => parseTables(ownTables().replace('"kept":[0.6,0.4]', '"kept":[1]')), /map/);
    const folder = mkdtempSync(join(tmpdir(), 'own-'));
    ownFiles().forEach((text, i) => writeFileSync(join(folder, `${i}.json`), text));
    writeFileSync(join(folder, 'simulated.json'), JSON.stringify({ ...JSON.parse(ownLevel('stars')), simulated: true }));
    writeFileSync(join(folder, 'tables-again.json'), ownTables());
    const shelf = readModels(folder);
    assert.deepEqual(shelf.refused.map(r => [r.file, r.why]),
        [['simulated.json', 'made from made-up data, to test the training code only'], ['tables-again.json', 'there is a file with tables already']]);
    const own = ownModels(shelf);
    assert.deepEqual([own.level.map(m => m.variant), own.pause?.inputs, own.checker?.inputs, own.tables?.age.length], [['trace', 'memory'], ['sitting_rounds'], ['success'], 1]);
    assert.deepEqual(own.level[0], parseAbility(ownAbility()), 'the numbers and the name of the file');
    assert.ok(!('examples' in own.level[0]) && !('trained_on' in own.level[0]), 'only the numbers go to the app');
    assert.equal(readModels(folder, true).models.length, 4);
    // After three rounds in one sitting this made-up model suggests a break
    assert.equal(suggestsBreak(own.pause!, pauseInputs([past('a', 0), past('a', 5)], 10, { game: 'a', mode: 'play', level: 1 }, 60)), false);
    assert.equal(suggestsBreak(own.pause!, pauseInputs([past('a', 0), past('a', 5), past('a', 9)], 10, { game: 'a', mode: 'play', level: 1 }, 60)), true);
    assert.deepEqual(ownModels(shelfOf([])), { level: [], pause: null, checker: null, tables: null });
});

test('an export becomes one row of numbers for each round, as the app would have seen it then', () => {
    // A made-up game: every event is an answer, right when its data says so
    const game = {
        key: 'memory', version: 2, measureLevel: 3, moving: false, start: () => [] as boolean[], apply: (s: boolean[], e: GameEvent) => [...s, e.data.ok === true], next: () => null,
        done: (s: boolean[]) => s.length >= 4, measures: (s: boolean[]) => ({ answers: s.length }), success: (s: boolean[]) => s.filter(Boolean).length / (s.length || 1)
    } as unknown as Logic<unknown>;
    const round = (child: string, gapMinutes: number | null, ok: boolean[], more: Partial<ExportRound> = {}): ExportRound => ({
        child, ageMonths: 60, day: 0, gapMinutes, round: 'r', game: 'memory', gameVersion: 2, mode: 'play', level: 2, levelReason: 'right', ruleLevel: 2, levelByChance: false,
        levelProbability: 0.9, seed: 1, endReason: 'finished', helped: null, device: { touch: true }, events: ok.map((v, i) => ({ t: i * 500, type: 'answer', data: { ok: v } })), ...more
    });
    const rows = featureRows([
        round('a', null, [true, true, true, false]), round('b', null, [true]), round('a', 3, [true, false], { endReason: 'stopped', level: 3 }),
        round('a', 2, [true, true], { mode: 'measure', level: 3 }), round('a', 4, [true, true], { gameVersion: 1 }), round('a', 1, [false, false]),
        round('a', 45, [true], { game: 'gone' }), round('a', 1, [true, true])
    ], new Map([['a', 'test']]), { memory: game }, stateAt);
    assert.equal(rows.length, 6, 'rounds of an older version or of a game that is gone give no row');
    assert.deepEqual(rows.map(r => r.set), ['test', 'train', 'test', 'test', 'test', 'test']);
    assert.deepEqual([rows[0].success, rows[0].measures, rows[0].chooser, rows[0].pause.sitting_rounds], [0.75, { answers: 4 }, null, 0]);
    // The second Play round of child a follows a finished one, so the app would have asked the level model
    assert.deepEqual(rows[2].chooser, { level: 3, last_level: 2, last_success: 0.75, step: 1, rounds_before: 1, age_months: 60 });
    assert.deepEqual([rows[2].history, rows[0].history, rows[3].history, rows[5].history], [[[2, 0.75]], null, null, [[2, 0.75], [2, 0]]]);
    assert.deepEqual([rows[2].pause.sitting_rounds, rows[2].pause.sitting_minutes], [1, 3]);
    assert.equal(rows[3].chooser, null, 'a Measure round has the same level for every child');
    // The round before was given up, so the rule and not the model chose. The round of the older version still belongs to the sitting.
    assert.equal(rows[4].chooser, null);
    assert.deepEqual([rows[4].pause.sitting_rounds, rows[4].pause.sitting_unfinished, rows[4].pause.same_game_run], [4, 1, 4]);
    // Forty-five minutes later a new sitting has begun
    assert.deepEqual([rows[5].pause.sitting_rounds, rows[5].chooser?.rounds_before, rows[5].chooser?.last_success], [1, 3, 0]);
    assert.equal(rows[5].checker.events, 2);
});
