import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, type CheckIn } from '../api.ts';
import { stateAt, type Game, type GameEvent } from '../games/engine.ts';
import { games, type GameKey } from '../games/index.ts';
import { formatDate } from '../i18n.ts';
import { Button, ButtonLink, Notice, Section, Title, Waiting } from '../ui.tsx';
import { Advice, useChild } from './Child.tsx';
import { doneThisWeek, usePlan } from './Plan.tsx';
import { useVisits } from './Visits.tsx';

type Round = { id: string; gameKey: GameKey; mode: string; endReason: string; level: number; seed: number; startedAt: string };
type Speech = { targets: { id: string; title: string; endedAt: string | null }[]; recordings: { targetId: string; mark: { mark: string } | null }[] };

/** The newest finished Measure round of each game, worked out again from its saved touches. */
async function measured(childId: string) {
    const rounds = await get<Round[]>(`/children/${childId}/games`);
    const newest = new Map<GameKey, Round>();
    for (const r of rounds) if (r.mode === 'measure' && r.endReason === 'finished' && !newest.has(r.gameKey)) newest.set(r.gameKey, r);
    return Promise.all([...newest.values()].map(async r => {
        const { events } = await get<{ events: GameEvent[] }>(`/children/${childId}/games/${r.id}`);
        const game = games[r.gameKey] as Game<unknown>;
        return { key: r.gameKey, at: r.startedAt, numbers: Object.entries(game.measures(stateAt(game, r.seed, r.level, events))) };
    }));
}

/** One page to print or save as a PDF from the browser. It repeats what is saved and adds no opinion. */
export function ReportPage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const child = useChild(id);
    const plan = usePlan(id);
    const visits = useVisits(id);
    const checkIns = useQuery({ queryKey: ['child', id, 'check-ins'], queryFn: () => get<CheckIn[]>(`/children/${id}/assessments`) });
    const speech = useQuery({ queryKey: ['child', id, 'speech'], queryFn: () => get<Speech>(`/children/${id}/speech`) });
    const rounds = useQuery({ queryKey: ['child', id, 'measured'], queryFn: () => measured(id) });
    const all = [child, plan, visits, checkIns, speech, rounds];
    if (!child.data || !plan.data || !visits.data || !checkIns.data || !speech.data || !rounds.data) {
        return <Waiting error={all.find(q => q.error)?.error} retry={() => all.forEach(q => q.error && q.refetch())} />;
    }
    const c = child.data;
    const latest = checkIns.data[0];
    const goals = plan.data.goals;
    const notes = visits.data.flatMap(v => v.notes.filter(n => n.forFamily).map(n => ({ ...n, visit: v.startsAt }))).slice(0, 10);
    const lists = speech.data.targets.filter(x => !x.endedAt);
    return (
        <div className="space-y-6">
            <div className="flex flex-wrap gap-3 print:hidden">
                <ButtonLink look="secondary" to={`/app/children/${id}`}>{t('checkIn.toChild', { name: c.name })}</ButtonLink>
                <Button onClick={() => window.print()}>{t('report.print')}</Button>
            </div>
            <Title>{t('report.title', { name: c.name })}</Title>
            <p>{t('home.born', { month: formatDate(c.birthMonth, { month: 'long', year: 'numeric' }) })}. {t('report.made', { date: formatDate(new Date().toISOString()) })}</p>
            <Notice tone="warning">{t('report.limits')}</Notice>
            <Section title={t('child.diagnoses')}><p>{c.diagnoses.map(d => d.diagnosedOn ? `${d.label} (${formatDate(d.diagnosedOn)})` : d.label).join(', ') || t('child.noDiagnoses')}</p></Section>
            <Section title={t('child.results')}>
                {latest ? <><p>{formatDate(latest.createdAt)}</p><Advice level={latest.advice} /><p>{t('checkIn.notValidated')}</p></> : <p>{t('child.noResults')}</p>}
            </Section>
            <Section title={t('plan.title')}>
                {goals.length === 0 && <p>{t('plan.noneYet')}</p>}
                <ul className="space-y-3">
                    {goals.map(g => (
                        <li key={g.id}><strong>{g.title}</strong>{g.endedAt && ` (${t(`plan.ends.${g.endReason!}`)}, ${formatDate(g.endedAt)})`}
                            {!g.endedAt && <ul className="ml-5 list-disc">{plan.data.activities.filter(a => a.goalId === g.id && !a.endedAt).map(a => <li key={a.id}>{a.title}: {t('plan.week', { done: doneThisWeek(plan.data.logs, a.id), wanted: a.timesAWeek })}</li>)}</ul>}
                        </li>
                    ))}
                </ul>
            </Section>
            {lists.length > 0 && (
                <Section title={t('speech.title')}>
                    <ul className="list-disc pl-5">
                        {lists.map(x => {
                            const marks = speech.data.recordings.filter(r => r.targetId === x.id && r.mark && r.mark.mark !== 'unclear').slice(0, 10);
                            return <li key={x.id}><strong>{x.title}</strong>: {marks.length ? t('speech.progress', { right: marks.filter(r => r.mark!.mark === 'right').length, total: marks.length }) : t('speech.noMarks')}</li>;
                        })}
                    </ul>
                </Section>
            )}
            {rounds.data.length > 0 && (
                <Section title={t('games.title')}>
                    <p>{t('games.notScore')}</p>
                    {rounds.data.map(r => (
                        <div key={r.key} className="break-inside-avoid">
                            <h3 className="font-semibold">{t(`games.names.${r.key}`)}, {formatDate(r.at)}</h3>
                            <dl className="grid gap-x-8 sm:grid-cols-2">{r.numbers.map(([name, value]) => <div key={name} className="flex justify-between gap-4 border-b border-slate-200"><dt>{t(`games.measures.${name as 'pairs'}`)}</dt><dd>{value === null ? '—' : Math.round(value)}</dd></div>)}</dl>
                        </div>
                    ))}
                </Section>
            )}
            {notes.length > 0 && <Section title={t('report.notes')}><ul className="space-y-2">{notes.map(n => <li key={n.id}><strong>{formatDate(n.visit)}:</strong> {n.body}</li>)}</ul></Section>}
        </div>
    );
}
