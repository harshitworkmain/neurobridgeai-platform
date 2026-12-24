import { useTranslation } from 'react-i18next';
import { mean, randomFrom, type Game } from './engine.ts';

/** Flowers, how long to hold each one, and its size as a share of the garden's width */
const LEVELS = [[4, 800, 0.3], [5, 1200, 0.28], [6, 1600, 0.25], [7, 2200, 0.22], [8, 3000, 0.2]];
type Spot = { x: number; y: number; hue: number };
type State = { spots: Spot[]; hold: number; size: number; at: number; shownAt: number; downAt: number | null; tried: boolean; early: number; earlyHere: number; firstTry: number; misses: number; starts: number[] };

/** Touch and wait. It shows how steadily a child can hold, and nothing about where they look. */
export const garden: Game<State> = {
    key: 'garden', version: 1, measureLevel: 2, moving: true, waits: true,
    start(seed, level) {
        const random = randomFrom(seed);
        const [count, hold, size] = LEVELS[level - 1];
        const spots: Spot[] = [];
        while (spots.length < count) {
            const spot = { x: size / 2 + random() * (1 - size), y: size / 2 + random() * (1 - size), hue: Math.floor(random() * 5) };
            // Never where the last flower was, so holding still does not grow the next one
            const last = spots.at(-1);
            if (!last || Math.hypot(last.x - spot.x, last.y - spot.y) > size) spots.push(spot);
        }
        return { spots, hold, size, at: 0, shownAt: 0, downAt: null, tried: false, early: 0, earlyHere: 0, firstTry: 0, misses: 0, starts: [] };
    },
    apply(s, { t, type }) {
        if (s.at >= s.spots.length) return s;
        if (type === 'miss') return { ...s, misses: s.misses + 1 };
        if (type === 'down' && s.downAt === null) return { ...s, downAt: t, tried: true, starts: s.tried ? s.starts : [...s.starts, t - s.shownAt] };
        if (s.downAt === null) return s;
        if (type === 'up') return { ...s, downAt: null, early: s.early + 1, earlyHere: s.earlyHere + 1 };
        if (type === 'bloom') return { ...s, at: s.at + 1, shownAt: t, downAt: null, tried: false, earlyHere: 0, firstTry: s.firstTry + Number(s.earlyHere === 0) };
        return s;
    },
    next: s => s.downAt === null || s.at >= s.spots.length ? null : { at: s.downAt + s.hold, type: 'bloom' },
    done: s => s.at === s.spots.length,
    success: s => s.firstTry / s.spots.length,
    measures: s => ({ flowersGrown: s.at, flowers: s.spots.length, holdMs: s.hold, letGoEarly: s.early, missedTaps: s.misses, meanStartMs: mean(s.starts) }),
    View({ state: s, now, act }) {
        const { t } = useTranslation();
        const place = ({ x, y }: Spot, size: number) => ({ width: `${size * 100}%`, left: `${(x - size / 2) * 100}%`, top: `${(y - size / 2) * 100}%` });
        const spot = s.spots[s.at];
        const grown = s.downAt === null ? 0 : Math.min(1, Math.max(0, (now - s.downAt) / s.hold));
        const isKey = (key: string) => key === ' ' || key === 'Enter';
        return (
            <div className="relative mx-auto aspect-square w-full max-w-[min(32rem,70vh)] touch-none select-none rounded-3xl border-4 border-green-900 bg-green-100"
                onPointerDown={e => { if (e.target === e.currentTarget) act('miss', {}, e); }} onContextMenu={e => e.preventDefault()}>
                {s.spots.slice(0, s.at).map((x, i) => <span key={i} className="pointer-events-none absolute aspect-square opacity-60" style={place(x, s.size * 0.7)}><Flower hue={x.hue} open={1} /></span>)}
                {spot && (
                    <button type="button" aria-label={t('games.seed')} data-seed={s.at} data-hold={s.hold} className="absolute aspect-square touch-none rounded-full border-4 border-green-800 bg-white" style={place(spot, s.size)}
                        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); act('down', {}, e); }} onPointerUp={e => act('up', {}, e)} onPointerCancel={e => act('up', {}, e)}
                        onKeyDown={e => { if (isKey(e.key)) { e.preventDefault(); if (!e.repeat) act('down', {}); } }} onKeyUp={e => { if (isKey(e.key)) act('up', {}); }}>
                        <Flower hue={spot.hue} open={grown} />
                    </button>
                )}
            </div>
        );
    }
};

function Flower({ hue, open }: { hue: number; open: number }) {
    const color = ['#be185d', '#7e22ce', '#b45309', '#b91c1c', '#1d4ed8'][hue];
    return (
        <svg viewBox="0 0 100 100" aria-hidden className="pointer-events-none size-full">
            {Array.from({ length: 6 }, (_, i) => <ellipse key={i} cx="50" cy={50 - 24 * open} rx={14 * open} ry={20 * open} fill={color} transform={`rotate(${i * 60} 50 50)`} />)}
            <circle cx="50" cy="50" r="13" fill="#78350f" />
        </svg>
    );
}
