import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { mean, press, randomFrom, shuffled, spread, type Game, type ViewProps } from './engine.ts';

type Point = [number, number];
/** Corners on a board that is 1 wide and 1 high. Letters are never turned round. */
const corners: Record<string, Point[]> = {
    line: [[0.15, 0.5], [0.85, 0.5]], slope: [[0.2, 0.8], [0.8, 0.2]], corner: [[0.2, 0.2], [0.2, 0.8], [0.8, 0.8]],
    zigzag: [[0.12, 0.7], [0.35, 0.3], [0.6, 0.7], [0.88, 0.3]], square: [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8], [0.2, 0.2]],
    triangle: [[0.5, 0.15], [0.85, 0.8], [0.15, 0.8], [0.5, 0.15]],
    L: [[0.3, 0.15], [0.3, 0.85], [0.75, 0.85]], N: [[0.22, 0.85], [0.22, 0.15], [0.78, 0.85], [0.78, 0.15]], M: [[0.15, 0.85], [0.25, 0.15], [0.5, 0.65], [0.75, 0.15], [0.85, 0.85]],
    Z: [[0.2, 0.18], [0.8, 0.18], [0.2, 0.82], [0.8, 0.82]]
};
const arc = (cx: number, cy: number, r: number, from: number, to: number): Point[] => Array.from({ length: 25 }, (_, i) => {
    const a = (from + (to - from) * i / 24) * Math.PI / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const paths: Record<string, Point[]> = {
    ...corners, circle: arc(0.5, 0.5, 0.33, -90, 270), wave: [...arc(0.3, 0.5, 0.2, 180, 360), ...arc(0.7, 0.5, 0.2, 180, 0)],
    C: arc(0.52, 0.5, 0.33, -45, -315), S: [...arc(0.5, 0.32, 0.18, -30, -270), ...arc(0.5, 0.68, 0.18, -90, 150)]
};
const LEVELS = [['line', 'slope', 'corner'], ['corner', 'zigzag', 'wave'], ['square', 'triangle', 'circle'], ['L', 'N', 'C'], ['M', 'S', 'Z']];
const SAMPLES = 60;
/** How near the finger must come for a part of the path to count */
const REACH = 0.08;
/** A shape ends by itself after this many moves, so a round always stays small enough to save */
const MOST = 600;
/** Average distance from the path that still counts as on it */
const CLOSE = 0.035;

const length = (p: Point[]) => p.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - p[i][0], y - p[i][1]), 0);
/** The same number of points on every path, evenly spaced */
function sampled(path: Point[]): Point[] {
    const step = length(path) / (SAMPLES - 1);
    const out: Point[] = [path[0]];
    let walked = 0;
    for (let i = 1; i < path.length; i++) {
        const [[ax, ay], [bx, by]] = [path[i - 1], path[i]];
        const part = Math.hypot(bx - ax, by - ay);
        while (out.length < SAMPLES - 1 && out.length * step <= walked + part) {
            const f = (out.length * step - walked) / part;
            out.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
        }
        walked += part;
    }
    return [...out, path[path.length - 1]];
}
const distanceTo = (path: Point[], x: number, y: number) => Math.min(...path.map(([px, py]) => Math.hypot(px - x, py - y)));

type Mark = { x: number; y: number; t: number; down: boolean };
type Done = { off: number; lifts: number; speeds: number[]; reached: number };
type State = { shapes: string[]; paths: Point[][]; at: number; marks: Mark[]; drawing: boolean; reached: number; done: Done[] };

function close(s: State): State {
    const { marks } = s;
    const speeds = marks.flatMap((m, i) => m.down || m.t <= marks[i - 1].t ? [] : [Math.hypot(m.x - marks[i - 1].x, m.y - marks[i - 1].y) / (m.t - marks[i - 1].t) * 1000]);
    const off = mean(marks.map(m => distanceTo(s.paths[s.at], m.x, m.y))) ?? 1;
    const done = { off, speeds, lifts: Math.max(0, marks.filter(m => m.down).length - 1), reached: s.reached / SAMPLES };
    return { ...s, at: s.at + 1, marks: [], drawing: false, reached: 0, done: [...s.done, done] };
}

export const trace: Game<State> = {
    key: 'trace', version: 1, measureLevel: 3, moving: false,
    start(seed, level) {
        const shapes = shuffled(LEVELS[level - 1], randomFrom(seed));
        return { shapes, paths: shapes.map(x => sampled(paths[x])), at: 0, marks: [], drawing: false, reached: 0, done: [] };
    },
    apply(s, { t, type, data }) {
        if (s.at >= s.shapes.length) return s;
        if (type === 'skip') return close(s);
        if (type === 'up') return { ...s, drawing: false };
        if (type !== 'down' && (type !== 'move' || !s.drawing)) return s;
        const [x, y] = [Number(data.x), Number(data.y)];
        const next = { ...s, drawing: true, marks: [...s.marks, { x, y, t, down: type === 'down' }] };
        const path = s.paths[s.at];
        while (next.reached < SAMPLES && Math.hypot(path[next.reached][0] - x, path[next.reached][1] - y) < REACH) next.reached++;
        return next.reached === SAMPLES || next.marks.length >= MOST ? close(next) : next;
    },
    next: () => null,
    done: s => s.at === s.shapes.length,
    success: s => s.done.filter(d => d.reached === 1 && d.off < CLOSE).length / s.shapes.length,
    measures(s) {
        const drawn = s.done.filter(d => d.speeds.length);
        const speeds = drawn.flatMap(d => d.speeds);
        const average = mean(speeds), uneven = spread(speeds);
        return {
            shapesTraced: s.done.filter(d => d.reached === 1).length, shapes: s.shapes.length,
            offPathThousandths: drawn.length ? mean(drawn.map(d => d.off))! * 1000 : null, lifts: s.done.reduce((sum, d) => sum + d.lifts, 0),
            speedPercent: average === null ? null : average * 100, speedUnevenPercent: average && uneven !== null ? uneven / average * 100 : null
        };
    },
    View: TraceView
};

function TraceView({ state: s, act }: ViewProps<State>) {
    const { t } = useTranslation();
    const last = useRef(0);
    const path = s.paths[s.at];
    if (!path) return null;
    const place = (e: React.PointerEvent) => {
        const box = e.currentTarget.getBoundingClientRect();
        const part = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1e4) / 1e4;
        return { x: part((e.clientX - box.left) / box.width), y: part((e.clientY - box.top) / box.height) };
    };
    const points = (list: Point[]) => list.map(([x, y]) => `${x * 100},${y * 100}`).join(' ');
    const strokes: Point[][] = [];
    for (const m of s.marks) {
        if (m.down) strokes.push([]);
        strokes.at(-1)!.push([m.x, m.y]);
    }
    const [sx, sy] = path[0];
    return (
        <div className="space-y-4 text-center">
            <svg viewBox="0 0 100 100" role="img" aria-label={t('games.traceBoard')} data-path={JSON.stringify(path)} data-shape={s.at}
                className="mx-auto aspect-square w-full max-w-[min(32rem,65vh)] touch-none rounded-2xl border-4 border-slate-500 bg-white"
                onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); last.current = e.timeStamp; act('down', place(e), e); }}
                onPointerMove={e => {
                    // About 25 times a second is enough to see how a hand moves
                    if (!e.currentTarget.hasPointerCapture(e.pointerId) || e.timeStamp - last.current < 40) return;
                    last.current = e.timeStamp;
                    act('move', place(e), e);
                }}
                onPointerUp={e => act('up', {}, e)} onPointerCancel={e => act('up', {}, e)}>
                <polyline points={points(path)} fill="none" stroke="#cbd5e1" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
                {s.reached > 1 && <polyline points={points(path.slice(0, s.reached))} fill="none" stroke="#86efac" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />}
                {s.reached === 0 && <circle cx={sx * 100} cy={sy * 100} r="6" fill="#15803d" />}
                {strokes.map((stroke, i) => <polyline key={i} points={points(stroke)} fill="none" stroke="#1d4ed8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />)}
            </svg>
            <button type="button" className="min-h-11 rounded-lg border-2 border-slate-500 bg-white px-5 font-semibold" {...press(e => act('skip', {}, e))}>{t('games.nextShape')}</button>
        </div>
    );
}
