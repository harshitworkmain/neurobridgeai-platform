import { BedDouble, BookOpen, House, School, Sun, ToyBrick, Utensils, Soup, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { press, randomFrom, shuffled, type Game } from './engine.ts';

const steps: Record<string, [LucideIcon, string]> = {
    wake: [Sun, '#b45309'], breakfast: [Soup, '#b91c1c'], school: [School, '#1d4ed8'], home: [House, '#7c2d12'],
    play: [ToyBrick, '#047857'], dinner: [Utensils, '#7e22ce'], story: [BookOpen, '#0e7490'], sleep: [BedDouble, '#4338ca']
};
const LEVELS = [
    ['wake', 'school', 'sleep'],
    ['wake', 'school', 'dinner', 'sleep'],
    ['wake', 'breakfast', 'school', 'dinner', 'sleep'],
    ['wake', 'breakfast', 'school', 'home', 'dinner', 'sleep'],
    ['wake', 'breakfast', 'school', 'home', 'dinner', 'story', 'sleep']
];
/** After this many wrong tries at one step, the right picture is shown. */
const HINT_AFTER = 2;

type State = { order: string[]; shown: string[]; placed: number; wrongHere: number; wrong: number; firstTry: number; hints: number; lastAt: number; times: number[] };

export const day: Game<State> = {
    key: 'day', version: 1, measureLevel: 3, moving: false,
    start(seed, level) {
        const order = LEVELS[level - 1];
        let shown = shuffled(order, randomFrom(seed));
        if (shown.every((x, i) => x === order[i])) shown = [...shown].reverse(); // never already solved
        return { order, shown, placed: 0, wrongHere: 0, wrong: 0, firstTry: 0, hints: 0, lastAt: 0, times: [] };
    },
    apply(s, { t, type, data }) {
        if (type !== 'tap' || s.order.indexOf(String(data.step)) < s.placed) return s;
        if (data.step !== s.order[s.placed]) {
            const wrongHere = s.wrongHere + 1;
            return { ...s, wrongHere, wrong: s.wrong + 1, hints: s.hints + Number(wrongHere === HINT_AFTER) };
        }
        return { ...s, placed: s.placed + 1, wrongHere: 0, firstTry: s.firstTry + Number(s.wrongHere === 0), lastAt: t, times: [...s.times, t - s.lastAt] };
    },
    next: () => null,
    done: s => s.placed === s.order.length,
    success: s => s.firstTry / s.order.length,
    measures: s => ({ steps: s.order.length, rightFirstTry: s.firstTry, wrongTaps: s.wrong, hints: s.hints, longestStepMs: s.times.length ? Math.max(...s.times) : null }),
    View({ state: s, act }) {
        const { t } = useTranslation();
        const picture = (step: string) => {
            const [Icon, color] = steps[step];
            return <><Icon aria-hidden className="size-14" style={{ color }} /><span className="text-lg font-semibold">{t(`games.steps.${step as 'wake'}`)}</span></>;
        };
        return (
            <div className="mx-auto max-w-2xl space-y-8">
                <ol aria-label={t('games.dayPlaced')} className="flex min-h-32 flex-wrap gap-3 rounded-2xl border-4 border-dashed border-slate-400 p-3">
                    {s.order.slice(0, s.placed).map(step => <li key={step} className="flex w-28 flex-col items-center gap-1 rounded-xl bg-white p-3 text-center">{picture(step)}</li>)}
                </ol>
                <div className="flex flex-wrap justify-center gap-4">
                    {s.shown.filter(step => s.order.indexOf(step) >= s.placed).map(step => (
                        <button key={step} type="button" {...press(e => act('tap', { step }, e))}
                            className={`flex w-32 flex-col items-center gap-1 rounded-2xl border-4 bg-white p-4 ${s.wrongHere >= HINT_AFTER && step === s.order[s.placed] ? 'border-amber-500 ring-4 ring-amber-300' : 'border-slate-400'}`}>
                            {picture(step)}
                        </button>
                    ))}
                </div>
            </div>
        );
    }
};
