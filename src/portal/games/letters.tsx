import { useEffect } from 'react';
import { Volume2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCalm } from '../calm.ts';
import { press, type Game, type ViewProps } from './engine.ts';
import { endsAt, lettersLogic, PLAN, QUESTIONS, type State } from './letters.logic.ts';
import { hush, speak } from './speak.ts';

export const letters: Game<State> = { ...lettersLogic, View: LettersView };

function LettersView({ state: s, now, act, replay }: ViewProps<State>) {
    const { t } = useTranslation();
    const calm = useCalm();
    const plan = PLAN[s.at], item = s.item;
    const say = item?.say ?? null;
    // The letters and words are English, whatever language the app is in
    useEffect(() => {
        if (!say || replay || calm) return;
        speak(say, 'en');
        return hush;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- speak once for each new thing to listen to
    }, [say, s.at, s.made]);
    if (!plan) return null;
    const how = t(`games.letters.how.${plan.group}`);
    if (s.started === null || !item) {
        return (
            <div className="mx-auto max-w-xl space-y-6 text-center" data-question={s.at}>
                <p className="text-lg font-semibold text-slate-600">{t('games.letters.question', { n: s.at + 1, of: QUESTIONS })}</p>
                <p className="text-3xl font-bold">{how}</p>
                <p className="text-slate-600">{t('games.letters.english')}</p>
                <button type="button" className="min-h-16 rounded-2xl bg-primary-700 px-10 text-2xl font-semibold text-white" {...press(e => act('go', {}, e))}>{t('games.go')}</button>
            </div>
        );
    }
    const left = Math.max(0, Math.min(1, (endsAt(s)! - now) / (s.seconds * 1000)));
    const side = item.target !== null ? Math.round(Math.sqrt(item.tiles.length)) : 0;
    // Words stand apart, letters and parts of a word stand together
    const spaced = plan.group === 'findError' || (plan.group === 'rearrange' && item.say === null);
    const right = (i: number) => item.target !== null ? item.tiles[i] === item.target : item.wrong !== null ? i === item.wrong : item.tiles[i] === item.need![s.progress];
    const tile = (text: string, i: number) => (
        <button key={`${s.made}-${i}`} type="button" data-ok={right(i)} disabled={s.used.includes(i)} {...press(e => act('tap', { tile: i }, e))}
            className={`min-h-14 min-w-14 rounded-2xl border-4 border-slate-400 bg-white px-3 py-2 text-2xl font-bold disabled:opacity-20 ${side ? '' : 'sm:text-3xl'}`}>{text}</button>
    );
    return (
        <div className="mx-auto max-w-2xl space-y-5 text-center" data-question={s.at} data-made={s.made}>
            <div role="progressbar" aria-label={t('games.letters.timeLeft')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(left * 100)} className="h-3 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full bg-primary-700" style={{ width: `${left * 100}%` }} />
            </div>
            <p className="text-xl font-semibold">{how}</p>
            {say && (
                <>
                    <button type="button" className="mx-auto flex min-h-14 items-center gap-3 rounded-2xl border-4 border-primary-700 bg-white px-6 text-lg font-semibold" onClick={() => speak(say, 'en')}><Volume2 aria-hidden /> {t('games.sayAgain')}</button>
                    <details className="text-left"><summary className="min-h-11 cursor-pointer py-2">{t('games.noSound')}</summary><p className="rounded-lg bg-white p-3 text-2xl font-bold" data-say={say}>{say}</p></details>
                </>
            )}
            {item.show && <p className="text-5xl font-bold" data-show={item.show}>{item.show}</p>}
            {item.memory && !s.hidden
                ? <p role="status" className="text-5xl font-bold tracking-[0.4em]" data-remember>{item.need!.join('')}</p>
                : side
                    ? <div className="mx-auto grid w-fit gap-2" style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }}>{item.tiles.map(tile)}</div>
                    : <div className="flex flex-wrap justify-center gap-2">{item.tiles.map(tile)}</div>}
            {item.need && <p role="status" aria-label={t('games.letters.soFar')} className="min-h-12 text-3xl font-bold text-primary-800">{item.need.slice(0, s.progress).join(spaced ? ' ' : '')}</p>}
        </div>
    );
}
