/** Plays each game with made-up touches and checks what it reports. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextLevel, randomFrom, stateAt, type Game, type GameEvent } from '../../src/portal/games/engine.ts';
import { all } from '../support/games.ts';

const { memory, day, bubbles, stars, listen } = all;
const at = (t: number, type: string, data: GameEvent['data'] = {}): GameEvent => ({ t, type, data });
const measure = <S>(game: Game<S>, level: number, events: GameEvent[], seed = 5) => game.measures(stateAt(game, seed, level, events));

test('the same seed gives the same round, and another seed a different one', () => {
    for (const game of Object.values(all) as Game<unknown>[]) {
        for (let level = 1; level <= 5; level++) {
            assert.deepEqual(game.start(5, level), game.start(5, level));
            assert.equal(game.done(game.start(5, level)), false);
        }
        assert.notDeepEqual(game.start(5, 3), game.start(6, 3), game.key);
    }
});

test('all five levels differ', () => {
    for (const game of Object.values(all) as Game<unknown>[]) {
        assert.equal(new Set([1, 2, 3, 4, 5].map(l => JSON.stringify(game.start(5, l)))).size, 5, game.key);
    }
});

test('memory: a perfect round has no avoidable mistakes, and time starts after the preview', () => {
    const { cards } = memory.start(5, 2);
    let t = 3000;
    const events = [at(500, 'tap', { card: 0 }), at(3000, 'hide')];
    for (const c of new Set(cards)) cards.forEach((x, i) => { if (x === c) events.push(at(t += 700, 'tap', { card: i })); });
    const state = stateAt(memory, 5, 2, events);
    assert.ok(memory.done(state));
    assert.deepEqual(memory.measures(state), { pairsFound: 3, pairs: 3, turns: 3, avoidableMistakes: 0, firstTapMs: 700 });
});

test('memory: missing a pair already seen counts as avoidable', () => {
    const { cards } = memory.start(5, 2);
    const partner = cards.indexOf(cards[0], 1);
    const others = cards.map((_, i) => i).filter(i => i !== 0 && i !== partner);
    const other = others[0], third = others.find(i => cards[i] !== cards[other])!;
    const events = [at(3000, 'hide'), at(4000, 'tap', { card: 0 }), at(4500, 'tap', { card: other }), at(5500, 'hide'),
        at(6000, 'tap', { card: partner }), at(6500, 'tap', { card: third }), at(7500, 'hide')];
    assert.equal(measure(memory, 2, events).avoidableMistakes, 1);
    assert.equal(measure(memory, 2, events.slice(0, 4)).avoidableMistakes, 0);
});

test('day: a wrong first try is remembered, and a hint comes after two', () => {
    const order = day.start(5, 1).order;
    const events = [at(1000, 'tap', { step: order[1] }), at(2000, 'tap', { step: order[2] }), ...order.map((step, i) => at(3000 + i * 1000, 'tap', { step }))];
    const state = stateAt(day, 5, 1, events);
    assert.ok(day.done(state));
    assert.deepEqual(day.measures(state), { steps: 3, rightFirstTry: 2, wrongTaps: 2, hints: 1, longestStepMs: 3000 });
});

test('bubbles: a touch on a bubble pops it, and a touch elsewhere is a miss', () => {
    const [first] = bubbles.start(5, 1).bubbles;
    // Half way through its nine seconds the bubble is at half height
    const hit = at(first.at + 4500, 'tap', { x: first.x, y: 0.55 });
    const state = stateAt(bubbles, 5, 1, [at(100, 'tap', { x: 0.5, y: 0.1 }), hit]);
    assert.deepEqual(state.popped, { 0: 4500 });
    assert.equal(bubbles.measures(state).missedTaps, 1);
    assert.ok(bubbles.measures(state).offCenterPercent! < 1);
    assert.equal(bubbles.done(stateAt(bubbles, 5, 1, [at(30_000, 'end')])), true);
});

test('stars: misses, wrong taps and reaction times are kept apart', () => {
    const { trials } = stars.start(5, 2);
    assert.equal(trials.filter(x => !x.star).length, 8);
    const all = trials.filter(x => x.star);
    const events = [...all.slice(1).map((x, i) => at(x.at + (i % 2 ? 500 : 400), 'tap')), at(trials.find(x => !x.star)!.at + 300, 'tap')].sort((a, b) => a.t - b.t);
    const m = measure(stars, 2, [...events, at(999_999, 'end')]);
    assert.deepEqual([m.stars, m.starsMissed, m.clouds, m.cloudsTapped, m.tooFast, m.extraTaps], [24, 1, 8, 1, 0, 0]);
    assert.ok(m.meanReactionMs! > 440 && m.meanReactionMs! < 460);
    assert.ok(m.reactionSpreadMs! > 45 && m.reactionSpreadMs! < 55);
});

test('stars: tapping everything is not success', () => {
    const { trials } = stars.start(5, 2);
    assert.equal(stars.success(stateAt(stars, 5, 2, trials.map(x => at(x.at + 300, 'tap')))), 0.75);
});

test('listen: order matters, and time runs from the end of the instruction', () => {
    const { rounds } = listen.start(5, 4);
    const events = rounds.flatMap((r, i) => {
        const taps = i === 0 ? [...r.targets].reverse() : r.targets;
        return [at(i * 10_000 + 2000, 'heard', { by: 'device' }), ...taps.map((item, k) => at(i * 10_000 + 3000 + k * 500, 'tap', { item }))];
    });
    const state = stateAt(listen, 5, 4, events);
    assert.ok(listen.done(state));
    assert.deepEqual(listen.measures(state), { instructions: 8, right: 7, thingsPerInstruction: 2, repeats: 0, meanAnswerMs: 1500, readByAdult: 0 });
});

test('levels move one step at a time and say why', () => {
    assert.deepEqual(nextLevel(), { level: 1, levelReason: 'first' });
    assert.deepEqual(nextLevel({ level: 2, success: 0.9, finished: true }), { level: 3, levelReason: 'easy' });
    assert.deepEqual(nextLevel({ level: 5, success: 1, finished: true }), { level: 5, levelReason: 'top' });
    assert.deepEqual(nextLevel({ level: 3, success: 0.2, finished: true }), { level: 2, levelReason: 'hard' });
    assert.deepEqual(nextLevel({ level: 3, success: 1, finished: false }), { level: 3, levelReason: 'not-finished' });
});

test('random numbers are spread evenly', () => {
    const random = randomFrom(1);
    const list = Array.from({ length: 10_000 }, random);
    assert.ok(Math.abs(list.reduce((a, b) => a + b) / list.length - 0.5) < 0.02);
});
