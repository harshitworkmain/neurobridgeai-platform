import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, type CheckIn } from '../api.ts';
import { Button, ButtonLink, Notice, Problem, Title, useProblem, Waiting } from '../ui.tsx';
import { Advice, useChild } from './Child.tsx';

type Answer = 'yes' | 'no' | null;
type Instrument = { questions: { id: string; text: { en: string; hi: string } }[] };

export function CheckInPage() {
    const id = useParams().childId!;
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const child = useChild(id);
    const instrument = useQuery({ queryKey: ['demo-10'], queryFn: () => get<Instrument>('/instruments/demo-10') });
    // Made once, so sending again after a lost connection cannot save the same visit twice
    const [visitId] = useState(() => crypto.randomUUID());
    const [answers, setAnswers] = useState<Record<string, Answer>>({});
    const [at, setAt] = useState(0);
    const heading = useRef<HTMLHeadingElement>(null);
    const save = useMutation({
        mutationFn: () => post<{ advice: CheckIn['advice'] }>(`/children/${id}/assessments`, {
            id: visitId, packKey: 'autism', camera: null, appVersion: 'portal-1', answers: Object.fromEntries(Object.entries(answers).filter(([, a]) => a))
        }),
        onSuccess: () => cache.invalidateQueries({ queryKey: ['child', id] })
    });
    useEffect(() => { heading.current?.focus(); }, [at, save.data]);

    if (!child.data || !instrument.data) return <Waiting error={child.error ?? instrument.error} />;
    const { name } = child.data;
    const { questions } = instrument.data;
    const wording = (q: Instrument['questions'][number]) => q.text[i18n.language === 'hi' ? 'hi' : 'en'];
    const headingProps = { ref: heading, tabIndex: -1, className: 'text-2xl font-bold outline-none' };

    if (save.data) {
        return (
            <div className="space-y-5">
                <h1 {...headingProps}>{t('checkIn.done')}</h1>
                <Advice level={save.data.advice} />
                <Notice tone="warning">{t('checkIn.notValidated')}</Notice>
                <ButtonLink to={`/app/children/${id}`}>{t('checkIn.toChild', { name })}</ButtonLink>
            </div>
        );
    }
    if (at >= questions.length) {
        return (
            <div className="space-y-5">
                <h1 {...headingProps}>{t('checkIn.reviewTitle')}</h1>
                <ol className="divide-y divide-slate-300 rounded-xl border border-slate-300 bg-white">
                    {questions.map((q, i) => (
                        <li key={q.id} className="flex items-center justify-between gap-4 p-4">
                            <span>{wording(q)} <strong className="block">{t(answers[q.id] ? `checkIn.${answers[q.id]!}` : 'checkIn.skipped')}</strong></span>
                            <Button look="secondary" aria-label={`${t('checkIn.change')}: ${wording(q)}`} onClick={() => setAt(i)}>{t('checkIn.change')}</Button>
                        </li>
                    ))}
                </ol>
                <Problem>{save.error && problem(save.error)}</Problem>
                <Button disabled={save.isPending} onClick={() => save.mutate()}>{t('checkIn.finish')}</Button>
            </div>
        );
    }
    const question = questions[at];
    const choose = (answer: Answer) => {
        const next = { ...answers, [question.id]: answer };
        setAnswers(next);
        // After changing one answer, go straight back to the list
        setAt(questions.every(q => q.id in next) ? questions.length : at + 1);
    };
    return (
        <div className="max-w-xl space-y-6">
            <Title>{t('checkIn.title', { name })}</Title>
            {at === 0 && <Notice tone="warning">{t('checkIn.notValidated')}</Notice>}
            <div>
                <p id="progress" className="mb-2 text-slate-600">{t('checkIn.progress', { n: at + 1, total: questions.length })}</p>
                <progress aria-labelledby="progress" className="h-2 w-full accent-primary-700" value={at} max={questions.length} />
            </div>
            <h2 {...headingProps}>{wording(question)}</h2>
            <div className="grid grid-cols-2 gap-3">
                <Button className="min-h-16 text-lg" onClick={() => choose('yes')}>{t('checkIn.yes')}</Button>
                <Button className="min-h-16 text-lg" onClick={() => choose('no')}>{t('checkIn.no')}</Button>
            </div>
            <div className="flex gap-3">
                {at > 0 && <Button look="secondary" onClick={() => setAt(at - 1)}>{t('app.back')}</Button>}
                <Button look="secondary" onClick={() => choose(null)}>{t('checkIn.skip')}</Button>
            </div>
        </div>
    );
}
