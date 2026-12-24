import { Volume2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { mean, press, randomFrom, shuffled, type Game, type ViewProps } from './engine.ts';
import { useCalm } from '../calm.ts';
import { hush, languageOf, speak, type Language } from './speak.ts';

/**
 * Pairs that go together. Words from two different pairs never do, and Hindi rhymes also avoid pairs that end almost alike
 * (such as ताला and बाजा), because a young child could fairly pick either. A language expert should still check both lists.
 */
export const WORDS: Record<Language, Record<'rhyme' | 'first', [string, string][]>> = {
    en: {
        rhyme: [['cat', 'hat'], ['dog', 'log'], ['sun', 'run'], ['bee', 'tree'], ['car', 'star'], ['fish', 'dish'], ['ball', 'wall'], ['cake', 'lake'], ['ring', 'king'], ['moon', 'spoon']],
        first: [['ball', 'book'], ['cat', 'key'], ['dog', 'door'], ['fish', 'foot'], ['goat', 'girl'], ['moon', 'milk'], ['pen', 'pig'], ['sun', 'soap'], ['tap', 'toy'], ['rain', 'red']]
    },
    hi: {
        rhyme: [['आम', 'शाम'], ['रोटी', 'चोटी'], ['भालू', 'आलू'], ['नानी', 'पानी'], ['मोर', 'चोर'], ['फूल', 'धूल'], ['मेज़', 'तेज़'], ['बिल्ली', 'दिल्ली'], ['पैर', 'सैर'], ['ताला', 'माला']],
        first: [['कमल', 'किताब'], ['गाय', 'गेंद'], ['चम्मच', 'चाय'], ['जूता', 'जाल'], ['तोता', 'ताला'], ['दरवाज़ा', 'दूध'], ['नल', 'नाक'], ['पानी', 'पतंग'], ['बस', 'बिल्ली'], ['मछली', 'माला']]
    }
};
const LEVELS: ['rhyme' | 'first', number][] = [['rhyme', 2], ['rhyme', 3], ['rhyme', 4], ['first', 3], ['first', 4]];
const ROUNDS = 8;
/** `options` are pairs; the second word of the asked pair is the answer, and the others show their second word too */
type State = { task: 'rhyme' | 'first'; rounds: { asked: number; options: number[] }[]; at: number; right: number; repeats: number; since: number | null; times: number[]; adult: boolean; language: Language | null };

export const rhyme: Game<State> = {
    key: 'rhyme', version: 2, measureLevel: 2, moving: false,
    start(seed, level) {
        const random = randomFrom(seed);
        const [task, count] = LEVELS[level - 1];
        const all = WORDS.en[task].map((_, i) => i);
        const rounds = shuffled(all, random).slice(0, ROUNDS).map(asked => ({ asked, options: shuffled([asked, ...shuffled(all.filter(x => x !== asked), random).slice(0, count - 1)], random) }));
        return { task, rounds, at: 0, right: 0, repeats: 0, since: null, times: [], adult: false, language: null };
    },
    apply(s, { t, type, data }) {
        if (s.at >= ROUNDS) return s;
        // Saved, so a replay shows the words this child heard whatever language the viewer uses
        if (type === 'language') return { ...s, language: languageOf(String(data.is)) };
        if (type === 'heard') return { ...s, since: t, adult: s.adult || data.by === 'adult' };
        if (type === 'repeat') return { ...s, repeats: s.repeats + 1 };
        if (type !== 'tap') return s;
        return { ...s, at: s.at + 1, since: null, right: s.right + Number(data.word === s.rounds[s.at].asked), times: s.since === null ? s.times : [...s.times, Math.max(0, t - s.since)] };
    },
    next: () => null,
    done: s => s.at === ROUNDS,
    success: s => s.right / ROUNDS,
    measures: s => ({ words: s.at, right: s.right, choices: s.rounds[0].options.length, repeats: s.repeats, meanAnswerMs: mean(s.times), readByAdult: Number(s.adult) }),
    View: RhymeView
};

function RhymeView({ state: s, act, replay }: ViewProps<State>) {
    const { i18n } = useTranslation();
    const calm = useCalm();
    const asked = useRef(-1);
    const language = s.language ?? languageOf(i18n.language);
    const t = i18n.getFixedT(language);
    const round = s.rounds[s.at];
    const words = WORDS[language][s.task];
    const text = round && `${t(`games.sounds.${s.task}`, { word: words[round.asked][0] })} ${round.options.map(o => words[o][1]).join(', ')}.`;
    const say = () => speak(text, language, () => act('heard', { by: 'device' }));
    useEffect(() => {
        if (replay || !text) return;
        if (s.language === null) act('language', { is: language });
        if (!calm) say();
        return hush;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- speak once per word
    }, [s.at]);
    if (!round) return null;
    return (
        <div lang={language} className="mx-auto max-w-2xl space-y-6 text-center">
            <button type="button" className="mx-auto flex min-h-14 items-center gap-3 rounded-2xl border-4 border-primary-700 bg-white px-6 text-lg font-semibold" onClick={() => {
                // In Calm Mode the first press starts the voice, so it is not a repeat
                act(calm && asked.current !== s.at ? 'say' : 'repeat', {});
                asked.current = s.at;
                if (!say()) act('heard', { by: 'adult' });
            }}><Volume2 aria-hidden /> {t('games.sayAgain')}</button>
            <p className="text-xl">{t(`games.sounds.${s.task}`, { word: words[round.asked][0] })}</p>
            <p data-asked={round.asked} className="text-5xl font-bold">{words[round.asked][0]}</p>
            <div className="flex flex-wrap justify-center gap-4">
                {round.options.map(o => (
                    <button key={`${s.at}-${o}`} type="button" data-word={o} {...press(e => act('tap', { word: o }, e))} className="min-h-24 min-w-32 rounded-2xl border-4 border-slate-400 bg-white px-5 text-3xl font-semibold">{words[o][1]}</button>
                ))}
            </div>
        </div>
    );
}
