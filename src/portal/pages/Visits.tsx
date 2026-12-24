import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, remove } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { useMe } from '../session.tsx';
import { Button, ButtonLink, Field, Problem, Section, Select, TextArea, Title, useProblem, Waiting } from '../ui.tsx';
import { useChild } from './Child.tsx';

type Note = { id: number; body: string; forFamily: boolean; createdAt: string; by: string | null };
export type Visit = { id: string; startsAt: string; minutes: number; place: 'clinic' | 'home' | 'phone'; cancelledAt: string | null; accountId: string; withName: string | null; notes: Note[] };
const when = (date: string) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const useVisits = (id: string) => useQuery({ queryKey: ['child', id, 'visits'], queryFn: () => get<Visit[]>(`/children/${id}/appointments`) });

export function VisitsPage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const me = useMe();
    const child = useChild(id);
    const visits = useVisits(id);
    const mine = child.data?.mine;
    const team = useQuery({ queryKey: ['child', id, 'care-links'], queryFn: () => get<{ accountId: string; name: string }[]>(`/children/${id}/care-links`), enabled: mine === true });
    const refresh = () => {
        void cache.invalidateQueries({ queryKey: ['appointments'] });
        return cache.invalidateQueries({ queryKey: ['child', id, 'visits'] });
    };
    const add = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/appointments`, body), onSuccess: refresh });
    const [now] = useState(() => Date.now());
    if (!child.data || !visits.data || (mine && !team.data)) return <Waiting error={child.error ?? visits.error ?? team.error} retry={refresh} />;
    const people = mine ? Object.fromEntries(team.data!.map(p => [p.accountId, p.name])) : { [me.data!.account!.id]: me.data!.account!.displayName };
    const coming = visits.data.filter(v => !v.cancelledAt && new Date(v.startsAt).getTime() > now).reverse();
    const past = visits.data.filter(v => !v.cancelledAt && new Date(v.startsAt).getTime() <= now);
    return (
        <div className="space-y-6">
            <ButtonLink look="secondary" to={`/app/children/${id}`}>{t('checkIn.toChild', { name: child.data.name })}</ButtonLink>
            <Title>{t('visits.title')}</Title>
            <Section title={t('visits.coming')}>
                {coming.length === 0 && <p>{t('visits.noneComing')}</p>}
                <ul className="divide-y divide-slate-300">{coming.map(v => <VisitRow key={v.id} childId={id} visit={v} mine={!!mine} coming onChange={refresh} />)}</ul>
            </Section>
            <Section title={t('visits.add')}>
                {Object.keys(people).length === 0 ? <p>{t('visits.nobody')}</p> : (
                    <form className="space-y-4" onSubmit={e => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
                        add.mutate({ accountId: data.accountId, place: data.place, minutes: Number(data.minutes), startsAt: new Date(`${data.day}T${data.time}`).toISOString() }, { onSuccess: () => form.reset() });
                    }}>
                        <Problem>{add.error && problem(add.error)}</Problem>
                        <Select label={t('visits.with')} name="accountId" options={people} />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label={t('visits.day')} name="day" type="date" min={new Date(now).toLocaleDateString('en-CA')} required />
                            <Field label={t('visits.time')} name="time" type="time" required />
                        </div>
                        <Field label={t('visits.minutes')} name="minutes" type="number" min={5} max={240} step={5} defaultValue={30} required />
                        <Select label={t('visits.place')} name="place" options={t('visits.places', { returnObjects: true })} />
                        <Button type="submit" disabled={add.isPending}>{t('app.save')}</Button>
                        <p className="text-slate-600">{t('visits.noReminder')}</p>
                    </form>
                )}
            </Section>
            {past.length > 0 && <Section title={t('visits.past')}><ul className="divide-y divide-slate-300">{past.map(v => <VisitRow key={v.id} childId={id} visit={v} mine={!!mine} onChange={refresh} />)}</ul></Section>}
        </div>
    );
}

function VisitRow({ childId, visit: v, mine, coming, onChange }: { childId: string; visit: Visit; mine: boolean; coming?: boolean; onChange: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    const path = `/children/${childId}/appointments/${v.id}`;
    const cancel = useMutation({ mutationFn: () => remove(path), onSuccess: onChange });
    const write = useMutation({ mutationFn: (body: unknown) => post(`${path}/notes`, body), onSuccess: onChange });
    const failed = cancel.error ?? write.error;
    return (
        <li className="space-y-3 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <span><strong className="block text-lg">{when(v.startsAt)}</strong>{[v.withName, t(`visits.places.${v.place}`), t('visits.length', { n: v.minutes })].filter(Boolean).join(', ')}</span>
                {coming && <Button look="danger" disabled={cancel.isPending} aria-label={`${t('visits.cancel')}: ${when(v.startsAt)}`} onClick={() => cancel.mutate()}>{t('visits.cancel')}</Button>}
            </div>
            <Problem>{failed && problem(failed)}</Problem>
            {v.notes.map(n => <div key={n.id} className="rounded-lg bg-slate-100 p-3"><p className="whitespace-pre-line">{n.body}</p><p className="text-sm text-slate-700">{[n.by, formatDate(n.createdAt), !mine && t(n.forFamily ? 'visits.shared' : 'visits.private')].filter(Boolean).join(', ')}</p></div>)}
            {!mine && (
                <details>
                    <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary-800">{t('visits.addNote')}</summary>
                    <form className="space-y-3" onSubmit={e => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const data = new FormData(form);
                        write.mutate({ body: data.get('body'), forFamily: data.get('who') === 'family' }, { onSuccess: () => form.reset() });
                    }}>
                        <TextArea label={t('visits.note')} name="body" rows={4} maxLength={5000} required />
                        <Select label={t('visits.whoReads')} name="who" options={t('visits.readers', { returnObjects: true })} />
                        <Button type="submit" disabled={write.isPending}>{t('app.save')}</Button>
                    </form>
                </details>
            )}
        </li>
    );
}

export type ComingVisit = { id: string; childId: string; childName: string; startsAt: string; place: Visit['place'] };
/** On the first page. Shows nothing at all when no visit is planned. */
export function ComingVisits() {
    const { t } = useTranslation();
    const visits = useQuery({ queryKey: ['appointments'], queryFn: () => get<ComingVisit[]>('/appointments') });
    if (!visits.data?.length) return null;
    return (
        <Section title={t('visits.coming')}>
            <ul className="divide-y divide-slate-300">
                {visits.data.slice(0, 5).map(v => (
                    <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <span><strong className="block">{when(v.startsAt)}</strong>{v.childName}, {t(`visits.places.${v.place}`)}</span>
                        <ButtonLink look="secondary" to={`/app/children/${v.childId}/visits`} aria-label={`${t('visits.open')}: ${v.childName}, ${when(v.startsAt)}`}>{t('visits.open')}</ButtonLink>
                    </li>
                ))}
            </ul>
        </Section>
    );
}
