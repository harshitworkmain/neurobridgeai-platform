import { useEffect, useState } from 'react';
import { ArrowRight, BedDouble, BookOpen, Check, CookingPot, HeartHandshake, Leaf, School, Soup, Sun, Sunrise, Volume2, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { dayOf, stepNow, type Routine, type Step } from '../day.ts';
import { hush, languageOf, speak } from '../games/speak.ts';
import { formatDate } from '../i18n.ts';
import { Button, ButtonLink, Chip, Notice, Section, Select, Title, Waiting } from '../ui.tsx';
import { ChildTop, useChild } from './Child.tsx';
import { localDay, LogForm, usePlan } from './Plan.tsx';

const pictures: Record<Routine, [LucideIcon, string]> = {
    wake: [Sunrise, 'bg-sun-200'], breakfast: [Soup, 'bg-kite-100'], school: [School, 'bg-sky-soft'], lunch: [CookingPot, 'bg-kite-100'], rest: [Leaf, 'bg-leaf-soft'],
    outside: [Sun, 'bg-sun-200'], dinner: [Soup, 'bg-kite-100'], story: [BookOpen, 'bg-lilac-soft'], sleep: [BedDouble, 'bg-lilac-soft']
};
const pictureOf = (step: Step): [LucideIcon, string] => 'routine' in step ? pictures[step.routine] : [HeartHandshake, 'bg-primary-100'];
const minutesNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const clock = (minutes: number) => formatDate(new Date(2026, 0, 1, 0, minutes).toISOString(), { hour: 'numeric', minute: '2-digit' });

/** Now and next in big pictures, then the whole day. Many children find a day easier when they can see what comes. */
export function DayPage() {
    const id = useParams().childId!;
    const { t, i18n } = useTranslation();
    const child = useChild(id);
    const plan = usePlan(id);
    const [minutes, setMinutes] = useState(minutesNow);
    const key = `neurobridge-day:${id}`;
    const [later, setLater] = useState(() => Number(localStorage.getItem(key)) || 0);
    const [silent, setSilent] = useState(false);
    useEffect(() => {
        const timer = setInterval(() => setMinutes(minutesNow()), 30_000);
        return () => { clearInterval(timer); hush(); };
    }, []);
    if (!child.data || !plan.data) return <Waiting error={child.error ?? plan.error} retry={() => { void child.refetch(); void plan.refetch(); }} />;

    const steps = dayOf(plan.data.activities, plan.data.logs, localDay(), localDay(7), later);
    const at = stepNow(steps, minutes);
    const nameOf = (step: Step) => 'routine' in step ? t(`day.steps.${step.routine}`) : step.activity.title;
    const now = steps[at] as Step | undefined, next = steps[at + 1] as Step | undefined;
    const aloud = [now && t('day.sayNow', { step: nameOf(now) }), next && t('day.sayNext', { step: nameOf(next) })].filter(Boolean).join(' ');
    const big = (step: Step, title: string, first: boolean) => {
        const [Icon, tint] = pictureOf(step);
        return (
            <div className={`flex flex-1 basis-60 flex-col items-center gap-3 rounded-3xl p-6 text-center ${first ? tint : 'bg-white ring-2 ring-inset ring-slate-300'}`}>
                <h2 className="text-lg font-semibold">{title}</h2>
                <Icon aria-hidden className={first ? 'size-24' : 'size-16'} strokeWidth={1.5} />
                <p className="font-display text-3xl font-bold leading-tight [overflow-wrap:anywhere]">{nameOf(step)}</p>
                <p>{clock(step.at)}</p>
            </div>
        );
    };
    return (
        <div className="space-y-6">
            <ChildTop child={child.data} />
            <Title>{t('day.title')}</Title>
            <p className="max-w-prose">{t('day.text')}</p>
            <div className="flex flex-wrap items-stretch gap-4">
                {now && big(now, t('day.now'), true)}
                {now && next && <ArrowRight aria-hidden className="hidden size-10 self-center text-slate-600 sm:block" />}
                {next && big(next, t('day.next'), !now)}
            </div>
            <Button look="secondary" onClick={() => setSilent(!speak(aloud, languageOf(i18n.language), undefined, true))}><Volume2 aria-hidden className="size-5" />{t('day.aloud')}</Button>
            <div role="status">{silent && <Notice>{t('day.noVoice')}</Notice>}</div>
            <Section title={t('day.whole')} icon={Sun}>
                <ol className="divide-y divide-slate-200">
                    {steps.map((step, i) => {
                        const [Icon, tint] = pictureOf(step);
                        return (
                            <li key={'routine' in step ? step.routine : step.activity.id} aria-current={i === at ? 'step' : undefined} className={`flex flex-wrap items-center gap-4 py-3 ${i === at ? 'rounded-2xl bg-primary-50 px-3' : ''}`}>
                                <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${tint}`}><Icon aria-hidden className="size-7" /></span>
                                <span className="min-w-0 flex-1 basis-40"><span className="block text-sm text-slate-600">{clock(step.at)}</span><strong className="text-lg [overflow-wrap:anywhere]">{nameOf(step)}</strong></span>
                                {i === at && <Chip tone="good">{t('day.now')}</Chip>}
                                {'activity' in step && (step.done ? <Chip tone="good" icon={Check}>{t('day.done')}</Chip> : <div className="basis-full"><LogForm childId={id} activity={step.activity} onChange={plan.refetch} /></div>)}
                            </li>
                        );
                    })}
                </ol>
                <div className="max-w-xs"><Select label={t('day.start')} value={String(later)} options={Object.fromEntries([-60, 0, 60, 120].map(m => [m, clock(420 + m)]))}
                    onChange={e => { setLater(Number(e.target.value)); localStorage.setItem(key, e.target.value); }} /></div>
                <ButtonLink look="secondary" to={`/app/children/${id}/plan`}>{t('plan.open')}</ButtonLink>
            </Section>
        </div>
    );
}
