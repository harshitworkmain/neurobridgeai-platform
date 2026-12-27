/**
 * Where on the screen someone looks: the sums around the eye model, without the camera and without the model itself.
 * They mirror the training code in docs/ml/round-3/gaze-webcam/code (extract.py, prepare.py, tournament.py) and must change only
 * together with it. Points are in cm from the camera, taken to be at the top middle of the screen: x to the right, y down.
 */
import type { Game, GameEvent } from './games/engine.ts';

export type P = [number, number];
export type Picture = { data: Uint8ClampedArray; width: number; height: number };
export type FacePoint = { x: number; y: number };

/** Games where it says something whether the child looks at the board. Story Time is left out: a child who tells a story should look at people. */
export const GAZE_GAMES: readonly Game<unknown>['key'][] = ['stars', 'letters', 'look'];

/** Eye corners in the MediaPipe face model, left to right in the picture. Eye a is on the left of the picture. */
const EYE_A = [33, 133], EYE_B = [362, 263];
const WIDE = 64, TALL = 32;

/**
 * One eye as the model saw it in training: cut out around the corners, turned level, grey, 64 by 32. The cut-out is made at twice
 * the size and then halved, as the training code does. Outside the picture the nearest edge counts.
 */
export function eyePicture({ data, width, height }: Picture, a: P, b: P): Float32Array {
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    const size = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.7, 1), scale = size / (2 * WIDE);
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]), cos = Math.cos(angle) * scale, sin = Math.sin(angle) * scale;
    const at = (x: number, y: number, c: number) => data[(Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4 + c];
    const grey = (u: number, v: number) => {
        const dx = u - WIDE, dy = v - TALL, x = cx + cos * dx - sin * dy, y = cy + sin * dx + cos * dy;
        const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
        const colour = (c: number) => Math.round((at(x0, y0, c) * (1 - fx) + at(x0 + 1, y0, c) * fx) * (1 - fy) + (at(x0, y0 + 1, c) * (1 - fx) + at(x0 + 1, y0 + 1, c) * fx) * fy);
        return Math.round(0.299 * colour(0) + 0.587 * colour(1) + 0.114 * colour(2));
    };
    const out = new Float32Array(WIDE * TALL);
    for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) out[y * WIDE + x] = Math.round((grey(2 * x, 2 * y) + grey(2 * x + 1, 2 * y) + grey(2 * x, 2 * y + 1) + grey(2 * x + 1, 2 * y + 1)) / 4);
    return out;
}

export type EyeInputs = { eyeA: Float32Array; eyeB: Float32Array; head: Float32Array };

/**
 * What the model reads from one camera picture. `points` are the 478 face points in shares of the picture, `pose` the 16 numbers of
 * the head's place, column by column as MediaPipe gives them in a browser.
 */
export function eyeInputs(picture: Picture, points: FacePoint[], pose: ArrayLike<number>): EyeInputs {
    const { width: w, height: h } = picture;
    const pixel = (i: number): P => [points[i].x * w, points[i].y * h];
    const R = (r: number, c: number) => pose[c * 4 + r];
    const right = points[33], left = points[263], tall = h / w;
    const apart = Math.hypot(left.x - right.x, (left.y - right.y) * tall);
    // turn, nod, tilt, place of the head, place of the face in the picture, distance between the eyes, and how far away that makes the person
    const head = Float32Array.of(
        Math.atan2(R(0, 2), R(2, 2)), Math.asin(Math.min(1, Math.max(-1, -R(1, 2)))), Math.atan2(R(1, 0), R(1, 1)), R(0, 3), R(1, 3), R(2, 3),
        (right.x + left.x) / 2 - 0.5, ((right.y + left.y) / 2 - 0.5) * tall, apart, 1 / apart
    );
    return { eyeA: eyePicture(picture, pixel(EYE_A[0]), pixel(EYE_A[1])), eyeB: eyePicture(picture, pixel(EYE_B[0]), pixel(EYE_B[1])), head };
}

// ---------- The personal correction ----------

/** Solves a small set of equations. `right` may have several columns. */
function solve(left: number[][], right: number[][]): number[][] {
    const m = left.map((row, i) => [...row, ...right[i]]), n = left.length;
    for (let i = 0; i < n; i++) {
        const best = m.reduce((top, row, k) => k >= i && Math.abs(row[i]) > Math.abs(m[top][i]) ? k : top, i);
        [m[i], m[best]] = [m[best], m[i]];
        for (let k = 0; k < n; k++) {
            if (k === i) continue;
            const by = m[k][i] / m[i][i];
            for (let j = i; j < m[k].length; j++) m[k][j] -= by * m[i][j];
        }
    }
    return m.map((row, i) => row.slice(n).map(v => v / row[i]));
}

/** Three rows (across, down, always 1) by two columns: what to add to the model's point. */
export type Correction = number[][];
/** Shift, stretch and slant that bring the model's points closest to the dots the person looked at. */
export function fitCorrection(points: P[], dots: P[]): Correction {
    const n = points.length, variance = [0, 1].map(k => {
        const m = points.reduce((sum, p) => sum + p[k], 0) / n;
        return points.reduce((sum, p) => sum + (p[k] - m) ** 2, 0) / n;
    });
    const pull = 0.05 * n * (variance[0] + variance[1]) / 2;
    const rows = points.map(p => [p[0], p[1], 1]);
    const left = [0, 1, 2].map(i => [0, 1, 2].map(j => rows.reduce((sum, r) => sum + r[i] * r[j], 0) + (i === j ? (i < 2 ? pull : 0) + 1e-9 : 0)));
    const right = [0, 1, 2].map(i => [0, 1].map(k => rows.reduce((sum, r, q) => sum + r[i] * (dots[q][k] - points[q][k]), 0)));
    return solve(left, right);
}
export const correct = (a: Correction, [x, y]: P): P => [x + x * a[0][0] + y * a[1][0] + a[2][0], y + x * a[0][1] + y * a[1][1] + a[2][1]];

const middleOf = (list: number[]) => { const s = [...list].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
export const medianPoint = (points: P[]): P => [middleOf(points.map(p => p[0])), middleOf(points.map(p => p[1]))];

// ---------- The nine dots ----------

/** The study's dots: 40 pixels from the edges of the window, the middles of its sides, and its centre. */
export const dotsOf = (width: number, height: number): P[] => [40, height / 2, height - 40].flatMap(y => [40, width / 2, width - 40].map(x => [x, y] as P));
export type Frame = { at: number; point: P };
/** Pictures from the half second before a click count for its dot, and fewer than this are too few. */
export const BEFORE_CLICK = 500, FRAMES_PER_DOT = 3;

export type Calibration = { correction: Correction; error: number; right: number };
/** `frames[i]` belong to `dots[i]`, both in cm. `right` counts the dots whose corrected point falls into the dot's own third of the window, across. */
export function calibrate(frames: P[][], dots: P[]): Calibration {
    const correction = fitCorrection(frames.flat(), frames.flatMap((list, i) => list.map(() => dots[i])));
    const found = frames.map(list => medianPoint(list.map(p => correct(correction, p))));
    const [low, high] = [Math.min(...dots.map(d => d[0])), Math.max(...dots.map(d => d[0]))];
    const third = (x: number) => Math.min(2, Math.max(0, Math.floor(3 * (x - low) / (high - low))));
    return {
        correction, right: found.filter((p, i) => third(p[0]) === third(dots[i][0])).length,
        error: found.reduce((sum, p, i) => sum + Math.hypot(p[0] - dots[i][0], p[1] - dots[i][1]), 0) / dots.length
    };
}
/** Fewer dots right than this means the camera cannot follow these eyes well enough. */
export const DOTS_RIGHT = 7;

// ---------- One look a second ----------

/** The model was judged on looks of one second, joined from at least eight pictures. */
export const LOOK_MS = 1000, FRAMES_PER_LOOK = 8;
export type Box = { left: number; top: number; right: number; bottom: number };
export type Look = { x: number | null; y: number | null; out: number | null };
/**
 * One second of pictures as the game saves it: the place in shares of the window, and how many cm it lies outside the board (0 is on it).
 * No place when the face was hidden or turned away most of the time. Null when the device was too slow to say anything.
 */
export function lookOf(frames: (P | null)[], board: Box, window: Box): Look | null {
    if (frames.length < FRAMES_PER_LOOK) return null;
    const seen = frames.filter(p => p !== null);
    if (seen.length < frames.length / 2) return { x: null, y: null, out: null };
    if (seen.length < FRAMES_PER_LOOK) return null;
    const [x, y] = medianPoint(seen);
    const outside = (v: number, low: number, high: number) => Math.max(low - v, 0, v - high);
    const share = (v: number, low: number, high: number) => Math.round(Math.min(2, Math.max(-1, (v - low) / (high - low))) * 1000) / 1000;
    return { x: share(x, window.left, window.right), y: share(y, window.top, window.bottom), out: Math.round(Math.hypot(outside(x, board.left, board.right), outside(y, board.top, board.bottom)) * 10) / 10 };
}

/** The model misses by 5.8 cm on average, so only a look further than this from the board counts as somewhere else. */
export const MISS_CM = 6;
/** Fewer seconds than this say too little about a round. */
export const LOOKS_NEEDED = 20;
export type Looking = { seconds: number; on: number; elsewhere: number; unseen: number };
export function lookingIn(events: GameEvent[]): Looking | null {
    const looks = events.filter(e => e.type === 'look').map(e => e.data.out);
    if (looks.length < LOOKS_NEEDED) return null;
    const unseen = looks.filter(out => typeof out !== 'number').length, elsewhere = looks.filter(out => typeof out === 'number' && out > MISS_CM).length;
    return { seconds: looks.length, on: looks.length - unseen - elsewhere, elsewhere, unseen };
}
