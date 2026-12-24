import { Apple, Bird, Car, Cat, Fish, Flower2, House, Moon, Star, Sun, Umbrella, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { press, randomFrom, shuffled, type Game } from './engine.ts';

const pictures: [string, LucideIcon, string][] = [
    ['apple', Apple, '#b91c1c'], ['car', Car, '#1d4ed8'], ['sun', Sun, '#b45309'], ['fish', Fish, '#0e7490'], ['flower', Flower2, '#be185d'],
    ['house', House, '#7c2d12'], ['cat', Cat, '#4d7c0f'], ['moon', Moon, '#4338ca'], ['bird', Bird, '#047857'], ['umbrella', Umbrella, '#7e22ce'], ['star', Star, '#a16207']
];
const PAIRS = [2, 3, 4, 6, 8];
const PREVIEW = 3000;
const LOOK = 1000;

type State = { cards: number[]; hidden: boolean; hideAt: number; open: number[]; found: number[]; seen: number[]; turns: number; avoidable: number; firstTap: number | null; hiddenAt: number };

export const memory: Game<State> = {
    key: 'memory', version: 1, measureLevel: 3, moving: false,
    start(seed, level) {
        const random = randomFrom(seed);
        const chosen = shuffled(pictures.map((_, i) => i), random).slice(0, PAIRS[level - 1]);
        return { cards: shuffled([...chosen, ...chosen], random), hidden: false, hideAt: PREVIEW, open: [], found: [], seen: [], turns: 0, avoidable: 0, firstTap: null, hiddenAt: 0 };
    },
    apply(s, { t, type, data }) {
        if (type === 'hide') return { ...s, hidden: true, open: [], hiddenAt: t };
        const card = Number(data.card);
        if (type !== 'tap' || !s.hidden || s.open.length === 2 || s.open.includes(card) || s.found.includes(card)) return s;
        // Timed from when the cards were covered, not from the start of the preview
        const next = { ...s, firstTap: s.firstTap ?? t - s.hiddenAt, seen: [...new Set([...s.seen, card])], open: [...s.open, card] };
        if (next.open.length < 2) return next;
        next.turns++;
        const [a, b] = next.open;
        if (s.cards[a] === s.cards[b]) return { ...next, found: [...s.found, a, b], open: [] };
        // The partner of the first card had already been turned over in this round
        const partner = s.cards.findIndex((c, i) => c === s.cards[a] && i !== a);
        if (s.seen.includes(partner)) next.avoidable++;
        return { ...next, hideAt: t + LOOK };
    },
    next: s => !s.hidden ? { at: PREVIEW, type: 'hide' } : s.open.length === 2 ? { at: s.hideAt, type: 'hide' } : null,
    done: s => s.found.length === s.cards.length,
    success: s => s.turns ? Math.max(0, 1 - s.avoidable / (s.cards.length / 2)) : 0,
    measures: s => ({ pairsFound: s.found.length / 2, pairs: s.cards.length / 2, turns: s.turns, avoidableMistakes: s.avoidable, firstTapMs: s.firstTap }),
    View({ state: s, act }) {
        const { t } = useTranslation();
        return (
            <div className={`mx-auto grid max-w-xl gap-3 ${s.cards.length > 8 ? 'grid-cols-4' : s.cards.length === 6 ? 'grid-cols-3' : s.cards.length === 4 ? 'grid-cols-2' : 'grid-cols-4'}`}>
                {s.cards.map((picture, i) => {
                    const up = !s.hidden || s.open.includes(i) || s.found.includes(i);
                    const [name, Icon, color] = pictures[picture];
                    return (
                        <button key={i} type="button" aria-label={up ? t(`games.pictures.${name as 'sun'}`) : t('games.card', { n: i + 1 })}
                            {...press(e => act('tap', { card: i }, e))}
                            className={`flex aspect-square items-center justify-center rounded-2xl border-4 ${up ? 'border-slate-300 bg-white' : 'border-primary-900 bg-primary-700'} ${s.found.includes(i) ? 'opacity-50' : ''}`}>
                            {up && <Icon aria-hidden className="size-3/5" style={{ color }} />}
                        </button>
                    );
                })}
            </div>
        );
    }
};
