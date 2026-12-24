import { useTranslation } from 'react-i18next';
import { mean, randomFrom, type Game } from './engine.ts';

const MOVES = ['clap', 'wave', 'up', 'head', 'wide'] as const;
type Move = typeof MOVES[number];
const RESULTS = ['copied', 'partly', 'not'] as const;
/** Different moves used, and how many come one after another */
const LEVELS = [[3, 1], [5, 1], [3, 2], [5, 2], [5, 3]];
const ROUNDS = 6;
const EACH = 1800;
const WAIT = 800;
type State = { rounds: Move[][]; at: number; from: number; shown: number | null; went: number | null; results: string[]; delays: number[] };

export const copy: Game<State> = {
    key: 'copy', version: 1, measureLevel: 2, moving: true, waits: true,
    start(seed, level) {
        const random = randomFrom(seed);
        const [kinds, count] = LEVELS[level - 1];
        const rounds = Array.from({ length: ROUNDS }, () => {
            const row: Move[] = [];
            while (row.length < count) {
                const move = MOVES[Math.floor(random() * kinds)];
                if (move !== row.at(-1)) row.push(move);
            }
            return row;
        });
        return { rounds, at: 0, from: 0, shown: null, went: null, results: [], delays: [] };
    },
    apply(s, { t, type, data }) {
        if (s.at >= ROUNDS) return s;
        if (type === 'shown') return { ...s, shown: t };
        if (s.shown === null) return s;
        if (type === 'again') return { ...s, from: t, shown: null, went: null };
        if (type === 'went' && s.went === null) return { ...s, went: t, delays: [...s.delays, t - s.shown] };
        if (type !== 'mark') return s;
        return { ...s, at: s.at + 1, from: t, shown: null, went: null, results: [...s.results, String(data.result)] };
    },
    next: s => s.at < ROUNDS && s.shown === null ? { at: s.from + WAIT + s.rounds[s.at].length * EACH, type: 'shown' } : null,
    done: s => s.at === ROUNDS,
    success: s => (s.results.filter(r => r === 'copied').length + s.results.filter(r => r === 'partly').length / 2) / ROUNDS,
    measures: s => ({ movesShown: s.at, copied: s.results.filter(r => r === 'copied').length, partly: s.results.filter(r => r === 'partly').length, movesInARow: s.rounds[0].length, meanStartMs: mean(s.delays) }),
    View({ state: s, now, act }) {
        const { t } = useTranslation();
        const round = s.rounds[s.at];
        if (!round) return null;
        const time = now - s.from - WAIT;
        const i = Math.floor(time / EACH);
        const move = s.shown === null && time >= 0 ? round[i] : undefined;
        const button = 'min-h-14 rounded-2xl border-4 px-5 text-lg font-semibold';
        return (
            <div className="mx-auto max-w-xl space-y-5 text-center">
                <Figure move={move} part={(time % EACH) / EACH} label={move ? t(`games.moves.${move}`) : t('games.standing')} />
                {s.shown === null ? <p role="status" className="text-2xl font-bold">{t('games.watchMe')}</p> : (
                    <>
                        <p role="status" className="text-2xl font-bold">{t('games.yourTurn')}</p>
                        <p>{t('games.copyAdult')} <strong>{round.map(m => t(`games.moves.${m}`)).join(t('games.then'))}</strong></p>
                        <div className="flex flex-wrap justify-center gap-3">
                            {s.went === null && <button type="button" className={`${button} border-primary-800 bg-primary-700 text-white`} onClick={e => act('went', {}, e)}>{t('games.went')}</button>}
                            {RESULTS.map(r => <button key={r} type="button" className={`${button} border-slate-500 bg-white`} onClick={e => act('mark', { result: r }, e)}>{t(`games.copyResults.${r}`)}</button>)}
                            <button type="button" className={`${button} border-slate-300 bg-white`} onClick={e => act('again', {}, e)}>{t('games.showAgain')}</button>
                        </div>
                    </>
                )}
            </div>
        );
    }
};

/** Hands for each move, left then right, at a moment between 0 and 1 */
function hands(move: Move | undefined, part: number): [number, number, number, number] {
    const swing = Math.sin(part * Math.PI * 6);
    if (move === 'clap') return [46 - 10 * (1 + swing) / 2, 52, 54 + 10 * (1 + swing) / 2, 52];
    if (move === 'wave') return [30, 72, 78 + 8 * swing, 22];
    if (move === 'up') return [32, 12, 68, 12];
    if (move === 'head') return [43, 16, 57, 16];
    if (move === 'wide') return [12, 44, 88, 44];
    return [32, 72, 68, 72];
}
function Figure({ move, part, label }: { move?: Move; part: number; label: string }) {
    const [lx, ly, rx, ry] = hands(move, part);
    const elbow = (from: number, x: number, y: number) => `M${from} 45 Q${(from + x) / 2 + (x < 50 ? -7 : 7)} ${(45 + y) / 2 + 4} ${x} ${y}`;
    return (
        <svg viewBox="0 0 100 115" role="img" aria-label={label} data-move={move ?? 'none'} className="mx-auto h-[45vh] max-h-96">
            <g fill="none" strokeLinecap="round" strokeWidth="8">
                <path d="M45 80 L41 108 M55 80 L59 108" stroke="#1e3a8a" />
                <rect x="37" y="42" width="26" height="40" rx="9" fill="#0e7490" stroke="none" />
                <path d={`${elbow(40, lx, ly)} ${elbow(60, rx, ry)}`} stroke="#0891b2" strokeWidth="7" />
            </g>
            <circle cx="50" cy="26" r="14" fill="#fcd9b6" stroke="#7c2d12" strokeWidth="1.5" />
            <circle cx="45" cy="25" r="1.8" /><circle cx="55" cy="25" r="1.8" /><path d="M44 31 Q50 36 56 31" fill="none" stroke="#7c2d12" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx={lx} cy={ly} r="5" fill="#fcd9b6" stroke="#7c2d12" /><circle cx={rx} cy={ry} r="5" fill="#fcd9b6" stroke="#7c2d12" />
        </svg>
    );
}
