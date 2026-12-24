import { Bird, Bike, Bone, CakeSlice, CloudRain, Dog, Droplets, Egg, Gift, HeartHandshake, House, Moon, PartyPopper, Search, Sprout, Sun, TreePine, Umbrella, type LucideIcon } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { randomFrom, type Game, type ViewProps } from './engine.ts';
import { useCalm } from '../calm.ts';
import { hush, languageOf, speak, type Language } from './speak.ts';

type Part = { icon: LucideIcon; en: string; hi: string };
/** Draft stories. A speech therapist and a Hindi reviewer should check them. */
export const STORIES: Part[][] = [
    [
        { icon: Dog, en: 'Moti the dog was hungry.', hi: 'मोती कुत्ता भूखा था।' }, { icon: Search, en: 'He looked everywhere for his bone.', hi: 'उसने अपनी हड्डी हर जगह ढूँढी।' },
        { icon: CloudRain, en: 'Then it began to rain.', hi: 'तभी बारिश होने लगी।' }, { icon: House, en: 'He ran back to his house.', hi: 'वह भागकर अपने घर आया।' },
        { icon: Bone, en: 'The bone was there all the time!', hi: 'हड्डी तो वहीं थी!' }, { icon: Moon, en: 'Moti ate it and went to sleep.', hi: 'मोती ने उसे खाया और सो गया।' }
    ],
    [
        { icon: Sprout, en: 'Rani planted a small seed.', hi: 'रानी ने एक छोटा बीज बोया।' }, { icon: Droplets, en: 'She gave it water every day.', hi: 'वह उसे रोज़ पानी देती थी।' },
        { icon: Sun, en: 'The sun kept it warm.', hi: 'सूरज ने उसे गर्मी दी।' }, { icon: TreePine, en: 'It grew into a tall tree.', hi: 'वह एक ऊँचा पेड़ बन गया।' },
        { icon: Bird, en: 'A bird made a nest in it.', hi: 'एक चिड़िया ने उसमें घोंसला बनाया।' }, { icon: Egg, en: 'Soon there were eggs in the nest.', hi: 'जल्दी ही घोंसले में अंडे थे।' }
    ],
    [
        { icon: Gift, en: 'It was Aman’s birthday.', hi: 'आज अमन का जन्मदिन था।' }, { icon: Bike, en: 'He got a new bicycle.', hi: 'उसे एक नई साइकिल मिली।' },
        { icon: Umbrella, en: 'His sister forgot her umbrella.', hi: 'उसकी बहन अपना छाता भूल गई।' }, { icon: HeartHandshake, en: 'Aman rode out and took it to her.', hi: 'अमन साइकिल से उसे छाता दे आया।' },
        { icon: PartyPopper, en: 'Friends came to the party.', hi: 'दोस्त पार्टी में आए।' }, { icon: CakeSlice, en: 'Everyone ate cake together.', hi: 'सबने मिलकर केक खाया।' }
    ]
];
/** Parts told, and whether the pictures stay while the child tells the story */
const LEVELS: [number, boolean][] = [[3, true], [4, true], [5, true], [6, true], [6, false]];
type State = { story: number; parts: number; pictures: boolean; at: number; tellFrom: number | null; told: number[]; ended: number | null; language: Language | null };

export const story: Game<State> = {
    key: 'story', version: 1, measureLevel: 3, moving: false,
    start(seed, level) {
        const [parts, pictures] = LEVELS[level - 1];
        return { story: Math.floor(randomFrom(seed)() * STORIES.length), parts, pictures, at: 0, tellFrom: null, told: [], ended: null, language: null };
    },
    apply(s, { t, type, data }) {
        if (s.ended !== null) return s;
        if (type === 'language') return { ...s, language: languageOf(String(data.is)) };
        if (type === 'next' && s.at < s.parts) return { ...s, at: s.at + 1, tellFrom: s.at + 1 === s.parts ? t : null };
        if (s.tellFrom === null) return s;
        const part = Number(data.part);
        if (type === 'told') return { ...s, told: s.told.includes(part) ? s.told.filter(x => x !== part) : [...s.told, part] };
        return type === 'end' ? { ...s, ended: t } : s;
    },
    next: () => null,
    done: s => s.ended !== null,
    success: s => s.told.length / s.parts,
    measures: s => ({
        storyParts: s.parts, partsTold: s.told.length, partsInOrder: s.told.filter((x, i) => i === 0 || x > s.told[i - 1]).length,
        tellingMs: s.ended === null ? null : s.ended - s.tellFrom!
    }),
    View: StoryView
};

function StoryView({ state: s, act, replay }: ViewProps<State>) {
    const { i18n } = useTranslation();
    const calm = useCalm();
    const language = s.language ?? languageOf(i18n.language);
    const t = i18n.getFixedT(language);
    const parts = STORIES[s.story].slice(0, s.parts);
    const part = parts[s.at];
    useEffect(() => {
        if (replay || !part) return;
        if (s.language === null) act('language', { is: language });
        if (!calm) speak(part[language], language);
        return hush;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- read each part once
    }, [s.at]);
    const button = 'min-h-14 rounded-2xl bg-primary-700 px-8 text-xl font-semibold text-white';
    if (part) {
        return (
            <div lang={language} className="mx-auto max-w-xl space-y-6 text-center">
                <part.icon aria-hidden className="mx-auto size-48 text-primary-800" strokeWidth={1.5} />
                <p className="text-3xl font-semibold">{part[language]}</p>
                <button type="button" className="mx-auto block min-h-14 rounded-2xl border-4 border-primary-700 bg-white px-6 text-lg font-semibold" onClick={e => { act('say', {}, e); speak(part[language], language); }}>{t('games.sayAgain')}</button>
                <button type="button" className={button} onClick={e => act('next', {}, e)}>{t(s.at + 1 === s.parts ? 'games.storyTell' : 'games.storyNext')}</button>
            </div>
        );
    }
    return (
        <div lang={language} className="mx-auto max-w-2xl space-y-6 text-center">
            <p className="text-3xl font-bold">{t('games.storyYourTurn')}</p>
            {s.pictures && <ul className="flex flex-wrap justify-center gap-3">{parts.map((p, i) => <li key={i} className="rounded-xl border-4 border-slate-300 bg-white p-3"><p.icon aria-hidden className="size-14 text-primary-800" /></li>)}</ul>}
            <div role="group" aria-label={t('games.storyAdult')} className="space-y-2 rounded-2xl border-2 border-slate-400 bg-white p-4 text-left">
                <p>{t('games.storyAdult')}</p>
                {parts.map((p, i) => (
                    <button key={i} type="button" aria-pressed={s.told.includes(i)} onClick={e => act('told', { part: i }, e)}
                        className={`block min-h-11 w-full rounded-lg border-2 px-3 py-2 text-left ${s.told.includes(i) ? 'border-green-800 bg-green-100 font-semibold' : 'border-slate-400'}`}>{s.told.includes(i) ? '✓ ' : ''}{p[language]}</button>
                ))}
            </div>
            <button type="button" className={button} onClick={e => act('end', {}, e)}>{t('games.storyDone')}</button>
        </div>
    );
}
