import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, remove, type CheckIn, type Child, type Consent } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { Button, ButtonLink, Field, Notice, Problem, Section, Title, useProblem, Waiting } from '../ui.tsx';

export const useChild = (id: string) => useQuery({ queryKey: ['child', id], queryFn: () => get<Child>(`/children/${id}`) });
export const useConsents = (id: string) => useQuery({ queryKey: ['child', id, 'consents'], queryFn: () => get<Consent[]>(`/children/${id}/consents`) });

export function Advice({ level }: { level: CheckIn['advice'] }) {
    const { t } = useTranslation();
    return (
        <div className={`rounded-lg border-l-4 p-4 ${level === 'urgent' ? 'border-red-700 bg-red-50' : level === 'monitor' ? 'border-amber-600 bg-amber-50' : 'border-slate-500 bg-slate-50'}`}>
            <p className="text-lg font-semibold">{t(`advice.${level}`)}</p>
            <p>{t(`advice.${level}Text`)}</p>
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
            <Section title={t('erase.waitingTitle')}>
                <Notice tone="warning">{t('erase.waiting', { name: child.name, date: formatDate(child.deleteOn) })}</Notice>
                <Problem>{change.error && problem(change.error)}</Problem>
                <Button disabled={change.isPending} onClick={() => change.mutate(false)}>{t('erase.stop')}</Button>
            </Section>
        );
    }
    return (
        <Section title={t('erase.title')}>
            <p>{t('erase.text')}</p>
            <form className="space-y-3" onSubmit={e => { e.preventDefault(); change.mutate(true, { onSuccess: () => setTyped('') }); }}>
                <Problem>{change.error && problem(change.error)}</Problem>
                <Field label={t('erase.type', { name: child.name })} name="confirm" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} />
                <Button type="submit" look="danger" disabled={change.isPending || !same(typed, child.name)}>{t('erase.button')}</Button>
            </form>
        </Section>
    );
}

export function ChildPage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const child = useChild(id);
    const consents = useConsents(id);
    const checkIns = useQuery({ queryKey: ['child', id, 'check-ins'], queryFn: () => get<CheckIn[]>(`/children/${id}/assessments`) });
    const packs = useQuery({ queryKey: ['packs'], queryFn: () => get<{ key: string; status: string }[]>('/packs') });
    const refresh = () => cache.invalidateQueries({ queryKey: ['child', id] });
    const addPack = useMutation({ mutationFn: (packKey: string) => post(`/children/${id}/packs`, { packKey }), onSuccess: refresh });
    const addDiagnosis = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/diagnoses`, body), onSuccess: refresh });

    const [monthAgo] = useState(() => Date.now() - 30 * 24 * 3600 * 1000);

    const failed = child.error ?? consents.error ?? checkIns.error;
    if (!child.data || !consents.data || !checkIns.data) return <Waiting error={failed} retry={refresh} />;
    const { name, mine } = child.data;
    if (child.data.deleteOn) {
        return (
            <div className="space-y-6">
                <Title>{name}</Title>
                <DeleteRecord child={child.data} />
                <ButtonLink look="secondary" to="report">{t('report.open')}</ButtonLink>
            </div>
        );
    }
    const allowed = consents.data.find(c => c.purpose === 'care')?.granted ?? false;
    const recent = checkIns.data.some(c => c.advice !== 'incomplete' && new Date(c.createdAt).getTime() > monthAgo);
    const area = (key: string) => t(`child.areaNames.${key as 'autism'}`);
    const languages = t('addChild.languageNames', { returnObjects: true }) as Record<string, string>;

    function submitDiagnosis(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const label = String(data.get('label')).trim();
        addDiagnosis.mutate({ codeSystem: 'text', code: label.slice(0, 40), label, diagnosedOn: data.get('diagnosedOn') || null }, { onSuccess: () => form.reset() });
    }

    return (
        <div className="space-y-6">
            <Title>{name}</Title>
            <Section title={t('child.nextStep')}>
                {!allowed ? (mine
                    ? <><p>{t('child.needsConsent', { name })}</p><ButtonLink to="sharing">{t('child.toConsent')}</ButtonLink></>
                    : <p>{t('child.waitingConsent')}</p>)
                    : recent
                        ? <><p>{t('child.allDone')}</p><ButtonLink look="secondary" to="questions">{t('child.again')}</ButtonLink></>
                        : <><p>{t('child.needsCheckIn', { name })}</p><ButtonLink to="questions">{t('child.toCheckIn')}</ButtonLink></>}
            </Section>
            {allowed && <Section title={t('games.title')}><ButtonLink look="secondary" to="games">{t('games.choose')}</ButtonLink></Section>}
            {allowed && child.data.packs.some(p => p.key === 'speech') && <Section title={t('speech.title')}><ButtonLink look="secondary" to="speech">{t('speech.open')}</ButtonLink></Section>}
            {allowed && (
                <div className="flex flex-wrap gap-3">
                    <ButtonLink look="secondary" to="plan">{t('plan.open')}</ButtonLink>
                    <ButtonLink look="secondary" to="visits">{t('visits.open')}</ButtonLink>
                    <ButtonLink look="secondary" to="report">{t('report.open')}</ButtonLink>
                </div>
            )}
            <Section title={t('child.results')}>
                {checkIns.data.length === 0 && <p>{t('child.noResults')}</p>}
                {checkIns.data[0] && <><p className="text-slate-600">{formatDate(checkIns.data[0].createdAt)}</p><Advice level={checkIns.data[0].advice} /></>}
                {checkIns.data.length > 1 && (
                    <ul className="divide-y divide-slate-300">
                        {checkIns.data.slice(1).map(c => (
                            <li key={c.id} className="flex justify-between gap-4 py-2"><span>{t(`advice.${c.advice}`)}</span><span className="text-slate-600">{formatDate(c.createdAt)}</span></li>
                        ))}
                    </ul>
                )}
            </Section>
            <Section title={t('child.about')}>
                <dl className="grid gap-4 sm:grid-cols-2">
                    <div><dt className="text-slate-600">{t('child.languages')}</dt><dd>{child.data.homeLanguages.map(l => languages[l] ?? l).join(', ') || '—'}</dd></div>
                    <div><dt className="text-slate-600">{t('child.guardians')}</dt><dd>{child.data.guardians.map(g => g.name).join(', ')}</dd></div>
                    <div><dt className="text-slate-600">{t('child.areas')}</dt><dd>{child.data.packs.map(p => area(p.key)).join(', ') || t('child.noAreas')}</dd></div>
                    <div>
                        <dt className="text-slate-600">{t('child.diagnoses')}</dt>
                        <dd>{child.data.diagnoses.map(d => d.diagnosedOn ? `${d.label} (${formatDate(d.diagnosedOn)})` : d.label).join(', ') || t('child.noDiagnoses')}</dd>
                    </div>
                </dl>
                <Problem>{addPack.error && problem(addPack.error)}</Problem>
                <div className="flex flex-wrap gap-2">
                    {packs.data?.filter(p => p.status === 'active' && !child.data.packs.some(x => x.key === p.key)).map(p => (
                        <Button key={p.key} look="secondary" disabled={addPack.isPending} onClick={() => addPack.mutate(p.key)}>{t('child.addArea', { area: area(p.key) })}</Button>
                    ))}
                </div>
            </Section>
            {mine
                ? <ButtonLink look="secondary" to="sharing">{t('sharing.title')}</ButtonLink>
                : (
                    <Section title={t('child.addDiagnosis')}>
                        <form onSubmit={submitDiagnosis} className="space-y-4">
                            <Problem>{addDiagnosis.error && problem(addDiagnosis.error)}</Problem>
                            <Field label={t('child.diagnosis')} name="label" maxLength={200} required />
                            <Field label={t('child.diagnosedOn')} name="diagnosedOn" type="date" />
                            <Button type="submit" disabled={addDiagnosis.isPending}>{t('app.save')}</Button>
                        </form>
                    </Section>
                )}
        </div>
    );
}
