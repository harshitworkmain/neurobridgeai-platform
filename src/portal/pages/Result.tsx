import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Flag, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, type CheckIn, type Instrument } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { Button, Chip, Notice, Problem, Section, Select, TextArea, Title, useProblem, Waiting } from '../ui.tsx';
import { Advice, ChildTop, useChild } from './Child.tsx';

/** What was answered, how the result came from it, and what a professional said about it. */
export function ResultPage() {
    const { childId: id, visitId } = useParams() as { childId: string; visitId: string };
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const child = useChild(id);
    const checkIns = useQuery({ queryKey: ['child', id, 'check-ins'], queryFn: () => get<CheckIn[]>(`/children/${id}/assessments`) });
    const instrument = useQuery({ queryKey: ['demo-10'], queryFn: () => get<Instrument>('/instruments/demo-10') });
    const result = checkIns.data?.find(c => c.id === visitId);
    const sign = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/results/${result!.resultId}/reviews`, body), onSuccess: () => cache.invalidateQueries({ queryKey: ['child', id] }) });
    if (!child.data || !checkIns.data || !instrument.data) return <Waiting error={child.error ?? checkIns.error ?? instrument.error} retry={() => { void checkIns.refetch(); void instrument.refetch(); }} />;
    if (!result) return <div className="space-y-6"><ChildTop child={child.data} /><Problem>{t('error.missing')}</Problem></div>;
    const { questions } = instrument.data;
    const concerns = questions.filter(q => result.answers[q.id] === q.concernIf).length;
    const given = questions.filter(q => result.answers[q.id]).length;
    return (
        <div className="space-y-6">
            <ChildTop child={child.data} />
            <Title>{t('results.title', { date: formatDate(result.createdAt) })}</Title>
            <Advice level={result.advice} />
            <Notice tone="warning">{t('checkIn.notValidated')}</Notice>
            <Section title={t('results.reviews')} icon={UserCheck}>
                {result.reviews.length === 0 && <p>{t('results.none')}</p>}
                <ul className="space-y-3">
                    {result.reviews.map(r => (
                        <li key={r.id} className="space-y-1 rounded-2xl bg-slate-50 p-4">
                            <Chip tone={r.verdict === 'agree' ? 'good' : 'sun'}>{t(`results.verdicts.${r.verdict}`)}</Chip>
                            {r.note && <p className="whitespace-pre-line">{r.note}</p>}
                            <p className="text-sm text-slate-700">{[r.by, formatDate(r.at)].filter(Boolean).join(', ')}</p>
                        </li>
                    ))}
                </ul>
                {!child.data.mine && (
                    <form className="space-y-4 border-t border-slate-200 pt-5" onSubmit={e => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        sign.mutate(Object.fromEntries(new FormData(form)), { onSuccess: () => form.reset() });
                    }}>
                        <Problem>{sign.error && problem(sign.error)}</Problem>
                        <Select label={t('results.verdict')} name="verdict" required defaultValue="" options={{ '': t('app.choose'), ...t('results.choices', { returnObjects: true }) }} />
                        <TextArea label={t('results.note')} hint={t('results.noteHint')} name="note" rows={3} maxLength={2000} />
                        <Button type="submit" disabled={sign.isPending}>{t('results.sign')}</Button>
                    </form>
                )}
            </Section>
            <Section title={t('results.why')} icon={ClipboardList}>
                <p>{t('results.count', { n: concerns, total: given })} {t('results.rule')}</p>
                <ul className="divide-y divide-slate-200">
                    {questions.map(q => {
                        const answer = result.answers[q.id];
                        return (
                            <li key={q.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
                                <span className="min-w-0 flex-1 basis-64">{q.text[i18n.language === 'hi' ? 'hi' : 'en']}</span>
                                <span className="flex items-center gap-2">{answer === q.concernIf && <Chip tone="sun" icon={Flag}>{t('results.concern')}</Chip>}<strong>{answer ? t(`checkIn.${answer}`) : t('checkIn.skipped')}</strong></span>
                            </li>
                        );
                    })}
                </ul>
                <p className="text-sm text-slate-600">{t('results.versions', { by: result.answeredBy ?? '—', questions: `${result.instrument} v${result.instrumentVersion}`, rules: `v${result.scorerVersion}` })}</p>
            </Section>
        </div>
    );
}
