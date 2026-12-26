import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { press, type Game, type ViewProps } from './engine.ts';
import { traceLogic, type Point, type State } from './trace.logic.ts';

export const trace: Game<State> = {
    ...traceLogic,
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
