import { useTranslation } from 'react-i18next';
import { randomFrom, shuffled, type Game } from './engine.ts';
import { pictures } from './pictures.ts';

const COUNTS = [10, 15, 20, 25, 30];
/** The same five pictures again and again, so this is about speed and not about knowing words */
const KINDS = 5;
type State = { kinds: number[]; list: number[]; began: number | null; ended: number | null; wrong: number[] };

export const names: Game<State> = {
    key: 'names', version: 1, measureLevel: 3, moving: false,
    start(seed, level) {
        const random = randomFrom(seed);
        const kinds = shuffled(pictures.map((_, i) => i), random).slice(0, KINDS);
        const list: number[] = [];
        while (list.length < COUNTS[level - 1]) {
            const row = shuffled(kinds, random);
            if (row[0] !== list.at(-1)) list.push(...row); // never the same picture twice in a row
        }
        return { kinds, list, began: null, ended: null, wrong: [] };
    },
    apply(s, { t, type, data }) {
        if (type === 'go' && s.began === null) return { ...s, began: t };
        if (s.began === null || s.ended !== null) return s;
        if (type === 'end') return { ...s, ended: t };
        const item = Number(data.item);
        if (type === 'tap') return { ...s, wrong: s.wrong.includes(item) ? s.wrong.filter(x => x !== item) : [...s.wrong, item] };
        return s;
    },
    next: () => null,
    done: s => s.ended !== null,
    success: s => 1 - s.wrong.length / s.list.length,
    measures(s) {
        const ms = s.ended === null ? null : s.ended - s.began!;
        return { pictures: s.list.length, namedWrong: s.wrong.length, namingMs: ms, picturesAMinute: ms ? s.list.length / ms * 60_000 : null };
    },
    View({ state: s, act }) {
        const { t } = useTranslation();
        const name = (i: number) => t(`games.pictures.${pictures[i][0] as 'sun'}`);
        const button = 'min-h-14 rounded-2xl bg-primary-700 px-8 text-xl font-semibold text-white';
        const picture = (i: number, size: string) => { const [, Icon, color] = pictures[i]; return <Icon aria-hidden className={size} style={{ color }} />; };
        if (s.began === null) {
            return (
                <div className="mx-auto max-w-2xl space-y-6 text-center">
                    <p className="text-lg">{t('games.namesFirst')}</p>
                    <ul className="flex flex-wrap justify-center gap-4">{s.kinds.map(k => <li key={k} className="rounded-xl border-4 border-slate-400 bg-white p-4">{picture(k, 'mx-auto size-14')}<span className="text-lg font-semibold">{name(k)}</span></li>)}</ul>
                    <button type="button" className={button} onClick={e => act('go', {}, e)}>{t('games.go')}</button>
                </div>
            );
        }
        return (
            <div className="mx-auto max-w-2xl space-y-6 text-center">
                <p>{t('games.namesHow')}</p>
                <div className="grid grid-cols-5 gap-2">
                    {s.list.map((k, i) => (
                        <button key={i} type="button" aria-label={`${i + 1}: ${name(k)}`} aria-pressed={s.wrong.includes(i)} onClick={e => act('tap', { item: i }, e)}
                            className={`flex min-h-14 items-center justify-center rounded-xl border-4 bg-white p-1 ${s.wrong.includes(i) ? 'border-red-700 bg-red-50' : 'border-slate-300'}`}>{picture(k, 'size-10')}</button>
                    ))}
                </div>
                <button type="button" className={button} onClick={e => act('end', {}, e)}>{t('games.namesDone')}</button>
            </div>
        );
    }
};
