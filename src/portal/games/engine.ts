/**
 * How every game works: the state is worked out only from the seed, the level and the list of events.
 * The recorder saves that list, so a replay runs the same code and shows the same round.
 */
import type { MouseEvent, PointerEvent, ReactNode } from 'react';

export type EventData = Record<string, number | string | boolean | null>;
export type GameEvent = { t: number; type: string; data: EventData };
export type Mode = 'play' | 'measure';
export type EndReason = 'finished' | 'stopped' | 'idle' | 'closed';

/** The server takes no longer round than this, in events and in milliseconds. The game closes the round when it gets there. */
export const MOST_EVENTS = 3000;
export const LONGEST = 3_600_000;
/** A round that still came out longer, such as one kept by an earlier version, without its tail. It then counts as stopped. */
export function fitting<R extends { events: GameEvent[]; endReason: EndReason }>(round: R): R {
    const events = round.events.filter(e => e.t <= LONGEST).slice(0, MOST_EVENTS);
    return events.length === round.events.length ? round : { ...round, events, endReason: 'stopped' };
}

type Touch = PointerEvent | MouseEvent;
export type Act = (type: string, data: EventData, event?: Touch) => void;
/** Answers at first touch, and also to keyboards and screen readers, which send only a click. */
export const press = (answer: (event: Touch) => void) => ({
    onPointerDown: answer, onClick: (event: MouseEvent) => { if (event.detail === 0) answer(event); }
});

export type ViewProps<S> = { state: S; now: number; act: Act; replay: boolean };

export type Game<S> = {
    key: 'memory' | 'day' | 'bubbles' | 'stars' | 'listen' | 'story' | 'look' | 'copy' | 'switch' | 'rhyme' | 'names' | 'trace' | 'garden' | 'mirror' | 'letters' | 'moves';
    /** Raise this whenever a change could alter a result */
    version: number;
    /** The level every child gets in Measure mode */
    measureLevel: number;
    start(seed: number, level: number): S;
    /** Must not change `state`, read the clock or use chance */
    apply(state: S, event: GameEvent): S;
    /** Something the game does by itself at a set time, such as turning cards back */
    next(state: S): { at: number; type: string } | null;
    done(state: S): boolean;
    /** Numbers for the therapist. Not a score of the child. */
    measures(state: S): Record<string, number | null>;
    /** Share of right answers, used only to choose the next level */
    success(state: S): number;
    View: (props: ViewProps<S>) => ReactNode;
    /** Whether the picture moves, so it needs drawing on every frame */
    moving: boolean;
    /** A moving game that waits for an answer, so a long pause must end it */
    waits?: boolean;
    /** Fast or flashing by nature, so Calm Mode puts it out of the way */
    lively?: boolean;
    /** Practice that the app cannot judge, so it has no Measure mode and no right or wrong */
    unscored?: boolean;
    /** A check that is the same for every child, so it has no Play mode */
    measureOnly?: boolean;
};

/** A game's rules without its picture. The server reads rounds with these. */
export type Logic<S> = Omit<Game<S>, 'View'>;

/** The same seed always gives the same numbers (mulberry32). */
export function randomFrom(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let x = Math.imul(a ^ (a >>> 15), 1 | a);
        x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
        return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const list = [...items];
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

export const mean = (list: number[]) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
export function spread(list: number[]) {
    const m = mean(list);
    return m === null || list.length < 2 ? null : Math.sqrt(list.reduce((sum, x) => sum + (x - m) ** 2, 0) / (list.length - 1));
}

/** Every event up to a moment gives the picture at that moment. */
export function stateAt<S>(game: Pick<Game<S>, 'start' | 'apply'>, seed: number, level: number, events: GameEvent[], now = Infinity): S {
    let state = game.start(seed, level);
    for (const event of events) {
        if (event.t > now) break;
        state = game.apply(state, event);
    }
    return state;
}

/** Play mode only. Both the new level and the reason are saved with the round. */
export function nextLevel(last?: { level: number; success: number; finished: boolean; unscored?: boolean }): { level: number; levelReason: string } {
    if (!last) return { level: 1, levelReason: 'first' };
    if (!last.finished) return { level: last.level, levelReason: 'not-finished' };
    if (last.unscored) return { level: Math.min(5, last.level + 1), levelReason: 'more' };
    if (last.success >= 0.85) return { level: Math.min(5, last.level + 1), levelReason: last.level === 5 ? 'top' : 'easy' };
    if (last.success < 0.5) return { level: Math.max(1, last.level - 1), levelReason: last.level === 1 ? 'bottom' : 'hard' };
    return { level: last.level, levelReason: 'right' };
}

export const CHANCE_SHARE = 0.1;
export type Chosen = { level: number; levelReason: string; ruleLevel: number; levelByChance: boolean; levelProbability: number };
/**
 * In a tenth of the Play rounds chance picks between the rule's level and its neighbours. Without that, nobody could ever learn
 * whether another level would have suited better. How likely the level was is saved too, because such a study needs it.
 */
export function withChance(rule: { level: number; levelReason: string }, random = Math.random): Chosen {
    const chosen = { ...rule, ruleLevel: rule.level, levelByChance: false, levelProbability: 1 };
    if (['first', 'not-finished', 'offline'].includes(rule.levelReason)) return chosen;
    const near = [rule.level - 1, rule.level, rule.level + 1].filter(level => level >= 1 && level <= 5);
    const levelByChance = random() < CHANCE_SHARE;
    const level = levelByChance ? near[Math.floor(random() * near.length)] : rule.level;
    return { ...chosen, level, levelByChance, levelProbability: CHANCE_SHARE / near.length + (level === rule.level ? 1 - CHANCE_SHARE : 0) };
}
