import { useTranslation } from 'react-i18next';
import { mean, press, randomFrom, shuffled, type Game } from './engine.ts';
import { pictures } from './pictures.ts';

/** Pictures around the face, and how far the eyes turn (1 is as far as they go) */
const LEVELS = [[2, 1], [4, 1], [4, 0.7], [6, 0.7], [8, 0.6]];
const ROUNDS = 8;
type Round = { items: number[]; target: number };
type State = { rounds: Round[]; turn: number; at: number; right: number; since: number; times: number[] };
const angleOf = (i: number, count: number) => (i / count) * 2 * Math.PI - (count === 2 ? 0 : Math.PI / 2);

export const look: Game<State> = {
    key: 'look', version: 1, measureLevel: 3, moving: false,
    start(seed, level) {
        const random = randomFrom(seed);
        const [count, turn] = LEVELS[level - 1];
        const rounds = Array.from({ length: ROUNDS }, () => ({
            items: shuffled(pictures.map((_, i) => i), random).slice(0, count), target: Math.floor(random() * count)
        }));
        return { rounds, turn, at: 0, right: 0, since: 0, times: [] };
    },
    apply(s, { t, type, data }) {
        if (type !== 'tap' || s.at >= ROUNDS) return s;
        return { ...s, at: s.at + 1, right: s.right + Number(data.item === s.rounds[s.at].target), since: t, times: [...s.times, t - s.since] };
    },
    next: () => null,
    done: s => s.at === ROUNDS,
    success: s => s.right / ROUNDS,
    measures: s => ({ faces: s.at, right: s.right, choices: s.rounds[0].items.length, meanAnswerMs: mean(s.times) }),
    View({ state: s, act }) {
        const { t } = useTranslation();
        const round = s.rounds[s.at];
        if (!round) return null;
        const count = round.items.length;
        const angle = angleOf(round.target, count);
        const [dx, dy] = [Math.cos(angle) * 9 * s.turn, Math.sin(angle) * 9 * s.turn];
        return (
            <div className="relative mx-auto aspect-square w-full max-w-[min(32rem,75vh)]" data-looks-at={round.target}>
                <svg viewBox="0 0 100 100" role="img" aria-label={t('games.face')} className="absolute left-[29%] top-[29%] w-[42%]">
                    <circle cx="50" cy="50" r="47" fill="#fcd9b6" stroke="#7c2d12" strokeWidth="3" />
                    {[31, 69].map(x => (
                        <g key={x}><circle cx={x} cy="43" r="16" fill="#fff" stroke="#334155" strokeWidth="2" /><circle cx={x + dx} cy={43 + dy} r="7" fill="#0f172a" /></g>
                    ))}
                    <path d="M35 73 Q50 84 65 73" fill="none" stroke="#7c2d12" strokeWidth="4" strokeLinecap="round" />
                </svg>
                {round.items.map((picture, i) => {
                    const [name, Icon, color] = pictures[picture];
                    const a = angleOf(i, count);
                    return (
                        <button key={`${s.at}-${i}`} type="button" aria-label={t(`games.pictures.${name as 'sun'}`)} {...press(e => act('tap', { item: i }, e))}
                            className="absolute flex aspect-square w-[20%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl border-4 border-slate-400 bg-white"
                            style={{ left: `${50 + 39 * Math.cos(a)}%`, top: `${50 + 39 * Math.sin(a)}%` }}>
                            <Icon aria-hidden className="size-3/4" style={{ color }} />
                        </button>
                    );
                })}
            </div>
        );
    }
};
