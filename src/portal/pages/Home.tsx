import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Baby, Building2, CalendarDays, ClipboardList, Ear, Hourglass, Stethoscope, TrendingUp, MessagesSquare, Plus, UsersRound, NotebookPen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { get, type ChildSummary, type Role } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { useMe } from '../session.tsx';
import { Scene } from '../Scene.tsx';
import { Avatar, ButtonLink, Chip, Empty, Section, Waiting, Words } from '../ui.tsx';

type Work = { childId: string; toReview: number; lastAnswers: string | null; lastPractice: string | null; /** The newest answers wait for a sign-off */ toSign: boolean; attention: 'urgent' | 'more' | null; /** Has home practice, and none was saved for two weeks */ quiet: boolean };
type ComingVisit = { id: string; childId: string; childName: string; startsAt: string; place: 'clinic' | 'home' | 'phone' | 'video' };
export const when = (date: string) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
/** A small calendar page. The full date is always written beside it. */
export const DayMark = ({ date }: { date: string }) => (
    <span aria-hidden className="grid size-16 shrink-0 place-content-center rounded-2xl bg-sun-100 text-center text-sun-900">
        <span className="text-sm font-semibold leading-tight">{formatDate(date, { month: 'short' })}</span><span className="font-display text-3xl font-bold leading-none">{formatDate(date, { day: 'numeric' })}</span>
    </span>
);

/** On the first page. Shows nothing at all when no visit is planned. */
function ComingVisits() {
    const { t } = useTranslation();
    const visits = useQuery({ queryKey: ['appointments'], queryFn: () => get<ComingVisit[]>('/appointments') });
    if (!visits.data?.length) return null;
    return (
        <Section title={t('visits.coming')} icon={CalendarDays}>
            <ul className="divide-y divide-slate-200">
                {visits.data.slice(0, 5).map(v => (
                    <li key={v.id} className="flex flex-wrap items-center gap-4 py-3">
                        <DayMark date={v.startsAt} />
                        <span className="min-w-0 flex-1 basis-40"><strong className="block text-lg">{when(v.startsAt)}</strong>{v.childName}, {t(`visits.places.${v.place}`)}</span>
                        <ButtonLink look="secondary" to={`/app/children/${v.childId}/visits`} aria-label={`${t('visits.open')}: ${v.childName}, ${when(v.startsAt)}`}>{t('visits.open')}</ButtonLink>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

function ChildList({ items, work = [] }: { items: ChildSummary[]; work?: Work[] }) {
    const { t } = useTranslation();
    // The server puts whoever needs something first
    const place = (w?: Work) => w ? work.indexOf(w) : 0;
    return (
        <ul className="grid gap-4 md:grid-cols-2">
            {items.map(c => ({ c, w: work.find(x => x.childId === c.id) })).sort((a, b) => place(a.w) - place(b.w)).map(({ c, w }) => (
                <li key={c.id}>
                    <Link to={`/app/children/${c.id}`} className="lift flex h-full items-center gap-4 rounded-3xl bg-white p-5 ring-1 ring-inset ring-slate-200">
                        <Avatar id={c.id} name={c.name} />
                        <span className="min-w-0 flex-1 space-y-1">
                            <span className="block font-display text-2xl font-bold leading-tight [overflow-wrap:anywhere]">{c.name}</span>
                            <span className="block text-slate-600">{t('home.born', { month: formatDate(c.birthMonth, { month: 'long', year: 'numeric' }) })}</span>
                            {c.deleteOn && <Chip tone="sun">{t('erase.on', { date: formatDate(c.deleteOn) })}</Chip>}
                            {w?.attention && <Chip tone="sun" icon={w.attention === 'urgent' ? Stethoscope : TrendingUp}>{t(`home.attention.${w.attention}`)}</Chip>}
                            {w?.toSign && <Chip icon={ClipboardList}>{t('home.toSign')}</Chip>}
                            {w?.quiet && <Chip icon={Hourglass}>{t('home.quiet')}</Chip>}
                            {!!w?.toReview && <Chip tone="sun" icon={Ear}>{t('home.toReview', { n: w.toReview })}</Chip>}
                            {w?.lastAnswers && <span className="block text-sm text-slate-600">{t('home.lastAnswers', { date: formatDate(w.lastAnswers) })}</span>}
                            {w?.lastPractice && <span className="block text-sm text-slate-600">{t('home.lastPractice', { date: formatDate(w.lastPractice) })}</span>}
                        </span>
                        <ArrowRight aria-hidden className="size-6 shrink-0 text-primary-700" />
                    </Link>
                </li>
            ))}
        </ul>
    );
}

export function Home() {
    const { t } = useTranslation();
    const me = useMe();
    const children = useQuery({ queryKey: ['children'], queryFn: () => get<ChildSummary[]>('/children') });
    const sees = (role: Role) => role !== 'clinic_admin';
    const professional = me.data?.roles.some(r => sees(r.role)) ?? false;
    const work = useQuery({ queryKey: ['worklist'], queryFn: () => get<Work[]>('/worklist'), enabled: professional, staleTime: 5 * 60_000 }); // each look is written into the family's log
    if (!children.data || !me.data?.account) return <Waiting error={children.error} retry={children.refetch} />;
    const { account, roles } = me.data;
    const own = children.data.filter(c => c.mine);
    const patients = children.data.filter(c => !c.mine);
    const family = own.length > 0 || roles.length === 0;
    return (
        <div className="space-y-6 lg:space-y-8">
            <header className="on-dark relative overflow-hidden rounded-3xl bg-primary-900 text-white sm:min-h-80">
                <Scene slice="xMidYMid" className="h-56 w-full sm:absolute sm:inset-y-0 sm:right-0 sm:h-full sm:w-[54%] sm:[clip-path:ellipse(100%_130%_at_100%_50%)]" />
                <div className="relative flex flex-col gap-5 p-6 sm:min-h-80 sm:w-[47%] sm:justify-center sm:py-10 sm:pl-10 sm:pr-4">
                    <h1 className="text-4xl font-bold sm:text-5xl"><Words text={t('home.greeting', { name: account.displayName })} /></h1>
                    <p className="text-lg text-primary-100">{t(professional ? 'home.leadClinic' : own.length ? 'home.lead' : 'home.leadNew')}</p>
                    {family && !own.length && <div><ButtonLink look="sun" to="/app/children/new"><Plus aria-hidden className="size-5" />{t('home.add')}</ButtonLink></div>}
                </div>
            </header>
            <ComingVisits />
            {professional && (
                <section aria-labelledby="patients" className="space-y-4">
                    <h2 id="patients" className="text-3xl font-bold">{t('home.patients')}</h2>
                    {patients.length ? <ChildList items={patients} work={work.data} /> : <Empty icon={UsersRound}>{t('home.noPatients', { code: account.code })}</Empty>}
                </section>
            )}
            {roles.filter(r => r.role === 'clinic_admin').map(r => (
                <Section key={r.clinicId} title={r.clinicName} icon={Building2}>
                    <ButtonLink look="secondary" to={`/app/clinics/${r.clinicId}`}>{t('clinic.manage')}</ButtonLink>
                </Section>
            ))}
            {family && own.length > 0 && (
                <section aria-labelledby="children" className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="children" className="text-3xl font-bold">{t('home.children')}</h2><ButtonLink look="secondary" to="/app/children/new"><Plus aria-hidden className="size-5" />{t('home.add')}</ButtonLink></div>
                    <ChildList items={own} />
                </section>
            )}
            {family && !own.length && (
                <Section title={t('home.how')} icon={Baby}>
                    <ol className="grid gap-5 md:grid-cols-3">
                        {(t('home.steps', { returnObjects: true }) as string[][]).map(([title, text], i) => (
                            <li key={title} className="flex gap-4 md:flex-col"><span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-sun-200 font-display text-2xl font-bold">{i + 1}</span><span><strong className="block font-display text-xl">{title}</strong><span className="text-slate-600">{text}</span></span></li>
                        ))}
                    </ol>
                </Section>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex items-center gap-4 rounded-3xl bg-kite-100 p-5"><MessagesSquare aria-hidden className="size-8 shrink-0" /><div className="space-y-2"><p>{t('home.community')}</p><ButtonLink look="secondary" to="/app/community">{t('community.open')}</ButtonLink></div></div>
                {professional && <div className="flex items-center gap-4 rounded-3xl bg-lilac-soft p-5"><NotebookPen aria-hidden className="size-8 shrink-0" /><div className="space-y-2"><p>{t('home.drafts')}</p><ButtonLink look="secondary" to="/app/drafts">{t('drafts.open')}</ButtonLink></div></div>}
            </div>
        </div>
    );
}
