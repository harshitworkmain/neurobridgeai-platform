import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Ear, Flag, Gauge, HeartPulse, History, ListChecks, Stethoscope, UserCheck, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { Empty, Title, Waiting } from '../ui.tsx';
import { ChildTop, useChild } from './Child.tsx';

type Kind = 'answers' | 'review' | 'diagnosis' | 'goal' | 'goal_reached' | 'goal_changed' | 'goal_stopped' | 'visit' | 'measure' | 'speech';
type Moment = { at: string; kind: Kind; text: string; n: number | null; total: number | null };
const looks: Record<Kind, [LucideIcon, string]> = {
    answers: [HeartPulse, 'bg-sky-soft'], review: [UserCheck, 'bg-primary-100'], diagnosis: [Stethoscope, 'bg-lilac-soft'], goal: [Flag, 'bg-sun-200'], goal_reached: [ListChecks, 'bg-leaf-soft'],
    goal_changed: [Flag, 'bg-slate-100'], goal_stopped: [Flag, 'bg-slate-100'], visit: [CalendarDays, 'bg-sun-100'], measure: [Gauge, 'bg-kite-100'], speech: [Ear, 'bg-kite-100']
};

export function TimelinePage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const child = useChild(id);
    const moments = useQuery({ queryKey: ['child', id, 'timeline'], queryFn: () => get<Moment[]>(`/children/${id}/timeline`) });
    if (!child.data || !moments.data) return <Waiting error={child.error ?? moments.error} retry={moments.refetch} />;
    const words = (m: Moment) => {
        switch (m.kind) {
            case 'answers': return t(`advice.${m.text as 'urgent'}`);
            case 'review': return t(`results.verdicts.${m.text as 'agree'}`);
            case 'visit': return t(`visits.places.${m.text as 'clinic'}`);
            case 'measure': return t('timeline.rounds', { game: t(`games.names.${m.text as 'memory'}`), n: m.n });
            case 'speech': return `${m.text}: ${t('timeline.marks', { right: m.n, total: m.total })}`;
            default: return m.text;
        }
    };
    const byMonth = new Map<string, Moment[]>();
    for (const m of moments.data) {
        const month = formatDate(m.at, { month: 'long', year: 'numeric' });
        byMonth.set(month, [...byMonth.get(month) ?? [], m]);
    }
    const months = [...byMonth];
    return (
        <div className="space-y-6">
            <ChildTop child={child.data} />
            <Title>{t('timeline.title')}</Title>
            <p className="text-slate-600">{t('timeline.text')}</p>
            {months.length === 0 && <Empty icon={History}>{t('timeline.none')}</Empty>}
            {months.map(([month, list]) => (
                <section key={month} className="lift space-y-4 rounded-3xl bg-white p-5 sm:p-7">
                    <h2 className="text-2xl font-bold">{month}</h2>
                    <ol className="space-y-4">
                        {list.map((m, i) => {
                            const [Icon, tint] = looks[m.kind];
                            return (
                                <li key={i} className="flex gap-4">
                                    <span className={`grid size-11 shrink-0 place-items-center rounded-full ${tint}`}><Icon aria-hidden className="size-5" /></span>
                                    <span className="min-w-0 flex-1"><strong className="block">{t(`timeline.kinds.${m.kind}`)}</strong><span className="[overflow-wrap:anywhere]">{words(m)}</span></span>
                                    <time dateTime={m.at} className="shrink-0 text-slate-600">{formatDate(m.at, { day: 'numeric', month: 'short' })}</time>
                                </li>
                            );
                        })}
                    </ol>
                </section>
            ))}
        </div>
    );
}
