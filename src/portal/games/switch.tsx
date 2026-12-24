import { useTranslation } from 'react-i18next';
import { mean, press, randomFrom, shuffled, type Game } from './engine.ts';
import { COLORS, Shape, SHAPES, type Color, type Item } from './listen.tsx';

type Rule = 'color' | 'shape';
/** Cards in all, and how many are sorted before the rule changes */
const LEVELS = [[8, 4], [12, 6], [16, 8], [16, 4], [16, 2]];
type State = { bins: Item[]; cards: { item: Item; rule: Rule }[]; at: number; since: number; answers: { right: boolean; ms: number }[] };

/** Every card matches one box by colour and the other by shape, so only the rule gives the answer. */
const boxFor = (s: State, i: number) => s.bins.findIndex(b => b[s.cards[i].rule] === s.cards[i].item[s.cards[i].rule]);
const afterChange = (s: State, i: number) => i > 0 && s.cards[i].rule !== s.cards[i - 1].rule;

export const switchIt: Game<State> = {
    key: 'switch', version: 1, measureLevel: 3, moving: false,
    start(seed, level) {
        const random = randomFrom(seed);
        const [count, block] = LEVELS[level - 1];
        const [c1, c2] = shuffled(Object.keys(COLORS) as Color[], random);
        const [s1, s2] = shuffled(SHAPES, random);
        const both: Item[] = [{ color: c2, shape: s1 }, { color: c1, shape: s2 }];
        const kinds = Array.from({ length: count / 2 }, () => shuffled(both, random)).flat();
        return {
            bins: [{ color: c1, shape: s1 }, { color: c2, shape: s2 }], at: 0, since: 0, answers: [],
            cards: kinds.map((item, i) => ({ item, rule: Math.floor(i / block) % 2 ? 'shape' : 'color' }))
        };
    },
    apply(s, { t, type, data }) {
        if (type !== 'tap' || s.at >= s.cards.length) return s;
        return { ...s, at: s.at + 1, since: t, answers: [...s.answers, { right: Number(data.box) === boxFor(s, s.at), ms: t - s.since }] };
    },
    next: () => null,
    done: s => s.at === s.cards.length,
    success: s => s.answers.filter(a => a.right).length / s.cards.length,
    measures(s) {
        const changed = s.answers.filter((_, i) => afterChange(s, i));
        // The first card of a round is slow for other reasons
        const same = s.answers.filter((_, i) => i > 0 && !afterChange(s, i));
        const [slow, usual] = [mean(changed.map(a => a.ms)), mean(same.map(a => a.ms))];
        return {
            cards: s.at, right: s.answers.filter(a => a.right).length, ruleChanges: changed.length, wrongAfterChange: changed.filter(a => !a.right).length,
            meanAnswerMs: usual, meanAfterChangeMs: slow, slowingMs: slow === null || usual === null ? null : slow - usual
        };
    },
    View({ state: s, act }) {
        const { t } = useTranslation();
        const card = s.cards[s.at];
        if (!card) return null;
        const name = ({ color, shape }: Item) => t('games.thing', { color: t(`games.colors.${color}`), shape: t(`games.shapes.${shape}`) });
        return (
            <div className="mx-auto max-w-xl space-y-6 text-center">
                <p role="status" data-rule={card.rule} className={`rounded-2xl border-4 p-3 text-2xl font-bold ${card.rule === 'color' ? 'border-pink-700 bg-pink-50' : 'border-slate-700 bg-white'}`}>{t(`games.rules.${card.rule}`)}</p>
                <div role="img" aria-label={t('games.sortThis', { thing: name(card.item) })} data-card={`${card.item.color} ${card.item.shape}`} className="mx-auto flex w-40 justify-center rounded-2xl border-4 border-slate-400 bg-white p-4"><Shape key={s.at} {...card.item} /></div>
                <div className="flex justify-center gap-6">
                    {s.bins.map((bin, i) => (
                        <button key={i} type="button" aria-label={t('games.box', { thing: name(bin) })} data-box={`${bin.color} ${bin.shape}`} {...press(e => act('tap', { box: i }, e))}
                            className="rounded-b-3xl rounded-t-lg border-4 border-primary-800 bg-primary-50 p-5"><Shape {...bin} /></button>
                    ))}
                </div>
            </div>
        );
    }
};
