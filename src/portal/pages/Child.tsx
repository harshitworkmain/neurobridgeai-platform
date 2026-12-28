import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck, Bot, CalendarDays, Check, CircleHelp, FileText, Gamepad2, HeartPulse, ListChecks, MessageCircleQuestion, Mic, Plus, ShieldCheck, Stethoscope, Trash2, UserRound, type LucideIcon } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useParams } from 'react-router-dom';
import { get, post, remove, type CheckIn, type Child, type Consent } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { questionsOf, useCheckIns, useInstruments } from '../Ideas.tsx';
import { countConcerns } from '../screening.ts';
import { WeekSummary } from '../Week.tsx';
import { Avatar, Back, Button, ButtonLink, Chip, Empty, Field, Notice, Problem, Section, Select, Title, useProblem, Waiting } from '../ui.tsx';

export const useChild = (id: string) => useQuery({ queryKey: ['child', id], queryFn: () => get<Child>(`/children/${id}`) });
export const useConsents = (id: string) => useQuery({ queryKey: ['child', id, 'consents'], queryFn: () => get<Consent[]>(`/children/${id}/consents`) });

type Diagnosis = Child['diagnoses'][number];
/** Listed ones in the reader's language, others as the professional wrote them */
export const diagnosisName = (t: TFunction<'texts'>, d: Diagnosis) => {
    const name = d.codeSystem === 'icd-11' ? t(`child.conditions.${d.code as '6A02'}`, { defaultValue: d.label }) : d.label;
    return d.diagnosedOn ? `${name} (${formatDate(d.diagnosedOn)})` : name;
};

/** The way back, and the other parts of the same record. */
export function ChildTop({ child }: { child: Child }) {
    const { t } = useTranslation();
    const base = `/app/children/${child.id}`;
    const row = useRef<HTMLElement>(null);
    // On a phone the chosen part may be out of sight at the end of the row
    useEffect(() => {
        const here = row.current?.querySelector<HTMLElement>('[aria-current]');
        if (here) row.current!.scrollLeft = here.offsetLeft - 40;
    }, []);
    const parts: [string, string, boolean][] = [
        ['games', t('games.title'), true], ['speech', t('speech.title'), child.packs.some(p => p.key === 'speech')], ['plan', t('plan.title'), true], ['day', t('day.title'), true],
        ['visits', t('visits.title'), true], ['timeline', t('timeline.title'), true], ['report', t('report.tab'), true], ['models', t('models.tab'), !child.mine], ['sharing', t('sharing.permissions'), child.mine]
    ];
    return (
        <div className="space-y-2 print:hidden">
            <Back to={base}>{t('checkIn.toChild', { name: child.name })}</Back>
            <nav ref={row} aria-label={t('app.parts')} className="scroll-row relative -mx-4 px-4 sm:mx-0 sm:px-0">
                {parts.filter(p => p[2]).map(([to, label]) => (
                    <NavLink key={to} to={`${base}/${to}`} className={({ isActive }) => `inline-flex min-h-11 items-center rounded-full px-4 font-semibold ${isActive ? 'bg-primary-700 text-white' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-100'}`}>{label}</NavLink>
                ))}
            </nav>
        </div>
    );
}

const advice: Record<CheckIn['advice'], [LucideIcon, string, string]> = {
    urgent: [Stethoscope, 'bg-sun-100', 'bg-sun-400 text-slate-900'],
    monitor: [MessageCircleQuestion, 'bg-sky-soft', 'bg-white text-slate-900'],
    routine: [Check, 'bg-primary-50', 'bg-primary-700 text-white'],
    incomplete: [CircleHelp, 'bg-slate-100', 'bg-white text-slate-900']
};
/** Every level has its own picture and words, so colour is never the only sign. */
export function Advice({ level }: { level: CheckIn['advice'] }) {
    const { t } = useTranslation();
    const [Icon, ground, mark] = advice[level];
    return (
        <div className={`flex gap-4 rounded-2xl p-5 ${ground}`}>
            <span className={`grid size-12 shrink-0 place-items-center rounded-full ${mark}`}><Icon aria-hidden className="size-6" /></span>
            <div className="min-w-0"><p className="font-display text-2xl font-bold leading-tight">{t(`advice.${level}`)}</p><p className="mt-1">{t(`advice.${level}Text`)}</p></div>
        </div>
    );
}

/** Asks for the child's name, because this cannot be undone once the waiting time is over. */
export function DeleteRecord({ child }: { child: Child }) {
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const [typed, setTyped] = useState('');
    const path = `/children/${child.id}/deletion`;
    const change = useMutation({ mutationFn: (wanted: boolean) => wanted ? post(path, {}) : remove(path), onSuccess: () => cache.invalidateQueries() });
    const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    if (child.deleteOn) {
        return (
            <Section title={t('erase.waitingTitle')} icon={Trash2}>
                <Notice tone="warning">{t('erase.waiting', { name: child.name, date: formatDate(child.deleteOn) })}</Notice>
                <Problem>{change.error && problem(change.error)}</Problem>
                <Button disabled={change.isPending} onClick={() => change.mutate(false)}>{t('erase.stop')}</Button>
            </Section>
        );
    }
    return (
        <Section title={t('erase.title')} icon={Trash2}>
            <p>{t('erase.text')}</p>
            <form className="max-w-md space-y-4" onSubmit={e => { e.preventDefault(); change.mutate(true, { onSuccess: () => setTyped('') }); }}>
                <Problem>{change.error && problem(change.error)}</Problem>
                <Field label={t('erase.type', { name: child.name })} name="confirm" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} />
                <Button type="submit" look="danger" disabled={change.isPending || !same(typed, child.name)}>{t('erase.button')}</Button>
            </form>
        </Section>
    );
}

function Tile({ to, icon: Icon, title, text, action, tint }: { to: string; icon: LucideIcon; title: string; text: string; action: string; tint: string }) {
    return (
        <Link to={to} className="lift grid h-full grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1 rounded-3xl bg-white p-4 sm:flex sm:flex-col sm:items-start sm:gap-3 sm:p-5">
            <span className={`row-span-3 grid size-14 place-items-center rounded-2xl text-slate-900 ${tint}`}><Icon aria-hidden className="size-7" /></span>
            <span className="font-display text-2xl font-bold leading-tight">{title}</span>
            <span className="text-slate-600">{text}</span>
            <span className="inline-flex items-center gap-2 font-semibold sm:mt-auto sm:pt-2 text-primary-700"><span className="sweep">{action}</span><ArrowRight aria-hidden className="size-5" /></span>
        </Link>
    );
}

export function ChildPage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const child = useChild(id);
    const consents = useConsents(id);
    const checkIns = useCheckIns(id);
    const instruments = useInstruments();
    const packs = useQuery({ queryKey: ['packs'], queryFn: () => get<{ key: string; status: string }[]>('/packs') });
    const refresh = () => cache.invalidateQueries({ queryKey: ['child', id] });
    const addPack = useMutation({ mutationFn: (packKey: string) => post(`/children/${id}/packs`, { packKey }), onSuccess: refresh });
    const addDiagnosis = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/diagnoses`, body), onSuccess: refresh });

    const check = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/guardian-checks`, body), onSuccess: refresh });
    const [condition, setCondition] = useState('');
    const [monthAgo] = useState(() => Date.now() - 30 * 24 * 3600 * 1000);

    const failed = child.error ?? consents.error ?? checkIns.error;
    if (!child.data || !consents.data || !checkIns.data) return <Waiting error={failed} retry={refresh} />;
    const { name, mine } = child.data;
    const area = (key: string) => t(`child.areaNames.${key as 'autism'}`);
    const top = (
        <header className="flex items-center gap-5">
            <Avatar id={id} name={name} big />
            <div className="min-w-0 space-y-2">
                <Title><span className="[overflow-wrap:anywhere]">{name}</span></Title>
                <p className="flex flex-wrap items-center gap-2 text-slate-600">{t('home.born', { month: formatDate(child.data.birthMonth, { month: 'long', year: 'numeric' }) })}{child.data.packs.map(p => <Chip key={p.key} tone="good">{area(p.key)}</Chip>)}</p>
            </div>
        </header>
    );
    if (child.data.deleteOn) {
        return <div className="space-y-6">{top}<DeleteRecord child={child.data} /><ButtonLink look="secondary" to="report">{t('report.open')}</ButtonLink></div>;
    }
    const allowed = consents.data.find(c => c.purpose === 'care')?.granted ?? false;
    const recent = checkIns.data.some(c => c.advice !== 'incomplete' && new Date(c.createdAt).getTime() > monthAgo);
    // Only sets of answers that gave a result, and to the same questions, can be compared with one another
    const concerns = (c: CheckIn) => instruments.data ? countConcerns(questionsOf(instruments.data, c), c.answers) : null;
    const [newest, earlier] = checkIns.data.filter(c => c.advice !== 'incomplete');
    const more = newest && earlier && newest === checkIns.data[0] && newest.instrument === earlier.instrument && (concerns(newest) ?? 0) > (concerns(earlier) ?? 0);
    const count = (c: CheckIn) => instruments.data && t('results.count', { n: concerns(c), total: questionsOf(instruments.data, c).filter(q => c.answers[q.id]).length });
    const languages = t('addChild.languageNames', { returnObjects: true }) as Record<string, string>;
    const [text, action] = !allowed ? (mine
        ? [t('child.needsConsent', { name }), <ButtonLink look="sun" to="sharing">{t('child.toConsent')}<ArrowRight aria-hidden className="size-5" /></ButtonLink>]
        : [t('child.waitingConsent'), null])
        : recent
            ? [t('child.allDone'), <ButtonLink look="secondary" to="questions">{t('child.again')}</ButtonLink>]
            : [t('child.needsCheckIn', { name }), <ButtonLink look="sun" to="questions">{t('child.toCheckIn')}<ArrowRight aria-hidden className="size-5" /></ButtonLink>];

    function submitDiagnosis(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const typed = String(data.get('label') ?? '').trim();
        const what = condition === 'other' ? { codeSystem: 'text', code: typed.slice(0, 40), label: typed }
            : { codeSystem: 'icd-11', code: condition, label: t(`child.conditions.${condition as '6A02'}`, { lng: 'en' }) };
        addDiagnosis.mutate({ ...what, diagnosedOn: data.get('diagnosedOn') || null }, { onSuccess: () => { form.reset(); setCondition(''); } });
    }

    return (
        <div className="space-y-6 lg:space-y-8">
            {top}
            <section aria-labelledby="next" className="on-dark rise flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-primary-800 p-6 text-white sm:p-8">
                <div className="min-w-0 flex-1 basis-72"><h2 id="next" className="text-lg font-semibold text-sun-200">{t('child.nextStep')}</h2><p className="mt-1 font-display text-2xl font-semibold leading-snug sm:text-3xl">{text}</p></div>
                {action}
            </section>
            {allowed && (
                <ul className={`grid gap-3 sm:gap-4 ${child.data.packs.some(p => p.key === 'speech') ? 'sm:grid-cols-6 *:sm:col-span-2 *:nth-[-n+2]:sm:col-span-3' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
                    <li><Tile to="games" icon={Gamepad2} tint="bg-sun-200" title={t('games.title')} text={t('tiles.games')} action={t('games.choose')} /></li>
                    {child.data.packs.some(p => p.key === 'speech') && <li><Tile to="speech" icon={Mic} tint="bg-kite-100" title={t('speech.title')} text={t('tiles.speech')} action={t('speech.open')} /></li>}
                    <li><Tile to="plan" icon={ListChecks} tint="bg-leaf-soft" title={t('plan.title')} text={t('tiles.plan')} action={t('plan.open')} /></li>
                    <li><Tile to="visits" icon={CalendarDays} tint="bg-sky-soft" title={t('visits.title')} text={t('tiles.visits')} action={t('visits.open')} /></li>
                    <li><Tile to="report" icon={FileText} tint="bg-lilac-soft" title={t('report.tab')} text={t('tiles.report')} action={t('report.open')} /></li>
                </ul>
            )}
            {allowed && <WeekSummary childId={id} />}
            {allowed && !child.data.mine && (
                <Section title={t('models.tab')} icon={Bot}>
                    <p className="text-slate-600">{t('tiles.models')}</p>
                    <ButtonLink look="secondary" to="models">{t('models.open')}</ButtonLink>
                </Section>
            )}
            <Section title={t('child.results')} icon={HeartPulse}>
                {checkIns.data.length === 0 && <Empty icon={MessageCircleQuestion}>{t('child.noResults')}</Empty>}
                {checkIns.data[0] && <><p className="text-slate-600">{formatDate(checkIns.data[0].createdAt)}</p><Advice level={checkIns.data[0].advice} /><p>{count(checkIns.data[0])}</p>{more && <Notice tone="warning">{t('results.more', { before: concerns(earlier), now: concerns(newest) })}</Notice>}<p>{checkIns.data[0].reviews[0] ? t(`results.verdicts.${checkIns.data[0].reviews[0].verdict}`) : t('results.none')}</p><ButtonLink look="secondary" to={`results/${checkIns.data[0].id}`}>{t('results.open')}</ButtonLink></>}
                {checkIns.data.length > 1 && (
                    <ul className="divide-y divide-slate-200">
                        {checkIns.data.slice(1).map(c => {
                            const Icon = advice[c.advice][0];
                            return <li key={c.id} className="flex items-center gap-3 py-3"><Icon aria-hidden className="size-5 shrink-0 text-slate-600" /><Link className="flex min-h-11 flex-1 items-center font-semibold underline" to={`results/${c.id}`}>{t(`advice.${c.advice}`)}</Link><span className="text-right text-slate-600">{formatDate(c.createdAt)}<span className="block text-sm">{count(c)}</span></span></li>;
                        })}
                    </ul>
                )}
            </Section>
            <Section title={t('child.about')} icon={UserRound}>
                <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                    <div><dt className="text-sm text-slate-600">{t('child.languages')}</dt><dd className="font-semibold">{child.data.homeLanguages.map(l => languages[l] ?? l).join(', ') || '—'}</dd></div>
                    <div><dt className="text-sm text-slate-600">{t('child.guardians')}</dt><dd className="space-y-1 font-semibold">{child.data.guardians.map(g => <span key={g.accountId} className="flex flex-wrap items-center gap-2">{g.name}{g.checked && <Chip tone="good" icon={BadgeCheck}>{t('identity.checked', { clinic: g.checked.clinicName })}</Chip>}</span>)}</dd></div>
                    <div><dt className="text-sm text-slate-600">{t('child.areas')}</dt><dd className="font-semibold">{child.data.packs.map(p => area(p.key)).join(', ') || t('child.noAreas')}</dd></div>
                    <div>
                        <dt className="text-sm text-slate-600">{t('child.diagnoses')}</dt>
                        <dd className="font-semibold">{child.data.diagnoses.map(d => diagnosisName(t, d)).join(', ') || t('child.noDiagnoses')}</dd>
                    </div>
                </dl>
                <Problem>{addPack.error && problem(addPack.error)}</Problem>
                <div className="flex flex-wrap gap-2">
                    {packs.data?.filter(p => p.status === 'active' && !child.data.packs.some(x => x.key === p.key)).map(p => (
                        <Button key={p.key} look="secondary" disabled={addPack.isPending} onClick={() => addPack.mutate(p.key)}><Plus aria-hidden className="size-5" />{t('child.addArea', { area: area(p.key) })}</Button>
                    ))}
                </div>
            </Section>
            {mine
                ? <ButtonLink look="secondary" to="sharing"><ShieldCheck aria-hidden className="size-5" />{t('sharing.title')}</ButtonLink>
                : (
                    <Section title={t('child.addDiagnosis')} icon={Stethoscope}>
                        <form onSubmit={submitDiagnosis} className="space-y-5">
                            <Problem>{addDiagnosis.error && problem(addDiagnosis.error)}</Problem>
                            <div className="grid gap-5 sm:grid-cols-2">
                                <Select label={t('child.diagnosis')} required options={{ '': t('app.choose'), ...t('child.conditions', { returnObjects: true }) }} value={condition} onChange={e => setCondition(e.target.value)} />
                                {condition === 'other' && <Field label={t('child.otherDiagnosis')} name="label" maxLength={200} required />}
                                <Field label={t('child.diagnosedOn')} name="diagnosedOn" type="date" />
                            </div>
                            <Button type="submit" disabled={addDiagnosis.isPending}>{t('app.save')}</Button>
                        </form>
                    </Section>
                )}
            {!mine && child.data.guardians.some(g => !g.checked) && (
                <Section title={t('identity.title')} icon={BadgeCheck}>
                    <p>{t('identity.text')}</p>
                    <form className="space-y-5" onSubmit={e => { e.preventDefault(); check.mutate(Object.fromEntries(new FormData(e.currentTarget))); }}>
                        <Problem>{check.error && problem(check.error)}</Problem>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Select label={t('identity.who')} name="guardianId" options={Object.fromEntries(child.data.guardians.filter(g => !g.checked).map(g => [g.accountId, g.name]))} />
                            <Select label={t('identity.document')} name="document" required defaultValue="" options={{ '': t('app.choose'), ...t('identity.documents', { returnObjects: true }) }} />
                        </div>
                        <Button type="submit" disabled={check.isPending}>{t('identity.save')}</Button>
                    </form>
                </Section>
            )}
        </div>
    );
}
