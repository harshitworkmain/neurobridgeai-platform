/** Plays each game with made-up touches and checks what it reports. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitting, LONGEST, MOST_EVENTS, nextLevel, randomFrom, stateAt, withChance, type Game, type GameEvent } from '../../src/portal/games/engine.ts';
import { all, COLORS, STORIES, telling, WORDS } from '../support/games.ts';
import { voiceFor } from '../../src/portal/games/speak.ts';
import { poseData } from '../../src/portal/games/moves.logic.ts';
import { MOVES_ADVISED } from '../../server/models/accuracy.ts';
import { body, lettersPlan, lettersRound } from '../support/rounds.ts';

const { memory, day, bubbles, stars, listen, look, copy, switch: switchIt, rhyme, names, trace, story, garden, mirror } = all;
const at = (t: number, type: string, data: GameEvent['data'] = {}): GameEvent => ({ t, type, data });
const measure = <S>(game: Game<S>, level: number, events: GameEvent[], seed = 5) => game.measures(stateAt(game, seed, level, events));

test('the same seed gives the same round, and another seed a different one', () => {
    for (const game of Object.values(all) as Game<unknown>[]) {
        for (let level = 1; level <= 5; level++) {
            assert.deepEqual(game.start(5, level), game.start(5, level));
            assert.equal(game.done(game.start(5, level)), false);
        }
        assert.ok(new Set([5, 6, 7, 8, 9, 10].map(seed => JSON.stringify(game.start(seed, 3)))).size > 1, game.key);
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

test('look: only the picture the eyes point at is right', () => {
    const { rounds } = look.start(5, 3);
    const events = rounds.map((r, i) => at((i + 1) * 1000, 'tap', { item: i === 0 ? (r.target + 1) % 4 : r.target }));
    assert.deepEqual(measure(look, 3, events), { faces: 8, right: 7, choices: 4, meanAnswerMs: 1000 });
});

test('switch: a child who keeps the old rule is wrong just after a change, and slowing is measured', () => {
    for (let level = 1; level <= 5; level++) {
        for (const { item } of switchIt.start(5, level).cards) {
            const { bins } = switchIt.start(5, level);
            assert.notEqual(bins.findIndex(b => b.color === item.color), bins.findIndex(b => b.shape === item.shape));
        }
    }
    const { bins, cards } = switchIt.start(5, 3);
    const box = (i: number, rule = cards[i].rule) => bins.findIndex(b => b[rule] === cards[i].item[rule]);
    const events = cards.map((_, i) => at((i + 1) * 1000 + (i >= 8 ? 500 : 0), 'tap', { box: i === 8 ? box(8, 'color') : box(i) }));
    assert.deepEqual(measure(switchIt, 3, events), { cards: 16, right: 15, ruleChanges: 1, wrongAfterChange: 1, meanAnswerMs: 1000, meanAfterChangeMs: 1500, slowingMs: 500 });
});

test('trace: following the path exactly is on it, a shaky line is not, and a scribble still ends', () => {
    const { paths } = trace.start(5, 3);
    let t = 0;
    const draw = (off: number) => paths.flatMap(path => [...path.map(([x, y], i) => at(t += 50, i ? 'move' : 'down', { x, y: y + (i % 2 ? off : -off) })), at(t += 50, 'up')]);
    const good = stateAt(trace, 5, 3, draw(0));
    assert.ok(trace.done(good));
    const m = trace.measures(good);
    assert.deepEqual([m.shapesTraced, m.lifts, Math.round(m.offPathThousandths!)], [5, 0, 0]);
    assert.equal(trace.success(good), 1);
    assert.deepEqual([1, 2, 3, 4, 5].map(level => trace.start(5, level).shapes.length), [3, 3, 5, 3, 3]);
    assert.deepEqual(trace.start(8, 3).shapes.slice(0, 2), ['line', 'slope'], 'Measure mode opens with the two straight lines');
    // The lines alone do not make the level a success
    const lines = stateAt(trace, 5, 3, draw(0).slice(0, 2 * 61));
    assert.deepEqual([lines.at, trace.success(lines)], [2, 0]);
    const shaky = stateAt(trace, 5, 3, draw(0.06));
    assert.equal(trace.measures(shaky).shapesTraced, 5);
    assert.equal(trace.success(shaky), 0);
    const scribble = Array.from({ length: 2600 }, (_, i) => at(i * 40, i % 200 ? 'move' : 'down', { x: 0.01, y: 0.01 }));
    assert.ok(trace.done(stateAt(trace, 5, 3, scribble)));
    assert.equal(trace.measures(stateAt(trace, 5, 3, scribble)).shapesTraced, 0);
});

test('names: time runs from Go to the end, and a mark can be taken back', () => {
    const events = [at(5000, 'go'), at(6000, 'tap', { item: 3 }), at(7000, 'tap', { item: 4 }), at(8000, 'tap', { item: 3 }), at(25_000, 'end')];
    assert.deepEqual(measure(names, 3, events), { pictures: 20, namedWrong: 1, namingMs: 20_000, picturesAMinute: 60 });
    const { list } = names.start(5, 5);
    assert.ok(list.every((x, i) => i === 0 || x !== list[i - 1]));
});

test('copy: an answer before the move was shown does not count', () => {
    let state = copy.start(5, 2), t = 0;
    state = copy.apply(state, at(100, 'mark', { result: 'copied' }));
    assert.equal(state.at, 0);
    for (let i = 0; i < 6; i++) {
        t = copy.next(state)!.at;
        for (const e of [at(t, 'shown'), at(t + 700, 'went'), at(t + 2000, 'mark', { result: i ? 'copied' : 'partly' })]) state = copy.apply(state, e);
    }
    assert.ok(copy.done(state));
    assert.deepEqual(copy.measures(state), { movesShown: 6, copied: 5, partly: 1, movesInARow: 1, meanStartMs: 700 });
});

test('rhyme: both languages have the same number of pairs, with one right answer each', () => {
    for (const task of ['rhyme', 'first'] as const) {
        assert.equal(WORDS.hi[task].length, WORDS.en[task].length);
        for (const list of [WORDS.en[task], WORDS.hi[task]]) assert.equal(new Set(list.flat()).size, list.length * 2, 'no word twice');
    }
    const { rounds } = rhyme.start(5, 2);
    for (const r of rounds) assert.equal(r.options.filter(o => o === r.asked).length, 1);
    const events = rounds.flatMap((r, i) => [at(i * 5000 + 2000, 'heard', { by: 'adult' }), at(i * 5000 + 3000, 'tap', { word: i ? r.asked : r.options.find(o => o !== r.asked)! })]);
    assert.deepEqual(measure(rhyme, 2, events), { words: 8, right: 7, choices: 3, repeats: 0, meanAnswerMs: 1000, readByAdult: 1 });
});

test('the four colours stay apart for colour-blind children', () => {
    // How each kind of colour blindness changes light (Machado and others, 2009), then the distance between colours as people see them
    const kinds = {
        usual: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
        deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
        tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]]
    };
    const times = (m: number[][], v: number[]) => m.map(row => row.reduce((sum, x, i) => sum + x * v[i], 0));
    const light = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lab = (rgb: number[]) => {
        const [x, y, z] = times([[0.4339, 0.3762, 0.1899], [0.2126, 0.7152, 0.0722], [0.0177, 0.1095, 0.8729]], rgb).map(v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
        return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const colors = Object.entries(COLORS);
    for (const [kind, matrix] of Object.entries(kinds)) {
        const seen = colors.map(([, hex]) => lab(times(matrix, light(hex)).map(v => Math.min(1, Math.max(0, v)))));
        for (let i = 0; i < seen.length; i++) for (let j = 0; j < i; j++) {
            assert.ok(Math.hypot(...seen[i].map((v, k) => v - seen[j][k])) > 40, `${kind}: ${colors[i][0]} and ${colors[j][0]}`);
        }
    }
});

test('story: every length is told in order, and a longer one never loses the shorter story', () => {
    for (const tale of STORIES) {
        for (const count of [3, 4, 5, 6]) {
            const places = telling(tale, count).map(p => tale.parts.indexOf(p));
            assert.equal(places.length, count);
            assert.deepEqual(places, [...places].sort((a, b) => a - b));
            if (count > 3) for (const p of telling(tale, count - 1)) assert.ok(telling(tale, count).includes(p));
        }
    }
});

test('rhyme: no wrong Hindi answer ends almost like the right one', () => {
    const vowels = (word: string) => word.normalize('NFD').replace(/[^\u0905-\u0914\u093e-\u094c]/g, '');
    const ends = WORDS.hi.rhyme.map(([, answer]) => vowels(answer));
    assert.equal(new Set(ends).size, ends.length, ends.join(' '));
});

test('story: parts told out of order are noticed', () => {
    const next = Array.from({ length: 5 }, (_, i) => at((i + 1) * 1000, 'next'));
    const events = [at(100, 'told', { part: 0 }), ...next, ...[0, 2, 1, 4].map((part, i) => at(6000 + i * 100, 'told', { part })), at(15_000, 'end')];
    assert.deepEqual(measure(story, 3, events), { storyParts: 5, partsTold: 4, partsInOrder: 3, tellingMs: 10_000 });
});

test('garden: a full hold grows a flower, and letting go early is counted', () => {
    let state = garden.start(5, 2), t = 0;
    const { spots, hold } = state;
    const does = (e: GameEvent) => { state = garden.apply(state, e); };
    does(at(300, 'miss'));
    does(at(500, 'down'));
    does(at(900, 'up'));
    t = 1000;
    for (let i = 0; i < spots.length; i++) {
        does(at(t += 400, 'down'));
        const due = garden.next(state)!;
        assert.equal(due.at, t + hold);
        does(at(t = due.at, 'bloom'));
        does(at(t += 100, 'up')); // a finger that stays down a little longer changes nothing
    }
    assert.ok(garden.done(state));
    assert.deepEqual(garden.measures(state), { flowersGrown: 5, flowers: 5, holdMs: 1200, letGoEarly: 1, missedTaps: 1, meanStartMs: 500 });
    assert.equal(garden.success(state), 0.8);
});

test('garden: every seed fits, and never sits where the last one was', () => {
    for (let seed = 0; seed < 200; seed++) for (let level = 1; level <= 5; level++) {
        const { spots, size } = garden.start(seed, level);
        spots.forEach((p, i) => {
            assert.ok([p.x, p.y].every(v => v >= size / 2 && v <= 1 - size / 2));
            if (i) assert.ok(Math.hypot(p.x - spots[i - 1].x, p.y - spots[i - 1].y) > size);
        });
    }
});

test('mirror: it only counts faces tried, and moves on without judging', () => {
    assert.deepEqual(measure(mirror, 2, [at(100, 'camera'), ...[1, 2, 3, 4].map(n => at(n * 1000, 'next'))]), { facesTried: 4, sawThemselves: 1 });
    assert.deepEqual(nextLevel({ level: 2, success: 1, finished: true, unscored: true }), { level: 3, levelReason: 'more' });
});

test('a round longer than the server takes is cut and counts as stopped', () => {
    const round = (n: number, step = 1) => ({ endReason: 'finished' as const, events: Array.from({ length: n }, (_, i) => ({ t: i * step, type: 'tap', data: {} })) });
    const full = round(MOST_EVENTS);
    assert.equal(fitting(full), full);
    const cut = fitting(round(MOST_EVENTS + 5));
    assert.deepEqual([cut.events.length, cut.endReason], [MOST_EVENTS, 'stopped']);
    const late = fitting(round(3, LONGEST * 0.6));
    assert.deepEqual([late.events.length, late.endReason], [2, 'stopped']);
});

test('words typed for a child are only read by a voice on the device itself', () => {
    const voices = [{ lang: 'en-US', localService: false }, { lang: 'hi-IN', localService: false }, { lang: 'en-IN', localService: true }];
    Object.assign(globalThis, { window: { speechSynthesis: { getVoices: () => voices } } });
    assert.deepEqual([voiceFor('en', true), voiceFor('en', false)], [voices[2], voices[2]]);
    assert.deepEqual([voiceFor('hi', true), voiceFor('hi', false)], [undefined, voices[1]]);
    delete (globalThis as { window?: unknown }).window;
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

test('chance: a tenth of the rounds tries a nearby level, and the saved likelihood is true', () => {
    const rounds = 60_000;
    for (const rule of [1, 3, 5]) {
        const random = randomFrom(rule);
        const seen = new Map<number, { n: number; p: number }>();
        let byChance = 0;
        for (let i = 0; i < rounds; i++) {
            const c = withChance({ level: rule, levelReason: 'right' }, random);
            assert.equal(c.ruleLevel, rule);
            assert.ok(c.level >= 1 && c.level <= 5 && Math.abs(c.level - rule) <= 1);
            assert.ok(c.levelByChance || c.level === rule);
            byChance += Number(c.levelByChance);
            seen.set(c.level, { n: (seen.get(c.level)?.n ?? 0) + 1, p: c.levelProbability });
        }
        assert.ok(Math.abs(byChance / rounds - 0.1) < 0.01);
        assert.equal(seen.size, rule === 3 ? 3 : 2);
        for (const { n, p } of seen.values()) assert.ok(Math.abs(n / rounds - p) < 0.01);
        assert.ok(Math.abs([...seen.values()].reduce((sum, x) => sum + x.p, 0) - 1) < 1e-9);
    }
});

test('chance never touches a first round, a round after an unfinished one, or a round without its history', () => {
    for (const levelReason of ['first', 'not-finished', 'offline']) {
        assert.deepEqual(withChance({ level: 2, levelReason }, () => 0), { level: 2, levelReason, ruleLevel: 2, levelByChance: false, levelProbability: 1 });
    }
});

test('letters: 32 questions, each with its own time, and a touch counts as right or wrong', () => {
    const { letters } = all;
    assert.equal(lettersPlan.length, 32);
    assert.deepEqual(lettersPlan.reduce<Record<string, number>>((n, p) => ({ ...n, [p.group]: (n[p.group] ?? 0) + 1 }), {}),
        { letterNames: 4, syllables: 5, words: 4, visual: 4, madeUp: 4, fixLetter: 2, findError: 3, rearrange: 3, memory: 1, dictation: 2 });
    assert.equal(letters.measureOnly, true);
    let s = letters.start(5, 3);
    // Nothing counts before the child says go
    assert.deepEqual(letters.apply(s, at(100, 'tap', { tile: 0 })), s);
    s = letters.apply(s, at(1000, 'go'));
    const item = s.item!, right = item.tiles.indexOf(item.target!), wrong = item.tiles.findIndex(x => x !== item.target);
    s = letters.apply(s, at(1500, 'tap', { tile: right }));
    s = letters.apply(s, at(1600, 'tap', { tile: right }));
    s = letters.apply(s, at(2000, 'tap', { tile: wrong }));
    s = letters.apply(s, at(2100, 'tap', { tile: 99 }));
    assert.deepEqual(s.counts, [{ clicks: 2, hits: 1, misses: 1 }], 'a tile already found and a tile that is not there count for nothing');
    assert.deepEqual(letters.next!(s), { at: 1000 + 25_000, type: 'time' });
    s = letters.apply(s, at(26_000, 'time'));
    assert.deepEqual([s.at, s.started, s.item], [1, null, null]);
    assert.equal(letters.next!(s), null, 'the clock waits for the next go');
});

test('letters: every question can be finished, a finished item is followed by a new one, and the same seed gives the same items', () => {
    const { letters } = all;
    const events = lettersRound(5, 3);
    const s = stateAt(letters, 5, 3, events);
    assert.ok(letters.done(s));
    assert.equal(s.counts.length, 32);
    assert.ok(s.counts.every(c => c.hits >= 2 && c.misses === 0), 'a script that knows the answers gets every question right');
    assert.equal(letters.success(s), 1);
    assert.deepEqual(letters.measures(s), { questionsDone: 32, touches: s.counts.reduce((n, c) => n + c.clicks, 0), right: s.counts.reduce((n, c) => n + c.hits, 0), wrong: 0, secondsEach: 25 });
    assert.deepEqual(stateAt(letters, 5, 3, lettersRound(5, 3)), s);
    const half = stateAt(letters, 5, 3, lettersRound(5, 3, 2));
    assert.ok(Math.abs(letters.success(half) - 0.5) < 0.1);
    assert.equal(letters.done(stateAt(letters, 5, 3, lettersRound(5, 3, 0, 10))), false);
});

test('letters: the letters to remember can only be touched once they are hidden', () => {
    const { letters } = all;
    const memory = lettersPlan.findIndex(p => p.group === 'memory');
    const events = lettersRound(5, 3, 0, memory);
    let s = stateAt(letters, 5, 3, events);
    const t = events.at(-1)!.t + 500;
    s = letters.apply(s, at(t, 'go'));
    const first = s.item!.tiles.indexOf(s.item!.need![0]);
    assert.equal(letters.apply(s, at(t + 100, 'tap', { tile: first })).counts.at(-1)!.clicks, 0);
    const hide = letters.next!(s)!;
    assert.equal(hide.type, 'hide');
    s = letters.apply(s, at(hide.at, 'hide'));
    assert.deepEqual(letters.apply(s, at(hide.at + 100, 'tap', { tile: first })).counts.at(-1), { clicks: 1, hits: 1, misses: 0 });
});

test('moves: the move is shown first, the camera only counts while the child copies, and "again" starts the turn afresh', () => {
    const { moves } = all;
    let s = moves.start(5, 3);
    const claps = new Set<number>();
    for (let level = 1; level <= 5; level++) for (let seed = 0; seed < 400; seed++) {
        const { turns } = moves.start(seed, level), counted = turns.filter(m => !MOVES_ADVISED.includes(m));
        assert.equal(counted.length, 4, 'every round has four moves the model can read');
        assert.ok(counted.every((m, i) => i === 0 || m !== counted[i - 1]), 'never the same move twice in a row');
        assert.ok(turns.length <= 5, 'one clap at most');
        claps.add(turns.length - 4);
    }
    assert.deepEqual([...claps].sort(), [0, 1]);
    const pose = (t: number) => at(t, 'pose', poseData(body(0.1), 0.5, 0.4, 0.2));
    // Before the move was shown nothing counts
    assert.deepEqual(moves.apply(s, pose(100)), s);
    assert.deepEqual(moves.apply(s, at(100, 'mark', { result: 'copied' })), s);
    const shown = moves.next!(s)!;
    assert.deepEqual(shown, { at: 4800, type: 'shown' });
    s = moves.apply(s, at(shown.at, 'shown'));
    s = moves.apply(s, pose(5000));
    s = moves.apply(s, at(5100, 'pose', { hx: 1, hy: 1, hs: 1 }));
    s = moves.apply(s, pose(shown.at + 8001));
    assert.equal(s.poses[0].length, 1, 'a pose without its points, or after the eight seconds, is left out');
    assert.deepEqual(s.poses[0][0].points[5], [0.3, -0.1, 0]);
    s = moves.apply(s, at(9000, 'again'));
    assert.deepEqual([s.poses[0].length, s.shown, moves.next!(s)], [0, null, { at: 9000 + 4800, type: 'shown' }]);
    assert.deepEqual(moves.apply(moves.apply(s, at(13_800, 'shown')), at(14_000, 'mark', { result: 'perfect' })).at, 0, 'only the three marks count');
});
