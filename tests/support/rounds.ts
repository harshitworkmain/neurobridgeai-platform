/** Rounds played by a script, for tests of what the models read. */
import { bubblesLogic, heightAt } from '../../src/portal/games/bubbles.logic.ts';
import { stateAt, type GameEvent } from '../../src/portal/games/engine.ts';
import { lettersLogic, PLAN, QUESTIONS } from '../../src/portal/games/letters.logic.ts';
import { CLIP, movesLogic, poseData, type Move } from '../../src/portal/games/moves.logic.ts';
import { starsLogic } from '../../src/portal/games/stars.logic.ts';
import { traceLogic } from '../../src/portal/games/trace.logic.ts';

const at = (t: number, type: string, data: GameEvent['data'] = {}): GameEvent => ({ t: Math.round(t), type, data });
/** The board fills this share of the screen's width, starting at its left edge */
const BOARD = 0.8;
const place = (x: number, y: number) => ({ x, y, px: x * BOARD, py: y / 2 });

/** Star Catcher: `answer` gives the reaction time to each picture in milliseconds, or null for no touch. */
export function starRound(seed: number, level: number, answer: (trial: { star: boolean; i: number }) => number | null): GameEvent[] {
    const s = starsLogic.start(seed, level);
    const taps = s.trials.flatMap((trial, i) => { const rt = answer({ star: trial.star, i }); return rt === null ? [] : [at(trial.at + rt, 'tap')]; });
    return [...taps, at(starsLogic.next(s)!.at, 'end')];
}
/** A steady child: every star caught after about `ms`, no cloud touched. */
export const steadyStars = (seed: number, level: number, ms = 450, wobble = 30) => starRound(seed, level, ({ star, i }) => star ? ms + wobble * Math.sin(i * 1.7) : null);

/** Bubble Pop: every bubble touched `off` of its radius away from its middle, half way up the board. */
export function bubbleRound(seed: number, level: number, off: number, count = 12): GameEvent[] {
    const s = bubblesLogic.start(seed, level);
    return [...s.bubbles.slice(0, count).map(b => {
        const t = b.at + s.cross * 500;
        return at(t, 'tap', place(b.x + off * s.size / 2, heightAt(s, b, t)));
    }), at(bubblesLogic.next(s)!.at, 'end')];
}

/** Trace Trail: every shape followed in one stroke, `wobble` away from the path. */
export function traceRound(seed: number, wobble = 0, level = 1): GameEvent[] {
    let s = traceLogic.start(seed, level), t = 1000;
    const events: GameEvent[] = [];
    while (!traceLogic.done(s)) {
        const path = s.paths[s.at], shape = s.at;
        for (let i = 0; i < path.length && s.at === shape; i++) {
            const event = at(t += 40, i ? 'move' : 'down', place(path[i][0], path[i][1] + wobble * (i % 2 ? 1 : -1)));
            events.push(event);
            s = traceLogic.apply(s, event);
        }
        events.push(at(t += 300, 'up'));
        s = traceLogic.apply(s, events.at(-1)!);
    }
    return events;
}

/** Letter Detective: all 32 questions, each touched until its time is up. `wrongEvery` makes every n-th touch a wrong one. */
export function lettersRound(seed: number, level: number, wrongEvery = 0, questions = QUESTIONS): GameEvent[] {
    let s = lettersLogic.start(seed, level), t = 0, touches = 0;
    const events: GameEvent[] = [];
    const add = (event: GameEvent) => { events.push(event); s = lettersLogic.apply(s, event); };
    while (s.at < questions) {
        add(at(t += 500, 'go'));
        const question = s.at;
        for (let n = 0; n < 6 && s.at === question; n++) {
            const auto = lettersLogic.next(s)!;
            if (auto.type === 'hide') { add(at(t = auto.at, 'hide')); continue; }
            const item = s.item!, free = item.tiles.map((_, i) => i).filter(i => !s.used.includes(i));
            const right = (i: number) => item.target !== null ? item.tiles[i] === item.target : item.wrong !== null ? i === item.wrong : item.tiles[i] === item.need![s.progress];
            const wrong = wrongEvery > 0 && ++touches % wrongEvery === 0;
            const tile = free.find(i => right(i) !== wrong) ?? free[0];
            add(at(t += 400, 'tap', { tile }));
        }
        if (s.at === question) add(at(t = lettersLogic.next(s)!.at, 'time'));
    }
    return events;
}
export const lettersPlan = PLAN;

/** 13 body points in metres around the hips, with the hands moving as `swing` says. */
export const body = (swing: number) => [
    [0, -0.62, 0], [0.18, -0.45, 0], [-0.18, -0.45, 0], [0.26, -0.22 - swing / 3, 0], [-0.26, -0.22 - swing / 3, 0], [0.3, -swing, 0], [-0.3, -swing, 0],
    [0.1, 0, 0], [-0.1, 0, 0], [0.1, 0.42, 0], [-0.1, 0.42, 0], [0.1, 0.84, 0], [-0.1, 0.84, 0]
];
/** Move Along: every turn marked, and the camera following the turns named in `followed` ten times a second. */
export function movesRound(seed: number, level: number, marks: string[], followed: number[] = []): { events: GameEvent[]; turns: Move[] } {
    let s = movesLogic.start(seed, level);
    const events: GameEvent[] = [];
    const add = (event: GameEvent) => { events.push(event); s = movesLogic.apply(s, event); };
    if (followed.length) add(at(0, 'camera'));
    marks.forEach((result, turn) => {
        const shown = movesLogic.next(s)!.at;
        add(at(shown, 'shown'));
        if (followed.includes(turn)) for (let t = 100; t < CLIP; t += 100) add(at(shown + t, 'pose', poseData(body(0.3 * Math.sin(t / 300)), 0.5, 0.4, 0.2)));
        add(at(shown + CLIP + 500, 'mark', { result }));
    });
    return { events, turns: stateAt(movesLogic, seed, level, []).turns };
}
