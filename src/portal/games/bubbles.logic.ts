/** The rules of this game without its picture, so the server can read a round too. */
import { mean, randomFrom, type Logic } from './engine.ts';

export const LENGTH = 30_000;
/** Seconds to cross the screen, gap between bubbles, and size as a share of the board's width */
const LEVELS = [[9, 1500, 0.2], [7.5, 1300, 0.18], [6, 1100, 0.16], [5, 950, 0.14], [4, 800, 0.12]];
/** Board height as a share of its width, the same on every device so rounds can be compared */
export const RATIO = 1.1;

export type Bubble = { x: number; at: number; hue: number };
export type State = { bubbles: Bubble[]; cross: number; size: number; popped: Record<number, number>; misses: number; offCenter: number[]; over: boolean; now: number };
export const heightAt = (s: State, b: Bubble, t: number) => RATIO + s.size / 2 - ((t - b.at) / (s.cross * 1000)) * (RATIO + s.size);

export const bubblesLogic: Logic<State> = {
    key: 'bubbles', version: 1, measureLevel: 2, moving: true, lively: true,
    start(seed, level) {
        const random = randomFrom(seed);
        const [cross, gap, size] = LEVELS[level - 1];
        const list: Bubble[] = [];
        for (let at = 300; at < LENGTH - 2000; at += gap) list.push({ x: size / 2 + random() * (1 - size), at, hue: Math.floor(random() * 5) });
        return { bubbles: list, cross, size, popped: {}, misses: 0, offCenter: [], over: false, now: 0 };
    },
    apply(s, { t, type, data }) {
        if (type === 'end') return { ...s, over: true, now: t };
        if (type !== 'tap' || s.over) return s;
        const x = Number(data.x), y = Number(data.y);
        // The nearest bubble under the finger, worked out here so a replay agrees with what the child saw
        let best = -1, bestDistance = s.size / 2 * 1.15; // a little forgiving at the edge
        s.bubbles.forEach((b, i) => {
            if (i in s.popped || t < b.at) return;
            const distance = Math.hypot(b.x - x, heightAt(s, b, t) - y);
            if (distance < bestDistance) [best, bestDistance] = [i, distance];
        });
        if (best < 0) return { ...s, now: t, misses: s.misses + 1 };
        return { ...s, now: t, popped: { ...s.popped, [best]: t - s.bubbles[best].at }, offCenter: [...s.offCenter, bestDistance / (s.size / 2)] };
    },
    next: s => s.over ? null : { at: LENGTH, type: 'end' },
    done: s => s.over,
    success: s => Object.keys(s.popped).length / s.bubbles.length,
    measures: s => ({
        popped: Object.keys(s.popped).length, bubbles: s.bubbles.filter(b => b.at <= s.now).length, missedTaps: s.misses,
        meanPopMs: mean(Object.values(s.popped)), offCenterPercent: s.offCenter.length ? mean(s.offCenter)! * 100 : null
    })
};
