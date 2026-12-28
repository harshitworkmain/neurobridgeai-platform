import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, remove } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { Check, Flag, Goal as GoalIcon, Plus, Sprout, Sun } from 'lucide-react';
import { Ideas } from '../Ideas.tsx';
import { Button, ButtonLink, Chip, Empty, Field, Notice, Problem, Section, Select, TextArea, Title, useProblem, Waiting } from '../ui.tsx';
import { ChildTop, useChild, useConsents } from './Child.tsx';

const FEELINGS = ['easy', 'right', 'hard'] as const;
export type Goal = { id: string; title: string; detail: string; createdAt: string; endedAt: string | null; endReason: 'reached' | 'changed' | 'stopped' | null; /** Added by a parent or guardian, who may also change it */ byFamily: boolean };
export type Activity = { id: string; goalId: string; title: string; timesAWeek: number; endedAt: string | null };
export type Log = { id: string; activityId: string; doneOn: string; feeling: typeof FEELINGS[number]; note: string };
export type Plan = { goals: Goal[]; activities: Activity[]; logs: Log[] };

export const usePlan = (id: string) => useQuery({ queryKey: ['child', id, 'plan'], queryFn: () => get<Plan>(`/children/${id}/plan`) });
/** The date where the family is, not in London */
export const localDay = (daysAgo = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toLocaleDateString('en-CA');
};
/** Practice in the last seven days, today included */
export const doneThisWeek = (logs: Log[], activityId: string) => logs.filter(l => l.activityId === activityId && l.doneOn > localDay(7)).length;

export function PlanPage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const child = useChild(id);
    const plan = usePlan(id);
    const consents = useConsents(id);
    const refresh = () => cache.invalidateQueries({ queryKey: ['child', id, 'plan'] });
    const addGoal = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/goals`, body), onSuccess: refresh });
    if (!child.data || !plan.data || !consents.data) return <Waiting error={child.error ?? plan.error ?? consents.error} retry={refresh} />;
    const { mine } = child.data;
    const { goals, activities, logs } = plan.data;
    const allowed = consents.data.find(c => c.purpose === 'care')?.granted;
    const open = goals.filter(g => !g.endedAt);
    const past = goals.filter(g => g.endedAt);
    return (
        <div className="space-y-6">
            <ChildTop child={child.data} />
            <Title>{t('plan.title')}</Title>
            {!allowed && <Notice>{t('games.needsConsent')}</Notice>}
            {open.length > 0 && <ButtonLink look="secondary" to={`/app/children/${id}/day`}><Sun aria-hidden className="size-5" />{t('day.open')}</ButtonLink>}
            {open.length === 0 && <Empty icon={Sprout}>{t(mine ? 'plan.none' : 'plan.noneYet')}</Empty>}
            {open.map(goal => <GoalCard key={goal.id} childId={id} goal={goal} mayChange={!!allowed && (!mine || goal.byFamily)} logs={logs} activities={activities.filter(a => a.goalId === goal.id && !a.endedAt)} onChange={refresh} />)}
            {allowed && <Ideas childId={id} mine={mine} goals={goals} activities={activities} onChange={refresh} />}
            {allowed && (
                <Section title={t(mine ? 'plan.addOwnGoal' : 'plan.addGoal')} icon={Plus}>
                    <form className="space-y-4" onSubmit={e => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        addGoal.mutate(Object.fromEntries(new FormData(form)), { onSuccess: () => form.reset() });
                    }}>
                        <Problem>{addGoal.error && problem(addGoal.error)}</Problem>
                        <Field label={t('plan.goal')} hint={t('plan.goalHint')} name="title" maxLength={200} required />
                        <TextArea label={t('plan.detail')} name="detail" rows={3} maxLength={2000} />
                        <Button type="submit" disabled={addGoal.isPending}>{t('app.save')}</Button>
                    </form>
                </Section>
            )}
            {past.length > 0 && (
                <Section title={t('plan.past')} icon={Flag}>
                    <ul className="divide-y divide-slate-200">
                        {past.map(g => <li key={g.id} className="flex justify-between gap-4 py-2"><span>{g.title}</span><span className="text-slate-600">{t(`plan.ends.${g.endReason!}`)}, {formatDate(g.endedAt!)}</span></li>)}
                    </ul>
                </Section>
            )}
        </div>
    );
}

function GoalCard({ childId, goal, activities, logs, mayChange, onChange }: { childId: string; goal: Goal; activities: Activity[]; logs: Log[]; mayChange: boolean; onChange: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    const add = useMutation({ mutationFn: (body: unknown) => post(`/children/${childId}/activities`, body), onSuccess: onChange });
    const end = useMutation({ mutationFn: (reason: string) => post(`/children/${childId}/goals/${goal.id}/end`, { reason }), onSuccess: onChange });
    const stop = useMutation({ mutationFn: (activity: string) => remove(`/children/${childId}/activities/${activity}`), onSuccess: onChange });
    const failed = add.error ?? end.error ?? stop.error;
    return (
        <Section title={goal.title} icon={GoalIcon}>
            {goal.byFamily && <Chip>{t('plan.byFamily')}</Chip>}
            {goal.detail && <p className="whitespace-pre-line">{goal.detail}</p>}
            <Problem>{failed && problem(failed)}</Problem>
            {activities.length === 0 && <p>{t('plan.noActivities')}</p>}
            <ul className="space-y-4">
                {activities.map(a => (
                    <li key={a.id} className="space-y-3 rounded-2xl bg-slate-50 p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <h3 className="text-xl font-bold">{a.title}</h3>
                            {mayChange && <Button look="quiet" disabled={stop.isPending} aria-label={`${t('plan.stopActivity')}: ${a.title}`} onClick={() => stop.mutate(a.id)}>{t('plan.stopActivity')}</Button>}
                        </div>
                        <Week logs={logs.filter(l => l.activityId === a.id)} />
                        <p>{t('plan.week', { done: doneThisWeek(logs, a.id), wanted: a.timesAWeek })}</p>
                        <LogForm childId={childId} activity={a} onChange={onChange} />
                        <PastPractice logs={logs.filter(l => l.activityId === a.id)} title={a.title} />
                    </li>
                ))}
            </ul>
            {mayChange && (
                <>
                    <form className="space-y-4 border-t border-slate-200 pt-5" onSubmit={e => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const data = new FormData(form);
                        add.mutate({ goalId: goal.id, title: data.get('title'), timesAWeek: Number(data.get('timesAWeek')) }, { onSuccess: () => form.reset() });
                    }}>
                        <Field label={t('plan.activity')} name="title" maxLength={300} required />
                        <Field label={t('plan.times')} name="timesAWeek" type="number" min={1} max={21} defaultValue={3} required />
                        <Button type="submit" look="secondary" disabled={add.isPending}>{t('plan.addActivity')}</Button>
                    </form>
                    <div role="group" aria-label={`${t('plan.endGoal')}: ${goal.title}`} className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-5">
                        <span>{t('plan.endGoal')}</span>
                        {(['reached', 'changed', 'stopped'] as const).map(r => <Button key={r} look="secondary" disabled={end.isPending} onClick={() => end.mutate(r)}>{t(`plan.ends.${r}`)}</Button>)}
                    </div>
                </>
            )}
        </Section>
    );
}

/** The last seven days with a tick on each day of practice. The sentence below says how many. */
const Week = ({ logs }: { logs: Log[] }) => (
    <div aria-hidden className="flex gap-1.5 sm:gap-2">
        {[6, 5, 4, 3, 2, 1, 0].map(ago => {
            const day = localDay(ago);
            const done = logs.some(l => l.doneOn === day);
            return (
                <span key={ago} className="flex flex-1 flex-col items-center gap-1 text-sm text-slate-600 sm:flex-none">
                    <span className={`grid aspect-square w-full max-w-11 place-items-center rounded-xl sm:size-11 ${done ? 'grow bg-primary-700 text-white' : ago ? 'bg-slate-200' : 'bg-white ring-2 ring-inset ring-primary-700'}`}>{done && <Check className="size-5" />}</span>
                    {formatDate(`${day}T12:00`, { weekday: 'narrow' })}
                </span>
            );
        })}
    </div>
);

export function LogForm({ childId, activity, onChange }: { childId: string; activity: Activity; onChange: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    // Kept until it is saved, so pressing again after a lost connection adds nothing twice
    const [id, setId] = useState(() => crypto.randomUUID());
    const [note, setNote] = useState('');
    const [doneOn, setDoneOn] = useState(localDay);
    const save = useMutation({
        mutationFn: (feeling: string) => post(`/children/${childId}/activity-logs`, { id, activityId: activity.id, doneOn, feeling, note }),
        onSuccess: () => { setId(crypto.randomUUID()); setNote(''); onChange(); }
    });
    return (
        <details>
            <summary className="reveal">{t('plan.log')}<span className="sr-only">: {activity.title}</span></summary>
            <div className="space-y-3">
                <Problem>{save.error && problem(save.error)}</Problem>
                <Field label={t('plan.when')} type="date" value={doneOn} min={localDay(6)} max={localDay()} onChange={e => setDoneOn(e.target.value)} />
                <Field label={t('plan.note')} value={note} maxLength={1000} onChange={e => setNote(e.target.value)} />
                <div role="group" aria-label={t('plan.how')} className="flex flex-wrap items-center gap-2">
                    <span>{t('plan.how')}</span>
                    {FEELINGS.map(f => <Button key={f} look="secondary" disabled={save.isPending || !doneOn} onClick={() => save.mutate(f)}>{t(`plan.feelings.${f}`)}</Button>)}
                </div>
                <p role="status">{save.isSuccess && <Chip tone="good" icon={Check}>{t('games.saved')}</Chip>}</p>
            </div>
        </details>
    );
}

function PastPractice({ logs, title }: { logs: Log[]; title: string }) {
    const { t } = useTranslation();
    if (!logs.length) return null;
    return (
        <details>
            <summary className="reveal">{t('plan.logs', { n: logs.length })}<span className="sr-only">: {title}</span></summary>
            <ul className="divide-y divide-slate-200">{logs.slice(0, 30).map(l => <li key={l.id} className="py-2">{formatDate(l.doneOn)}: {t(`plan.feelings.${l.feeling}`)}{l.note && `. ${l.note}`}</li>)}</ul>
        </details>
    );
}
