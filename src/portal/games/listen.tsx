import { Volume2 } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { mean, press, randomFrom, shuffled, type Game, type ViewProps } from './engine.ts';

export const COLORS = { red: '#b91c1c', blue: '#1d4ed8', green: '#15803d', yellow: '#eab308' };
export const SHAPES = ['circle', 'square', 'triangle', 'star'] as const;
type Color = keyof typeof COLORS;
export type Item = { color: Color; shape: typeof SHAPES[number] };
/** Pictures on the screen, and how many to touch in order */
const LEVELS = [[2, 1], [4, 1], [6, 1], [4, 2], [6, 3]];
const ROUNDS = 8;

type Round = { items: Item[]; targets: number[] };
type State = { rounds: Round[]; at: number; taps: number[]; right: number; repeats: number; since: number | null; times: number[]; adult: boolean };

export const listen: Game<State> = {
    key: 'listen', version: 1, measureLevel: 3, moving: false,
    start(seed, level) {
        const random = randomFrom(seed);
        const [count, length] = LEVELS[level - 1];
        const all = (Object.keys(COLORS) as Color[]).flatMap(color => SHAPES.map(shape => ({ color, shape })));
        const rounds = Array.from({ length: ROUNDS }, () => {
            const items = shuffled(all, random).slice(0, count);
            return { items, targets: shuffled(items.map((_, i) => i), random).slice(0, length) };
        });
        return { rounds, at: 0, taps: [], right: 0, repeats: 0, since: null, times: [], adult: false };
    },
    apply(s, { t, type, data }) {
        if (s.at >= ROUNDS) return s;
        // "heard" is when the instruction ends, so slow voices do not make a child look slow
        if (type === 'heard') return { ...s, since: t, adult: s.adult || data.by === 'adult' };
        if (type === 'repeat') return { ...s, repeats: s.repeats + 1 };
        if (type !== 'tap') return s;
        const { targets } = s.rounds[s.at];
        const taps = [...s.taps, Number(data.item)];
        if (taps.length < targets.length) return { ...s, taps };
        const right = taps.every((x, i) => x === targets[i]);
        return { ...s, at: s.at + 1, taps: [], since: null, right: s.right + Number(right), times: s.since === null ? s.times : [...s.times, Math.max(0, t - s.since)] };
    },
    next: () => null,
    done: s => s.at === ROUNDS,
    success: s => s.right / ROUNDS,
    measures: s => ({ instructions: s.at, right: s.right, thingsPerInstruction: s.rounds[0].targets.length, repeats: s.repeats, meanAnswerMs: mean(s.times), readByAdult: Number(s.adult) }),
    View: ListenView
};

function Shape({ color, shape }: Item) {
    const fill = COLORS[color];
    return (
        <svg viewBox="0 0 100 100" aria-hidden className="size-24">
            {shape === 'circle' ? <circle cx="50" cy="50" r="42" fill={fill} />
                : shape === 'square' ? <rect x="10" y="10" width="80" height="80" fill={fill} />
                    : shape === 'triangle' ? <polygon points="50,8 94,90 6,90" fill={fill} />
                        : <polygon points="50,5 61,38 96,38 68,59 79,93 50,72 21,93 32,59 4,38 39,38" fill={fill} />}
        </svg>
    );
}

function ListenView({ state: s, act, replay }: ViewProps<State>) {
    const { t, i18n } = useTranslation();
    const round = s.rounds[s.at];
    const name = (i: number) => {
        const { color, shape } = round.items[i];
        return t('games.thing', { color: t(`games.colors.${color}`), shape: t(`games.shapes.${shape}`) });
    };
    const text = round && t('games.touch', { things: round.targets.map(name).join(t('games.then')) });

    const say = (words: string) => {
        const language = i18n.language === 'hi' ? 'hi' : 'en';
        const speech = window.speechSynthesis;
        const voice = speech?.getVoices().find(v => v.lang.toLowerCase().startsWith(language));
        if (!voice) return false;
        speech.cancel();
        const line = new SpeechSynthesisUtterance(words);
        Object.assign(line, { voice, lang: voice.lang, rate: 0.85, onend: () => act('heard', { by: 'device' }) });
        speech.speak(line);
        return true;
    };
    useEffect(() => {
        if (!text || replay) return;
        say(text);
        return () => window.speechSynthesis?.cancel();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- speak once per instruction
    }, [s.at]);
    if (!round) return null;
    return (
        <div className="mx-auto max-w-2xl space-y-6 text-center">
            <button type="button" className="mx-auto flex min-h-14 items-center gap-3 rounded-2xl border-4 border-primary-700 bg-white px-6 text-lg font-semibold" onClick={() => {
                act('repeat', {});
                if (!say(text)) act('heard', { by: 'adult' });
            }}><Volume2 aria-hidden /> {t('games.sayAgain')}</button>
            <details className="text-left"><summary className="min-h-11 cursor-pointer py-2">{t('games.noSound')}</summary><p className="rounded-lg bg-white p-3" data-instruction={round.targets.join(',')}>{text}</p></details>
            <div className="flex flex-wrap justify-center gap-4">
                {round.items.map((item, i) => (
                    <button key={`${s.at}-${i}`} type="button" aria-label={name(i)} {...press(e => act('tap', { item: i }, e))}
                        className={`rounded-2xl border-4 bg-white p-4 ${s.taps.includes(i) ? 'border-primary-700' : 'border-slate-400'}`}><Shape {...item} /></button>
                ))}
            </div>
        </div>
    );
}
