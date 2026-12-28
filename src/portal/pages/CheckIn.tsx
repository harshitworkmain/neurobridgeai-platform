import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Camera, Check, Clock, ListChecks, Mic, Pencil, RotateCcw, SkipForward, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, type CheckIn } from '../api.ts';
import { useDraft } from '../draft.ts';
import { canFollowEyes } from '../gaze.ts';
import { useInstruments } from '../Ideas.tsx';
import { CAMERA_GAMES, SCALE, setFor, SPOKEN, type Answer, type Question, type SetKey, type Spoken } from '../screening.ts';
import { useMe } from '../session.tsx';
import { Back, Button, ButtonLink, Chip, Emergency, Notice, Problem, Select, Steps, useProblem, useStepHeading, Waiting, Words } from '../ui.tsx';
import { Advice, useChild, useConsents } from './Child.tsx';
import type { SavedRound } from './Games.tsx';
import type { Speech } from './Speech.tsx';

/**
 * `at` is -1 on the page with the three parts. The visit's id is made once, so sending again after a lost connection cannot save it twice.
 * What was played or recorded since `startedAt` belongs to this screening. `set` is fixed at the first statement, so a birthday changes nothing.
 */
type Draft = {
    visitId: string; startedAt: number; set: SetKey | null; answers: Record<string, Answer | null>; at: number;
    /** The list of pictures, and the server's time when it was opened */
    speech: { id: string; at: string; language: Spoken } | null;
};
const fresh = (): Draft => ({ visitId: crypto.randomUUID(), startedAt: Date.now(), set: null, answers: {}, at: -1, speech: null });

export function CheckInPage() {
    const id = useParams().childId!;
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const navigate = useNavigate();
    const me = useMe();
    const child = useChild(id);
    const consents = useConsents(id);
    const instruments = useInstruments();
    const rounds = useQuery({ queryKey: ['child', id, 'games'], queryFn: () => get<SavedRound[]>(`/children/${id}/games`) });
    const speech = useQuery({ queryKey: ['child', id, 'speech'], queryFn: () => get<Speech>(`/children/${id}/speech`) });
    const { value: d, set, ready, drop } = useDraft(`questions:${me.data!.account!.id}:${id}`, fresh);

    const played = (rounds.data ?? []).filter(r => (CAMERA_GAMES as readonly string[]).includes(r.gameKey) && r.mode === 'measure' && r.endReason === 'finished' && Date.parse(r.startedAt) >= d.startedAt);
    // Newest first, so the first of a word is the one that counts
    const said = (speech.data?.recordings ?? []).filter((r, i, all) => r.targetId === d.speech?.id && Date.parse(r.createdAt) >= Date.parse(d.speech.at)
        && all.findIndex(x => x.targetId === r.targetId && x.item === r.item) === i);

    const save = useMutation({
        mutationFn: (key: SetKey) => post<{ advice: CheckIn['advice'] }>(`/children/${id}/assessments`, {
            id: d.visitId, packKey: 'autism', instrument: key, appVersion: 'portal-2', answers: Object.fromEntries(Object.entries(d.answers).filter(([, a]) => a)),
            parts: { rounds: played.slice(0, 10).map(r => r.id), recordings: said.map(r => r.id) }
        }),
        onSuccess: () => { drop(); return cache.invalidateQueries({ queryKey: ['child', id] }); }
    });
    const speak = useMutation({
        mutationFn: async (language: Spoken) => {
            const list = await post<{ id: string; at: string }>(`/children/${id}/speech/screening`, { language });
            await cache.invalidateQueries({ queryKey: ['child', id, 'speech'] });
            return { ...list, language };
        },
        onSuccess: list => {
            set(old => ({ ...old, speech: old.speech?.id === list.id ? old.speech : list }));
            // On with the first picture that was not named yet
            const next = d.speech?.id === list.id ? SPOKEN[list.language].findIndex(word => !said.some(r => r.item === word)) : 0;
            void navigate(`/app/children/${id}/speech/practise/${list.id}?from=screening&start=${Math.max(0, next)}`);
        }
    });
    const heading = useStepHeading(save.data ? 'done' : d.at);

    const needed = [child, consents, instruments, rounds, speech];
    if (!child.data || !consents.data || !instruments.data || !rounds.data || !speech.data || !ready) {
        return <div className="p-6"><Waiting error={needed.find(q => q.error)?.error} retry={() => needed.forEach(q => q.error && q.refetch())} /></div>;
    }
    const { name, mine, birthMonth, homeLanguages } = child.data;
    const key = d.set ?? setFor(birthMonth);
    const go = (at: number) => set(old => ({ ...old, at, set: old.set ?? key }));
    const wording = (q: Question) => q.text[i18n.language === 'hi' ? 'hi' : 'en'];
    const big = 'text-4xl font-bold outline-none!';
    const page = (children: ReactNode, leave = true) => (
        <div className="mx-auto max-w-2xl space-y-7 px-5 py-6 sm:py-10">{leave && <Back to={`/app/children/${id}`}>{t('app.leave')}</Back>}{children}</div>
    );

    if (save.data) {
        return page(<>
            <span className="grow grid size-20 place-items-center rounded-full bg-primary-700 text-white"><Check aria-hidden className="size-10" /></span>
            <h1 {...heading} className={big}>{t('checkIn.done')}</h1>
            <Advice level={save.data.advice} />
            {played.length + said.length > 0 && <p>{t('screening.kept')}</p>}
            <Notice tone="warning">{t('checkIn.notValidated')}</Notice>
            {save.data.advice !== 'routine' && <section className="lift space-y-3 rounded-3xl bg-white p-6"><h2 className="text-2xl font-bold">{t('checkIn.nextTitle')}</h2><ul className="list-disc space-y-2 pl-5">{(t('checkIn.nextSteps', { returnObjects: true }) as string[]).map(x => <li key={x}>{x}</li>)}</ul></section>}
            <div className="flex flex-wrap gap-3">
                <ButtonLink to={`/app/children/${id}/results/${d.visitId}`}>{t('results.open')}</ButtonLink>
                <ButtonLink look="secondary" to={`/app/children/${id}`}>{t('checkIn.toChild', { name })}</ButtonLink>
            </div>
        </>, false);
    }
    if (!key) {
        return page(<>
            <Emergency />
            <h1 {...heading} className={big}>{t('checkIn.title', { name })}</h1>
            <Notice>{t('screening.age')}</Notice>
        </>);
    }
    const { questions } = instruments.data[key];
    const seen = questions.filter(q => q.id in d.answers).length, given = questions.filter(q => d.answers[q.id]).length;

    if (d.at < 0) {
        const allowed = (purpose: string) => consents.data.find(c => c.purpose === purpose);
        const camera = allowed('camera'), voice = allowed('voice')?.granted;
        const ask = <p>{t(mine ? 'screening.needsConsent' : 'screening.waitingConsent')} {mine && <Link className="font-semibold underline" to={`/app/children/${id}/sharing`}>{t('child.toConsent')}</Link>}</p>;
        const games = CAMERA_GAMES.filter(g => g === 'moves' || (canFollowEyes() && camera?.eyes));
        const first: Spoken = d.speech?.language ?? (homeLanguages.includes('hi') && !homeLanguages.includes('en') ? 'hi' : 'en');
        const words = SPOKEN[d.speech?.language ?? first].length;
        const part = (n: number, Icon: LucideIcon, kind: 'questions' | 'camera' | 'speech', state: 'new' | 'begun' | 'done', body: ReactNode) => (
            <li className="lift space-y-4 rounded-3xl bg-white p-6" data-part={kind} data-state={state}>
                <div className="flex flex-wrap items-center gap-4">
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-sun-100 text-sun-900"><Icon aria-hidden className="size-6" /></span>
                    <h2 className="min-w-0 flex-1 text-2xl font-bold">{n}. {t(`screening.parts.${kind}`)}</h2>
                    <Chip tone={state === 'done' ? 'good' : state === 'begun' ? 'sun' : 'plain'} icon={state === 'done' ? Check : undefined}>{t(`screening.states.${state}`)}</Chip>
                </div>
                {body}
            </li>
        );
        return page(<>
            <Emergency />
            <h1 {...heading} className="text-4xl font-bold outline-none! sm:text-5xl"><Words text={t('checkIn.title', { name })} /></h1>
            <p className="text-lg">{t('screening.intro')}</p>
            <Notice tone="warning">{t('checkIn.notValidated')}</Notice>
            <ol className="space-y-4">
                {part(1, ListChecks, 'questions', seen === questions.length ? 'done' : seen ? 'begun' : 'new', <>
                    <ul className="space-y-2">
                        {([[Clock, t('checkIn.about1', { n: questions.length })], [SkipForward, t('checkIn.about2')], [Pencil, t('checkIn.about3')]] as const).map(([Icon, text]) => (
                            <li key={text} className="flex items-center gap-3"><Icon aria-hidden className="size-5 shrink-0 text-primary-700" />{text}</li>
                        ))}
                    </ul>
                    <Button look={seen === questions.length ? 'secondary' : 'primary'} onClick={() => go(seen === questions.length ? seen : questions.findIndex(q => !(q.id in d.answers)))}>
                        {t(seen === questions.length ? 'checkIn.reviewTitle' : seen ? 'checkIn.carryOn' : 'checkIn.begin')}<ArrowRight aria-hidden className="size-5" />
                    </Button>
                </>)}
                {part(2, Camera, 'camera', games.every(g => played.some(r => r.gameKey === g)) ? 'done' : played.length ? 'begun' : 'new', <>
                    <p>{t('screening.cameraText')}</p>
                    {!camera?.granted ? ask : (
                        <div className="flex flex-wrap gap-3">
                            {games.map(g => {
                                const done = played.some(r => r.gameKey === g);
                                return <ButtonLink key={g} look={done ? 'secondary' : 'primary'} to={`/app/children/${id}/games/play/${g}/measure?from=screening`}>{done && <Check aria-hidden className="size-5" />}{t(`screening.${g}`)}</ButtonLink>;
                            })}
                        </div>
                    )}
                    {camera?.granted && games.length < CAMERA_GAMES.length && <p className="text-sm text-slate-600">{t('screening.eyesComputer')}</p>}
                </>)}
                {part(3, Mic, 'speech', said.length >= words ? 'done' : said.length ? 'begun' : 'new', <>
                    <p>{t('screening.speechText')}</p>
                    {!voice ? ask : (
                        <form className="space-y-4" onSubmit={e => { e.preventDefault(); speak.mutate(new FormData(e.currentTarget).get('language') as Spoken); }}>
                            <Problem>{speak.error && problem(speak.error)}</Problem>
                            <Select label={t('screening.language')} name="language" defaultValue={first} options={{ en: 'English', hi: 'हिन्दी' }} />
                            {said.length > 0 && <p>{t('screening.saidCount', { n: said.length, total: words })}</p>}
                            <Button type="submit" look={said.length >= words ? 'secondary' : 'primary'} disabled={speak.isPending}>{t(said.length >= words ? 'screening.speechAgain' : said.length ? 'checkIn.carryOn' : 'screening.speechStart')}</Button>
                        </form>
                    )}
                </>)}
            </ol>
            <section className="space-y-3">
                <Problem>{save.error && problem(save.error)}</Problem>
                <p id="finish-text">{t(given ? 'screening.finishText' : 'screening.finishFirst')}</p>
                <div className="flex flex-wrap gap-3">
                    <Button disabled={!given || save.isPending} aria-describedby="finish-text" onClick={() => save.mutate(key)}>{t(save.isPending ? 'checkIn.saving' : 'checkIn.finish')}</Button>
                    {(seen > 0 || played.length > 0 || said.length > 0) && <Button look="quiet" onClick={() => set(fresh())}><RotateCcw aria-hidden className="size-5" />{t('checkIn.startOver')}</Button>}
                </div>
            </section>
        </>);
    }
    if (d.at >= questions.length) {
        return page(<>
            <h1 {...heading} className={big}>{t('checkIn.reviewTitle')}</h1>
            <p>{t('checkIn.reviewText')}</p>
            <Button onClick={() => go(-1)}>{t('screening.toParts')}<ArrowRight aria-hidden className="size-5" /></Button>
            <ol className="lift divide-y divide-slate-200 rounded-3xl bg-white px-5">
                {questions.map((q, i) => (
                    <li key={q.id} className="flex items-center gap-4 py-4">
                        <span className="min-w-0 flex-1">{wording(q)} <strong className="mt-1 block">{t(d.answers[q.id] ? `checkIn.answers.${d.answers[q.id]!}` : 'checkIn.skipped')}</strong></span>
                        <Button look="quiet" className="px-3! text-primary-700!" aria-label={`${t('checkIn.change')}: ${wording(q)}`} onClick={() => go(i)}>{t('checkIn.change')}</Button>
                    </li>
                ))}
            </ol>
            <Button onClick={() => go(-1)}>{t('screening.toParts')}<ArrowRight aria-hidden className="size-5" /></Button>
        </>);
    }
    const question = questions[d.at];
    const choose = (answer: Answer | null) => set(old => {
        const answers = { ...old.answers, [question.id]: answer };
        // After changing one answer, go straight back to the list
        return { ...old, answers, at: questions.every(q => q.id in answers) ? questions.length : old.at + 1 };
    });
    const chosen = d.answers[question.id];
    return page(<>
        <div className="space-y-3">
            <Steps at={d.at} total={questions.length} />
            <p className="text-slate-600">{t('checkIn.progress', { n: d.at + 1, total: questions.length })}</p>
        </div>
        <div key={d.at} className="slide space-y-3">
            <p className="font-semibold text-primary-700">{t(`screening.areas.${question.domain!}`)}</p>
            <h1 {...heading} className="min-h-[5.2em] text-3xl font-bold outline-none! sm:min-h-[3.9em]">{wording(question)}</h1>
        </div>
        <div role="group" aria-label={t('screening.scale')} className="grid gap-2.5">
            {SCALE.map(a => (
                <button key={a} type="button" aria-pressed={chosen === a} onClick={() => choose(a)}
                    className={`press lift flex min-h-14 items-center gap-4 rounded-2xl px-5 text-left text-xl font-bold ${chosen === a ? 'bg-primary-700 text-white' : 'bg-white hover:bg-primary-50'}`}>
                    <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${chosen === a ? 'border-white bg-white text-primary-800' : 'border-slate-500'}`}>{chosen === a && <Check className="size-5" />}</span>{t(`checkIn.answers.${a}`)}
                </button>
            ))}
        </div>
        <div className="flex flex-wrap justify-between gap-3">
            <Button look="secondary" onClick={() => go(d.at - 1)}>{t('app.back')}</Button>
            <Button look="quiet" onClick={() => choose(null)}>{t('checkIn.skip')}</Button>
        </div>
        <p className="text-sm text-slate-600">{t('checkIn.kept')} {t('checkIn.emergency')}</p>
    </>);
}
