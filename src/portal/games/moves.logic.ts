/**
 * Move Along: a figure shows a move and the child copies it. A grown-up says how it went. If the family allowed the camera,
 * the places of 13 body points are saved while the child moves, so a model can say which move it saw. No picture is saved.
 */
import { randomFrom, type EventData, type Logic } from './engine.ts';

/** Each move and its name in the study the movement model learned from */
export const MOVES = {
    armSwing: 'Arm swing', bodySwing: 'Body swing', chest: 'Chest expansion', squat: 'Squat', clap: 'Sing and clap', frog: 'Frog pose', tree: 'Tree pose', twist: 'Twist pose'
} as const;
export type Move = keyof typeof MOVES;
const ORDER = Object.keys(MOVES) as Move[];
/** How many different moves a level uses */
const KINDS = [3, 4, 5, 6, 8];
/** The movement model cannot tell clapping, so a clap is an extra turn: every round has four others that it can read. At most one clap in a round. */
export const EXTRA: Move = 'clap';
export const TURNS = 4;
/** A pause, then the figure shows the move, then the child has this long to copy it: the length of the clips the movement model learned from */
export const WAIT = 800, SHOW = 4000, CLIP = 6500;
/** Enough for ten a second over the whole turn */
const MOST = 100;
export const RESULTS = ['copied', 'partly', 'not'] as const;
export const POINTS = 13;

/** 13 points in metres around the hips, and where the hips and how long the upper body are in the picture (as shares of its width) */
export type Pose = { t: number; points: number[][]; hx: number; hy: number; hs: number };
export type State = { kinds: number; turns: Move[]; at: number; from: number; shown: number | null; poses: Pose[][]; results: string[]; camera: boolean };

/** Whole numbers keep a saved pose small: millimetres for the body, ten-thousandths of the picture's width for its place. */
export function poseData(points: number[][], hx: number, hy: number, hs: number): EventData {
    const data: EventData = { hx: Math.round(hx * 1e4), hy: Math.round(hy * 1e4), hs: Math.round(hs * 1e4) };
    points.flat().forEach((v, i) => { data[`p${i}`] = Math.round(v * 1000); });
    return data;
}
function readPose(t: number, data: EventData): Pose | null {
    const flat = Array.from({ length: POINTS * 3 }, (_, i) => data[`p${i}`]);
    const place = [data.hx, data.hy, data.hs];
    if (![...flat, ...place].every(v => typeof v === 'number' && Number.isFinite(v)) || !(place[2] as number > 0)) return null;
    const points = Array.from({ length: POINTS }, (_, i) => flat.slice(i * 3, i * 3 + 3).map(v => v as number / 1000));
    return { t, points, hx: place[0] as number / 1e4, hy: place[1] as number / 1e4, hs: place[2] as number / 1e4 };
}

export const movesLogic: Logic<State> = {
    key: 'moves', version: 2, measureLevel: 3, moving: true, waits: true,
    start(seed, level) {
        const random = randomFrom(seed);
        const kinds = KINDS[level - 1];
        const turns: Move[] = [];
        while (turns.filter(m => m !== EXTRA).length < TURNS) {
            const move = ORDER[Math.floor(random() * kinds)];
            // Never the same move twice in a row, also not with only a clap between
            if (move === EXTRA ? !turns.includes(EXTRA) : move !== turns.findLast(m => m !== EXTRA)) turns.push(move);
        }
        return { kinds, turns, at: 0, from: 0, shown: null, poses: turns.map(() => []), results: [], camera: false };
    },
    apply(s, { t, type, data }) {
        if (s.at >= s.turns.length) return s;
        if (type === 'camera') return { ...s, camera: true };
        if (type === 'shown') return { ...s, shown: t };
        if (s.shown === null) return s;
        if (type === 'again') return { ...s, from: t, shown: null, poses: s.poses.map((list, i) => i === s.at ? [] : list) };
        if (type === 'pose') {
            const pose = readPose(t, data);
            if (!pose || t > s.shown + CLIP || s.poses[s.at].length >= MOST) return s;
            return { ...s, poses: s.poses.map((list, i) => i === s.at ? [...list, pose] : list) };
        }
        if (type !== 'mark' || !(RESULTS as readonly string[]).includes(String(data.result))) return s;
        return { ...s, at: s.at + 1, from: t, shown: null, results: [...s.results, String(data.result)] };
    },
    next: s => s.at < s.turns.length && s.shown === null ? { at: s.from + WAIT + SHOW, type: 'shown' } : null,
    done: s => s.at === s.turns.length,
    success: s => (s.results.filter(r => r === 'copied').length + s.results.filter(r => r === 'partly').length / 2) / s.turns.length,
    measures: s => ({
        movesShown: s.at, copied: s.results.filter(r => r === 'copied').length, partly: s.results.filter(r => r === 'partly').length,
        differentMoves: s.kinds, movesFollowed: s.poses.filter(list => list.length >= 20).length
    })
};
