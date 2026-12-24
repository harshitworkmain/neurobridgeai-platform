import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, Clock, Pencil, RotateCcw, SkipForward, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, type CheckIn } from '../api.ts';
import { useDraft } from '../draft.ts';
import { useMe } from '../session.tsx';
import { Back, Button, ButtonLink, Emergency, Notice, Problem, Steps, useProblem, useStepHeading, Waiting, Words } from '../ui.tsx';
import { Advice, useChild } from './Child.tsx';

type Answer = 'yes' | 'no' | null;
type Instrument = { questions: { id: string; domain: string; text: { en: string; hi: string } }[] };
/** `at` is -1 before the first question. The visit's id is made once, so sending again after a lost connection cannot save it twice. */
type Draft = { visitId: string; answers: Record<string, Answer>; at: number };
const fresh = (): Draft => ({ visitId: crypto.randomUUID(), answers: {}, at: -1 });

export function CheckInPage() {
    const id = useParams().childId!;
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const me = useMe();
    const child = useChild(id);
    const instrument = useQuery({ queryKey: ['demo-10'], queryFn: () => get<Instrument>('/instruments/demo-10') });
    const { value: d, set, ready, drop } = useDraft(`questions:${me.data!.account!.id}:${id}`, fresh);
    const save = useMutation({
        mutationFn: () => post<{ advice: CheckIn['advice'] }>(`/children/${id}/assessments`, {
            id: d.visitId, packKey: 'autism', camera: null, appVersion: 'portal-1', answers: Object.fromEntries(Object.entries(d.answers).filter(([, a]) => a))
        }),
        onSuccess: () => { drop(); return cache.invalidateQueries({ queryKey: ['child', id] }); }
    });
    const heading = useStepHeading(save.data ? 'done' : d.at);

    if (!child.data || !instrument.data || !ready) return <div className="p-6"><Waiting error={child.error ?? instrument.error} retry={() => { void child.refetch(); void instrument.refetch(); }} /></div>;
    const { name } = child.data;
    const { questions } = instrument.data;
    const go = (at: number) => set(old => ({ ...old, at }));
    const wording = (q: Instrument['questions'][number]) => q.text[i18n.language === 'hi' ? 'hi' : 'en'];
    const answered = Object.keys(d.answers).length;
    const big = 'text-4xl font-bold outline-none!';
    const page = (children: React.ReactNode, leave = true) => (
        <div className="mx-auto max-w-2xl space-y-7 px-5 py-6 sm:py-10">{leave && <Back to={`/app/children/${id}`}>{t('app.leave')}</Back>}{children}</div>
    );

    if (save.data) {
        return page(<>
            <span className="grow grid size-20 place-items-center rounded-full bg-primary-700 text-white"><Check aria-hidden className="size-10" /></span>
            <h1 {...heading} className={big}>{t('checkIn.done')}</h1>
            <Advice level={save.data.advice} />
            <Notice tone="warning">{t('checkIn.notValidated')}</Notice>
            {save.data.advice !== 'routine' && <section className="lift space-y-3 rounded-3xl bg-white p-6"><h2 className="text-2xl font-bold">{t('checkIn.nextTitle')}</h2><ul className="list-disc space-y-2 pl-5">{(t('checkIn.nextSteps', { returnObjects: true }) as string[]).map(x => <li key={x}>{x}</li>)}</ul></section>}
            <ButtonLink to={`/app/children/${id}`}>{t('checkIn.toChild', { name })}</ButtonLink>
        </>, false);
    }
    if (d.at < 0) {
        return page(<>
            <Emergency />
            <h1 {...heading} className="text-4xl font-bold outline-none! sm:text-5xl"><Words text={t('checkIn.title', { name })} /></h1>
            <ul className="lift space-y-4 rounded-3xl bg-white p-6">
                {([[Clock, 'checkIn.about1'], [SkipForward, 'checkIn.about2'], [Pencil, 'checkIn.about3']] as const).map(([Icon, key]) => (
                    <li key={key} className="flex items-center gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-sun-100 text-sun-900"><Icon aria-hidden className="size-5" /></span>{t(key)}</li>
                ))}
            </ul>
            <Notice tone="warning">{t('checkIn.notValidated')}</Notice>
            <div className="flex flex-wrap gap-3">
                <Button className="min-w-48" onClick={() => go(Math.min(answered, questions.length))}>{t(answered ? 'checkIn.carryOn' : 'checkIn.begin')}<ArrowRight aria-hidden className="size-5" /></Button>
                {answered > 0 && <Button look="quiet" onClick={() => set(fresh())}><RotateCcw aria-hidden className="size-5" />{t('checkIn.startOver')}</Button>}
            </div>
        </>);
    }
    if (d.at >= questions.length) {
        return page(<>
            <h1 {...heading} className={big}>{t('checkIn.reviewTitle')}</h1>
            <p>{t('checkIn.reviewText')}</p>
            <ol className="lift divide-y divide-slate-200 rounded-3xl bg-white px-5">
                {questions.map((q, i) => {
                    const answer = d.answers[q.id];
                    const Icon = answer === 'yes' ? Check : answer === 'no' ? X : SkipForward;
                    return (
                        <li key={q.id} className="flex items-center gap-4 py-4">
                            <span className="min-w-0 flex-1">{wording(q)} <strong className="mt-1 flex items-center gap-1.5"><Icon aria-hidden className="size-5" />{t(answer ? `checkIn.${answer}` : 'checkIn.skipped')}</strong></span>
                            <Button look="quiet" className="px-3! text-primary-700!" aria-label={`${t('checkIn.change')}: ${wording(q)}`} onClick={() => go(i)}>{t('checkIn.change')}</Button>
                        </li>
                    );
                })}
            </ol>
            <Problem>{save.error && problem(save.error)}</Problem>
            <Button disabled={save.isPending} onClick={() => save.mutate()}>{t(save.isPending ? 'checkIn.saving' : 'checkIn.finish')}</Button>
        </>);
    }
    const question = questions[d.at];
    const choose = (answer: Answer) => set(old => {
        const answers = { ...old.answers, [question.id]: answer };
        // After changing one answer, go straight back to the list
        return { ...old, answers, at: questions.every(q => q.id in answers) ? questions.length : old.at + 1 };
    });
    const chosen = d.answers[question.id];
    const about = t(`checkIn.areas.${question.domain as 'communication'}`, { returnObjects: true }) as string[];
    return page(<>
        <div className="space-y-3">
            <Steps at={d.at} total={questions.length} />
            <p className="text-slate-600">{t('checkIn.progress', { n: d.at + 1, total: questions.length })}</p>
        </div>
        <div key={d.at} className="slide space-y-3">
            <p className="font-semibold text-primary-700">{about[0]} <span className="font-normal text-slate-600">({about[1]})</span></p>
            <h1 {...heading} className={`${big} min-h-[4.6em] sm:min-h-[3.5em]`}>{wording(question)}</h1>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
            {(['yes', 'no'] as const).map(a => {
                const Icon = a === 'yes' ? Check : X;
                return (
                    <button key={a} type="button" aria-pressed={chosen === a} onClick={() => choose(a)}
                        className={`press lift flex min-h-20 items-center gap-4 rounded-3xl px-6 text-2xl font-bold ${chosen === a ? 'bg-primary-700 text-white' : 'bg-white hover:bg-primary-50'}`}>
                        <span className={`grid size-11 place-items-center rounded-full ${chosen === a ? 'bg-white text-primary-800' : 'bg-primary-100 text-primary-800'}`}><Icon aria-hidden className="size-6" /></span>{t(`checkIn.${a}`)}
                    </button>
                );
            })}
        </div>
        <div className="flex flex-wrap justify-between gap-3">
            <Button look="secondary" onClick={() => go(d.at - 1)}>{t('app.back')}</Button>
            <Button look="quiet" onClick={() => choose(null)}>{t('checkIn.skip')}</Button>
        </div>
        <p className="text-sm text-slate-600">{t('checkIn.kept')} {t('checkIn.emergency')}</p>
    </>);
}
