import { Cloud, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { press, type Game } from './engine.ts';
import { starsLogic, type State } from './stars.logic.ts';

export const stars: Game<State> = {
    ...starsLogic,
    View({ state: s, now, act }) {
        const { t } = useTranslation();
        const i = s.trials.findIndex(x => now >= x.at && now < x.until);
        const trial = s.trials[i];
        const caught = trial?.star && i in s.answers;
        return (
            <button type="button" aria-label={t('games.starBoard')} data-shows={trial ? (trial.star ? 'star' : 'cloud') : 'nothing'}
                {...press(e => act('tap', {}, e))}
                className="mx-auto flex aspect-square w-full max-w-[min(32rem,65vh)] touch-none items-center justify-center rounded-3xl border-4 border-slate-500 bg-indigo-950">
                {trial && (trial.star
                    ? <Star aria-hidden className={`size-3/5 text-yellow-300 ${caught ? 'opacity-40' : ''}`} fill="currentColor" />
                    : <Cloud aria-hidden className="size-3/5 text-slate-300" fill="currentColor" />)}
            </button>
        );
    }
};
