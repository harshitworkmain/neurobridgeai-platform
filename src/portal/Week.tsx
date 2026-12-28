import { useQuery } from '@tanstack/react-query';
import { CalendarHeart, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { get } from './api.ts';
import { ButtonLink, Section } from './ui.tsx';

const KINDS = ['practice', 'rounds', 'recordings', 'answers', 'visits'] as const;
type Counts = Record<typeof KINDS[number] | 'days', number>;

/** What was done in the last seven days, beside the seven before. No goal to reach and no row of days to keep up: a quiet week is fine. */
export function WeekSummary({ childId }: { childId: string }) {
    const { t } = useTranslation();
    const week = useQuery({ queryKey: ['child', childId, 'week'], queryFn: () => get<{ now: Counts; before: Counts }>(`/children/${childId}/week`) });
    if (!week.data) return null;
    const { now, before } = week.data, shown = KINDS.filter(k => now[k] || before[k]);
    return (
        <Section title={t('week.title')} icon={CalendarHeart}>
            <p>{shown.length ? t('week.days', { n: now.days }) : t('week.none')}</p>
            {shown.length > 0 && (
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {shown.map(k => <li key={k} className="flex items-center gap-4 rounded-2xl bg-slate-50 p-4"><strong className="font-display text-4xl leading-none">{now[k]}</strong><span>{t(`week.kinds.${k}`)}<span className="block text-sm text-slate-600">{t('week.before', { n: before[k] })}</span></span></li>)}
                </ul>
            )}
            <ButtonLink look="secondary" to="day"><Sun aria-hidden className="size-5" />{t('day.open')}</ButtonLink>
        </Section>
    );
}
