import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { ApiFailure, get, post, remove } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { useMe } from '../session.tsx';
import { CalendarDays, CalendarPlus, History, Video, X } from 'lucide-react';
import { DayMark, when } from './Home.tsx';
import { Button, ButtonLink, Empty, Field, Problem, Section, Select, TextArea, Title, useProblem, Waiting } from '../ui.tsx';
import { ChildTop, useChild } from './Child.tsx';

type Note = { id: number; body: string; forFamily: boolean; createdAt: string; by: string | null };
export type Visit = { id: string; startsAt: string; minutes: number; place: 'clinic' | 'home' | 'phone' | 'video'; cancelledAt: string | null; accountId: string; withName: string | null; notes: Note[] };

/** The same times as in server/api/routes.ts: a call opens 15 minutes before and closes an hour after the visit */
const open = (v: Visit, now: number) => v.place === 'video' && now > Date.parse(v.startsAt) - 15 * 60_000 && now < Date.parse(v.startsAt) + (v.minutes + 60) * 60_000;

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
    const [now, setNow] = useState(() => Date.now());
    // So the button to join appears without loading the page again
    useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(timer); }, []);
    if (!child.data || !visits.data || (mine && !team.data)) return <Waiting error={child.error ?? visits.error ?? team.error} retry={refresh} />;
    const people = mine ? Object.fromEntries(team.data!.map(p => [p.accountId, p.name])) : { [me.data!.account!.id]: me.data!.account!.displayName };
    const ahead = (v: Visit) => new Date(v.startsAt).getTime() > now || open(v, now);
    const coming = visits.data.filter(v => !v.cancelledAt && ahead(v)).reverse();
    const past = visits.data.filter(v => !v.cancelledAt && !ahead(v));
    return (
        <div className="space-y-6">
            <ChildTop child={child.data} />
            <Title>{t('visits.title')}</Title>
            <Section title={t('visits.coming')} icon={CalendarDays}>
                {coming.length === 0 && <Empty icon={CalendarDays}>{t('visits.noneComing')}</Empty>}
                <ul className="divide-y divide-slate-200">{coming.map(v => <VisitRow key={v.id} childId={id} visit={v} mine={!!mine} coming joinable={open(v, now) && v.accountId in people} onChange={refresh} />)}</ul>
            </Section>
            <Section title={t('visits.add')} icon={CalendarPlus}>
                {Object.keys(people).length === 0 ? <p>{t('visits.nobody')}</p> : (
                    <form className="space-y-4" onSubmit={e => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
                        add.mutate({ accountId: data.accountId, place: data.place, minutes: Number(data.minutes), startsAt: new Date(`${data.day}T${data.time}`).toISOString() }, { onSuccess: () => form.reset() });
                    }}>
                        <Problem>{add.error && (add.error instanceof ApiFailure && add.error.status === 409 ? t('visits.busyThen') : problem(add.error))}</Problem>
                        <Select label={t('visits.with')} name="accountId" options={people} />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label={t('visits.day')} name="day" type="date" min={new Date(now).toLocaleDateString('en-CA')} required />
                            <Field label={t('visits.time')} name="time" type="time" required />
                        </div>
                        <Field label={t('visits.minutes')} name="minutes" type="number" min={5} max={240} step={5} defaultValue={30} required />
                        <Select label={t('visits.place')} name="place" options={t('visits.places', { returnObjects: true })} />
                        <Button type="submit" disabled={add.isPending}>{t('app.save')}</Button>
                        <p className="text-slate-600">{t(me.data?.canEmail ? 'visits.reminder' : 'visits.noReminder')}</p>
                    </form>
                )}
            </Section>
            {past.length > 0 && <Section title={t('visits.past')} icon={History}><ul className="divide-y divide-slate-200">{past.map(v => <VisitRow key={v.id} childId={id} visit={v} mine={!!mine} onChange={refresh} />)}</ul></Section>}
        </div>
    );
}

function VisitRow({ childId, visit: v, mine, coming, joinable, onChange }: { childId: string; visit: Visit; mine: boolean; coming?: boolean; joinable?: boolean; onChange: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    const path = `/children/${childId}/appointments/${v.id}`;
    const cancel = useMutation({ mutationFn: () => remove(path), onSuccess: onChange });
    const write = useMutation({ mutationFn: (body: unknown) => post(`${path}/notes`, body), onSuccess: onChange });
    const failed = cancel.error ?? write.error;
    return (
        <li className="space-y-3 py-4">
            <div className="flex flex-wrap items-center gap-4">
                <DayMark date={v.startsAt} />
                <span className="min-w-0 flex-1 basis-44"><strong className="block text-lg">{when(v.startsAt)}</strong>{[v.withName, t(`visits.places.${v.place}`), t('visits.length', { n: v.minutes })].filter(Boolean).join(', ')}</span>
                {joinable && <ButtonLink look="sun" to={`${v.id}/call`}><Video aria-hidden className="size-5" />{t('call.join')}</ButtonLink>}
                {coming && <Button look="quiet" disabled={cancel.isPending} aria-label={`${t('visits.cancel')}: ${when(v.startsAt)}`} onClick={() => cancel.mutate()}><X aria-hidden className="size-5" />{t('visits.cancel')}</Button>}
            </div>
            {coming && v.place === 'video' && !joinable && <p className="text-slate-600">{t('visits.videoSoon')}</p>}
            <Problem>{failed && problem(failed)}</Problem>
            {v.notes.map(n => <div key={n.id} className="rounded-2xl bg-slate-50 p-4"><p className="whitespace-pre-line">{n.body}</p><p className="text-sm text-slate-700">{[n.by, formatDate(n.createdAt), !mine && t(n.forFamily ? 'visits.shared' : 'visits.private')].filter(Boolean).join(', ')}</p></div>)}
            {!mine && (
                <details>
                    <summary className="reveal">{t('visits.addNote')}</summary>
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
