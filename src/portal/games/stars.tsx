import { Cloud, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { mean, press, randomFrom, shuffled, spread, type Game } from './engine.ts';

const COUNT = 32;
/** How long each picture stays, and the shortest pause before the next, in milliseconds */
const LEVELS = [[2000, 900], [1600, 800], [1300, 700], [1000, 700], [800, 600]];

type Trial = { star: boolean; at: number; until: number };
type State = { trials: Trial[]; answers: Record<number, number>; early: number; extra: number; over: boolean; now: number };
const endOf = (s: State) => s.trials[COUNT - 1].until + 500;

export const stars: Game<State> = {
    key: 'stars', version: 1, measureLevel: 2, moving: true, lively: true,
    start(seed, level) {
        const random = randomFrom(seed);
        const [show, pause] = LEVELS[level - 1];
        // Exactly a quarter are clouds, spread evenly over the round
        const kinds = Array.from({ length: COUNT / 4 }, () => shuffled([true, true, true, false], random)).flat();
        let at = 1000;
        const trials = kinds.map(star => {
            const trial = { star, at, until: at + show };
            at = trial.until + pause + Math.floor(random() * 500); // uneven pauses, so tapping to a rhythm does not work
            return trial;
        });
        return { trials, answers: {}, early: 0, extra: 0, over: false, now: 0 };
    },
    apply(s, { t, type }) {
        if (type === 'end') return { ...s, over: true, now: t };
        if (type !== 'tap' || s.over) return s;
        const i = s.trials.findIndex(x => t >= x.at && t < x.until);
        if (i < 0 || i in s.answers) return { ...s, now: t, extra: s.extra + 1 };
        const reaction = t - s.trials[i].at;
        // Faster than 150 ms is a guess, not a reaction
        return { ...s, now: t, early: s.early + Number(reaction < 150), answers: { ...s.answers, [i]: reaction } };
    },
    next: s => s.over ? null : { at: endOf(s), type: 'end' },
    done: s => s.over,
    success: s => s.trials.filter((x, i) => x.star === (i in s.answers)).length / COUNT,
    measures(s) {
        const shown = s.trials.map((x, i) => ({ ...x, i })).filter(x => x.until <= s.now);
        const times = s.trials.flatMap((x, i) => x.star && s.answers[i] >= 150 ? [s.answers[i]] : []);
        return {
            stars: shown.filter(x => x.star).length, starsMissed: shown.filter(x => x.star && !(x.i in s.answers)).length,
            clouds: shown.filter(x => !x.star).length, cloudsTapped: s.trials.filter((x, i) => !x.star && i in s.answers).length,
            meanReactionMs: mean(times), reactionSpreadMs: spread(times), tooFast: s.early, extraTaps: s.extra
        };
    },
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
