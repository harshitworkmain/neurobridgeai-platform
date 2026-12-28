import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Lightbulb, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { get, post, type CheckIn } from './api.ts';
import { orderIdeas, type Area, type Ordered } from './ideas.ts';
import type { Activity, Goal } from './pages/Plan.tsx';
import type { Instrument, Question } from './screening.ts';
import { Button, Chip, Notice, Problem, Section, useProblem } from './ui.tsx';

/** Every set of questions a result may belong to */
export const useInstruments = () => useQuery({ queryKey: ['instruments'], queryFn: async () => (await get<{ sets: Record<string, Instrument> }>('/instruments')).sets, staleTime: Infinity });
export const questionsOf = (sets: Record<string, Instrument>, c: Pick<CheckIn, 'instrument'>): Question[] => sets[c.instrument]?.questions ?? [];
export const useCheckIns = (id: string) => useQuery({ queryKey: ['child', id, 'check-ins'], queryFn: () => get<CheckIn[]>(`/children/${id}/assessments`) });

/** Ideas to try at home. One press puts an idea into the plan, under a goal of its own. */
export function Ideas({ childId, mine, goals, activities, onChange }: { childId: string; mine: boolean; goals: Goal[]; activities: Activity[]; onChange: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    const checkIns = useCheckIns(childId);
    const instruments = useInstruments();
    const add = useMutation({
        mutationFn: async ({ area, title }: { area: Area; title: string }) => {
            const name = t('ideas.goal', { area: t(`ideas.areas.${area}.name`) });
            const goalId = goals.find(g => !g.endedAt && g.title === name && g.byFamily === mine)?.id ?? (await post<{ id: string }>(`/children/${childId}/goals`, { title: name, detail: '' })).id;
            await post(`/children/${childId}/activities`, { goalId, title, timesAWeek: 3 });
        },
        onSettled: onChange // also after a failure, because the goal may be there already
    });
    if (!checkIns.data || !instruments.data) return null;
    const newest = checkIns.data.find(c => c.advice !== 'incomplete');
    const ordered = orderIdeas(newest ? questionsOf(instruments.data, newest) : [], newest?.answers ?? null);
    const card = ({ area, raised, show }: Ordered) => (
        <div key={area} className="space-y-3">
            <h3 className="flex flex-wrap items-center gap-2 text-xl font-bold">{t(`ideas.areas.${area}.name`)}{raised && <Chip tone="sun">{t('ideas.raised')}</Chip>}</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
                {(t(`ideas.areas.${area}.list`, { returnObjects: true }) as string[][]).slice(0, show).map(([title, how, time]) => (
                    <li key={title} className="flex flex-col gap-2 rounded-2xl bg-slate-50 p-4">
                        <strong className="text-lg leading-tight">{title}</strong>
                        <span>{how}</span>
                        <span className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-sm text-slate-600">{t('ideas.minutes', { n: time })}</span>
                            {activities.some(a => !a.endedAt && a.title === title)
                                ? <Chip tone="good" icon={Check}>{t('ideas.there')}</Chip>
                                : <Button look="secondary" disabled={add.isPending} aria-label={`${t('ideas.add')}: ${title}`} onClick={() => add.mutate({ area, title })}><Plus aria-hidden className="size-5" />{t('ideas.add')}</Button>}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
    const first = ordered.filter(o => o.raised), rest = ordered.filter(o => !o.raised);
    return (
        <Section title={t('ideas.title')} icon={Lightbulb}>
            <p>{t(!newest ? 'ideas.noAnswers' : first.length ? 'ideas.byAnswers' : 'ideas.noConcern')}</p>
            <Notice>{t('ideas.limits')}</Notice>
            <Problem>{add.error && problem(add.error)}</Problem>
            {first.map(card)}
            {first.length ? <details><summary className="reveal">{t('ideas.more')}</summary><div className="space-y-5 pt-2">{rest.map(card)}</div></details> : rest.map(card)}
        </Section>
    );
}
