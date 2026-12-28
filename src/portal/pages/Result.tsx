import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Camera, ClipboardList, Flag, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, type CheckIn } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { questionsOf, useCheckIns, useInstruments } from '../Ideas.tsx';
import { countConcerns, DOMAINS, pointsOf, type Question } from '../screening.ts';
import { Button, ButtonLink, Chip, Notice, Problem, Section, Select, TextArea, Title, useProblem, Waiting } from '../ui.tsx';
import { Advice, ChildTop, useChild } from './Child.tsx';
import { useModelNotes, useNoteLine } from './Models.tsx';
import type { SavedRound } from './Games.tsx';
import type { Speech } from './Speech.tsx';

/** What was answered, how the result came from it, and what a professional said about it. */
export function ResultPage() {
    const { childId: id, visitId } = useParams() as { childId: string; visitId: string };
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const child = useChild(id);
    const checkIns = useCheckIns(id);
    const instruments = useInstruments();
    const result = checkIns.data?.find(c => c.id === visitId);
    const sign = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/results/${result!.resultId}/reviews`, body), onSuccess: () => cache.invalidateQueries({ queryKey: ['child', id] }) });
    if (!child.data || !checkIns.data || !instruments.data) return <Waiting error={child.error ?? checkIns.error ?? instruments.error} retry={() => { void checkIns.refetch(); void instruments.refetch(); }} />;
    if (!result) return <div className="space-y-6"><ChildTop child={child.data} /><Problem>{t('error.missing')}</Problem></div>;
    const questions = questionsOf(instruments.data, result);
    const concerns = countConcerns(questions, result.answers);
    const given = questions.filter(q => result.answers[q.id]).length;
    const list = (some: Question[]) => (
        <ul className="divide-y divide-slate-200">
            {some.map(q => {
                const answer = result.answers[q.id];
                return (
                    <li key={q.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
                        <span className="min-w-0 flex-1 basis-64">{q.text[i18n.language === 'hi' ? 'hi' : 'en']}</span>
                        <span className="flex items-center gap-2">{pointsOf(q, answer) > 0 && <Chip tone="sun" icon={Flag}>{t('results.concern')}</Chip>}<strong>{t(answer ? `checkIn.answers.${answer}` : 'checkIn.skipped')}</strong></span>
                    </li>
                );
            })}
        </ul>
    );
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
            {result.parts && <OtherParts childId={id} mine={child.data.mine} parts={result.parts} />}
            <Section title={t('results.why')} icon={ClipboardList}>
                <p>{t('results.count', { n: concerns, total: given })} {t(result.areas ? 'results.rule' : 'results.ruleEarlier')}</p>
                {result.areas ? DOMAINS.map(domain => {
                    const area = result.areas![domain];
                    return area && (
                        <div key={domain} className="space-y-1 pt-3" data-area={domain} data-concern={area.concern}>
                            <h3 className="flex flex-wrap items-center gap-2 text-xl font-bold">{t(`screening.areas.${domain}`)}
                                <Chip tone={area.concern === 'much' ? 'sun' : 'plain'}>{t(`screening.concerns.${area.answered || area.points ? area.concern : 'open'}`)}</Chip></h3>
                            {list(questions.filter(q => q.domain === domain))}
                        </div>
                    );
                }) : list(questions)}
                <p className="text-sm text-slate-600">{t('results.versions', { by: result.answeredBy ?? '—', questions: `${result.instrument} v${result.instrumentVersion}`, rules: `v${result.scorerVersion}` })}</p>
            </Section>
        </div>
    );
}

/** What was played before the camera and said aloud for this screening. It never changes the advice, and only professionals see what the models noticed. */
function OtherParts({ childId, mine, parts }: { childId: string; mine: boolean; parts: NonNullable<CheckIn['parts']> }) {
    const { t } = useTranslation();
    const rounds = useQuery({ queryKey: ['child', childId, 'games'], queryFn: () => get<SavedRound[]>(`/children/${childId}/games`) });
    const speech = useQuery({ queryKey: ['child', childId, 'speech'], queryFn: () => get<Speech>(`/children/${childId}/speech`) });
    const notes = useModelNotes(childId, !mine);
    const line = useNoteLine();
    const played = (rounds.data ?? []).filter(r => parts.rounds.includes(r.id)), said = (speech.data?.recordings ?? []).filter(r => parts.recordings.includes(r.id));
    const found = (notes.data?.heads ?? []).flatMap(h => h.notes.filter(n => n.state !== 'no_answer' && (parts.rounds.includes(n.sourceId) || parts.recordings.includes(n.sourceId))));
    return (
        <Section title={t('screening.others')} icon={Camera}>
            <p>{t('screening.othersText')}</p>
            <ul className="divide-y divide-slate-200">
                {played.map(r => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><strong>{t(`screening.${r.gameKey as 'moves'}`)}</strong>
                        <ButtonLink look="secondary" to={`/app/children/${childId}/games/rounds/${r.id}`} aria-label={`${t('games.watch')}: ${t(`screening.${r.gameKey as 'moves'}`)}`}>{t('games.watch')}</ButtonLink></li>
                ))}
                {said.length > 0 && (
                    <li className="flex flex-wrap items-center justify-between gap-3 py-3"><strong>{t('screening.said', { list: said.map(r => r.item).reverse().join(', ') })}</strong>
                        <ButtonLink look="secondary" to={`/app/children/${childId}/speech`}>{t('speech.open')}</ButtonLink></li>
                )}
                {parts.rounds.length + parts.recordings.length === 0 && <li className="py-3">{t('screening.noOthers')}</li>}
            </ul>
            {!mine && parts.rounds.length + parts.recordings.length > 0 && (
                <div className="space-y-2 rounded-2xl bg-slate-50 p-4" data-notes>
                    <h3 className="flex items-center gap-2 text-lg font-bold"><Bot aria-hidden className="size-5" />{t('screening.models')}</h3>
                    <p className="text-sm">{t('screening.modelsText')}</p>
                    {found.length === 0 ? <p>{t('screening.noModels')}</p>
                        : <ul className="list-disc space-y-1 pl-5">{found.map(n => <li key={n.id} className="[overflow-wrap:anywhere]"><strong>{t(`models.heads.${n.head}`)}:</strong> {line(n)}</li>)}</ul>}
                </div>
            )}
        </Section>
    );
}
