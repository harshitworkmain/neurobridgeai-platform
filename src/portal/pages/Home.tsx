import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { get, post, type ChildSummary, type Role } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { ComingVisits } from './Visits.tsx';
import { useMe } from '../session.tsx';
import { Button, ButtonLink, Field, Problem, Section, Select, Title, useProblem, Waiting } from '../ui.tsx';

type Work = { childId: string; toReview: number; lastAnswers: string | null; lastPractice: string | null };

function ChildList({ items, work = [] }: { items: ChildSummary[]; work?: Work[] }) {
    const { t } = useTranslation();
    return (
        <ul className="grid gap-3 sm:grid-cols-2">
            {items.map(c => ({ c, w: work.find(x => x.childId === c.id) })).sort((a, b) => (b.w?.toReview ?? 0) - (a.w?.toReview ?? 0)).map(({ c, w }) => (
                <li key={c.id}>
                    <Link to={`/app/children/${c.id}`} className="block rounded-lg border border-slate-400 p-4 hover:bg-primary-50">
                        <span className="block text-lg font-semibold text-primary-800">{c.name}</span>
                        <span className="text-slate-600">{t('home.born', { month: formatDate(c.birthMonth, { month: 'long', year: 'numeric' }) })}</span>
                        {c.deleteOn && <span className="block font-semibold text-red-800">{t('erase.on', { date: formatDate(c.deleteOn) })}</span>}
                        {!!w?.toReview && <span className="block font-semibold text-red-800">{t('home.toReview', { n: w.toReview })}</span>}
                        {w?.lastAnswers && <span className="block text-slate-600">{t('home.lastAnswers', { date: formatDate(w.lastAnswers) })}</span>}
                        {w?.lastPractice && <span className="block text-slate-600">{t('home.lastPractice', { date: formatDate(w.lastPractice) })}</span>}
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
    const work = useQuery({ queryKey: ['worklist'], queryFn: () => get<Work[]>('/worklist'), enabled: professional });
    if (!children.data || !me.data?.account) return <Waiting error={children.error} retry={children.refetch} />;
    const { account, roles } = me.data;
    const own = children.data.filter(c => c.mine);
    const patients = children.data.filter(c => !c.mine);
    return (
        <div className="space-y-6">
            <Title>{t('home.greeting', { name: account.displayName })}</Title>
            <ComingVisits />
            {professional && (
                <Section title={t('home.patients')}>
                    {patients.length ? <ChildList items={patients} work={work.data} /> : <p>{t('home.noPatients', { code: account.code })}</p>}
                </Section>
            )}
            {roles.filter(r => r.role === 'clinic_admin').map(r => (
                <Section key={r.clinicId} title={r.clinicName}>
                    <ButtonLink look="secondary" to={`/app/clinics/${r.clinicId}`}>{t('clinic.manage')}</ButtonLink>
                </Section>
            ))}
            {(own.length > 0 || roles.length === 0) && (
                <Section title={t('home.children')}>
                    {own.length ? <ChildList items={own} /> : <p>{t('home.none')}</p>}
                    <ButtonLink look={own.length ? 'secondary' : 'primary'} to="/app/children/new">{t('home.add')}</ButtonLink>
                </Section>
            )}
            <div className="flex flex-wrap gap-3">
                <ButtonLink look="secondary" to="/app/community">{t('community.open')}</ButtonLink>
                {professional && <ButtonLink look="secondary" to="/app/drafts">{t('drafts.open')}</ButtonLink>}
            </div>
        </div>
    );
}

export function AddChild() {
    const { t } = useTranslation();
    const problem = useProblem();
    const navigate = useNavigate();
    const cache = useQueryClient();
    const [today] = useState(() => new Date().toLocaleDateString('en-CA'));
    const save = useMutation({
        mutationFn: (body: unknown) => post<{ id: string }>('/children', body),
        onSuccess: async ({ id }) => {
            await cache.invalidateQueries({ queryKey: ['children'] });
            navigate(`/app/children/${id}`, { replace: true });
        }
    });
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        save.mutate({
            name: form.get('name'), birthDate: form.get('birthDate'), relationship: form.get('relationship'), homeLanguages: form.getAll('languages')
        });
    }
    return (
        <form onSubmit={submit} className="max-w-xl space-y-5">
            <Title>{t('addChild.title')}</Title>
            <Problem>{save.error && problem(save.error)}</Problem>
            <Field label={t('addChild.name')} name="name" maxLength={100} autoComplete="off" required />
            <Field label={t('addChild.birthDate')} hint={t('addChild.birthHint')} name="birthDate" type="date" max={today} required />
            <Select label={t('addChild.relationship')} name="relationship" options={t('addChild.relationships', { returnObjects: true })} />
            <fieldset>
                <legend className="mb-1 font-medium">{t('addChild.languages')}</legend>
                <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
                    {Object.entries(t('addChild.languageNames', { returnObjects: true })).map(([value, label]) => (
                        <label key={value} className="flex min-h-11 items-center gap-2">
                            <input type="checkbox" name="languages" value={value} className="size-5" /> {label}
                        </label>
                    ))}
                </div>
            </fieldset>
            <Button type="submit" disabled={save.isPending}>{t('addChild.submit')}</Button>
        </form>
    );
}
