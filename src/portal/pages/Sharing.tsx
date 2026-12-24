import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, remove, type CareLink, type ConsentDocument, type LogEntry, type Practitioner, type Purpose } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { Camera, CircleCheck, CircleDashed, CircleX, FlaskConical, FolderHeart, History, Mic, ShieldCheck, Stethoscope, UserPlus, type LucideIcon } from 'lucide-react';
import { Button, Chip, Field, Notice, Problem, Section, Select, Title, useProblem, Waiting } from '../ui.tsx';
import { ChildTop, DeleteRecord, useChild, useConsents } from './Child.tsx';

const purposes: Purpose[] = ['care', 'camera', 'voice', 'research'];
const pictures: Record<Purpose, LucideIcon> = { care: FolderHeart, camera: Camera, voice: Mic, research: FlaskConical };
const codeFrom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return String(new FormData(event.currentTarget).get('code'));
};

export function SharingPage() {
    const id = useParams().childId!;
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const child = useChild(id);
    const consents = useConsents(id);
    const documents = useQuery({ queryKey: ['consent-documents'], queryFn: () => get<ConsentDocument[]>('/consent-documents') });
    const team = useQuery({ queryKey: ['child', id, 'team'], queryFn: () => get<CareLink[]>(`/children/${id}/care-links`) });
    const log = useQuery({ queryKey: ['child', id, 'log'], queryFn: () => get<LogEntry[]>(`/children/${id}/access-log`) });
    const refresh = () => cache.invalidateQueries({ queryKey: ['child', id] });

    const [found, setFound] = useState<Practitioner[] | null>(null);
    const decide = useMutation({
        mutationFn: (body: { purpose: Purpose; documentId: string; granted: boolean }) => post(`/children/${id}/consents`, body), onSuccess: refresh
    });
    const search = useMutation({ mutationFn: (code: string) => post<Practitioner[]>('/find-practitioner', { code }), onSuccess: setFound });
    const give = useMutation({
        mutationFn: ({ clinicId, accountId }: Practitioner) => post(`/children/${id}/care-links`, { clinicId, accountId }),
        onSuccess: () => { setFound(null); return refresh(); }
    });
    const end = useMutation({ mutationFn: (link: string) => remove(`/children/${id}/care-links/${link}`), onSuccess: refresh });
    const addGuardian = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/guardians`, body), onSuccess: refresh });

    if (!child.data || !consents.data || !documents.data) return <Waiting error={child.error ?? consents.error ?? documents.error} retry={refresh} />;
    if (!child.data.mine) return <Problem>{t('error.denied')}</Problem>;
    const latest = (purpose: Purpose) => consents.data.find(c => c.purpose === purpose);
    // The newest version, in the person's language if it exists
    const textFor = (purpose: Purpose) => documents.data.filter(d => d.purpose === purpose)
        .sort((a, b) => b.version - a.version || Number(b.locale === i18n.language) - Number(a.locale === i18n.language))[0];

    return (
        <div className="space-y-6">
            <ChildTop child={child.data} />
            <Title>{t('sharing.title')}</Title>

            <Section title={t('sharing.permissions')} icon={ShieldCheck}>
                <Problem>{decide.error && problem(decide.error)}</Problem>
                <ul className="space-y-4">
                    {purposes.map(purpose => {
                        const now = latest(purpose);
                        const Icon = pictures[purpose];
                        const doc = textFor(purpose);
                        const label = t(`sharing.purposes.${purpose}`);
                        const answer = (granted: boolean) => decide.mutate({ purpose, documentId: doc.id, granted });
                        return doc && (
                            <li key={purpose} className="space-y-3 rounded-2xl bg-slate-50 p-5">
                                <div className="flex items-start gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white"><Icon aria-hidden className="size-6" /></span><div className="space-y-2"><h3 className="text-xl font-bold">{label}</h3>
                                <Chip tone={!now ? 'sun' : now.granted ? 'good' : 'plain'} icon={!now ? CircleDashed : now.granted ? CircleCheck : CircleX}>{now ? t(now.granted ? 'sharing.allowed' : 'sharing.refused', { date: formatDate(now.givenAt) }) : t('sharing.undecided')}</Chip></div></div>
                                <details open={!now}>
                                    <summary className="reveal">{t('sharing.read')}</summary>
                                    {doc.locale !== i18n.language && <p className="mb-2">{t('sharing.englishOnly')}</p>}
                                    <p lang={doc.locale} className="whitespace-pre-line rounded-2xl bg-white p-5">{doc.body}</p>
                                </details>
                                <div className="flex flex-wrap gap-2">
                                    {!now?.granted && <Button disabled={decide.isPending} aria-label={`${t('sharing.yes')}: ${label}`} onClick={() => answer(true)}>{t('sharing.yes')}</Button>}
                                    {!now && <Button look="secondary" disabled={decide.isPending} aria-label={`${t('sharing.no')}: ${label}`} onClick={() => answer(false)}>{t('sharing.no')}</Button>}
                                    {now?.granted && <Button look="secondary" disabled={decide.isPending} aria-label={`${t('sharing.withdraw')}: ${label}`} onClick={() => answer(false)}>{t('sharing.withdraw')}</Button>}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </Section>

            <Section title={t('sharing.team')} icon={Stethoscope}>
                <Problem>{(team.error || end.error) && problem(team.error ?? end.error)}</Problem>
                {team.data?.length === 0 && <p>{t('sharing.noTeam')}</p>}
                <ul className="divide-y divide-slate-200">
                    {team.data?.map(link => (
                        <li key={link.id} className="flex items-center justify-between gap-4 py-3">
                            <span><strong className="block">{link.name}</strong>{link.clinicName}</span>
                            <Button look="secondary" disabled={end.isPending} aria-label={t('sharing.endFor', { name: link.name })} onClick={() => end.mutate(link.id)}>{t('sharing.end')}</Button>
                        </li>
                    ))}
                </ul>
                <h3 className="border-t border-slate-200 pt-5 text-xl font-bold">{t('sharing.addTitle')}</h3>
                {!latest('care')?.granted && <Notice>{t('sharing.careNeeded', { purpose: t('sharing.purposes.care') })}</Notice>}
                <form onSubmit={e => search.mutate(codeFrom(e))} className="space-y-3">
                    <Field label={t('sharing.code')} hint={t('sharing.addText')} name="code" minLength={6} maxLength={20} autoComplete="off" required />
                    <Button type="submit" look="secondary" disabled={search.isPending}>{t('sharing.find')}</Button>
                </form>
                <Problem>{search.error || give.error ? problem(search.error ?? give.error) : found?.length === 0 && t('sharing.notFound')}</Problem>
                {found?.map(p => (
                    <div key={p.clinicId + p.role} className="rise space-y-3 rounded-2xl bg-primary-50 p-5">
                        <p><strong className="block text-lg">{p.name}</strong>{t(`clinic.roles.${p.role}`)}, {p.clinicName}</p>
                        <p>{p.registrationNumber ? t('sharing.registration', { number: p.registrationNumber }) : t('sharing.noRegistration')}</p>
                        <Button disabled={give.isPending} onClick={() => give.mutate(p)}>{t('sharing.confirm', { name: p.name })}</Button>
                    </div>
                ))}
            </Section>

            <Section title={t('sharing.family')} icon={UserPlus}>
                <Notice tone="warning">{t('sharing.familyText')}</Notice>
                <form className="space-y-3" onSubmit={e => {
                    const form = e.currentTarget;
                    addGuardian.mutate({ relationship: new FormData(form).get('relationship'), code: codeFrom(e) }, { onSuccess: () => form.reset() });
                }}>
                    <Problem>{addGuardian.error && problem(addGuardian.error)}</Problem>
                    <Field label={t('sharing.code')} name="code" minLength={6} maxLength={20} autoComplete="off" required />
                    <Select label={t('sharing.familyRelationship')} name="relationship" options={t('addChild.relationships', { returnObjects: true })} />
                    <Button type="submit" look="secondary" disabled={addGuardian.isPending}>{t('sharing.familySubmit')}</Button>
                </form>
            </Section>

            <Section title={t('log.title')} icon={History}>
                <p className="text-slate-600">{t('log.note')}</p>
                {log.error && <Problem>{problem(log.error)}</Problem>}
                {log.data?.length === 0 && <p>{t('log.none')}</p>}
                <ul className="max-h-96 divide-y divide-slate-200 overflow-y-auto" tabIndex={0} aria-label={t('log.title')}>
                    {log.data?.map((entry, i) => {
                        const entities = t('log.entities', { returnObjects: true }) as Record<string, string>;
                        const action = t(`log.${entry.action as 'read'}`);
                        const what = entities[entry.entity] ?? entry.entity;
                        return (
                            <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2">
                                <span>{entry.by ?? t('log.someone')}: {i18n.language === 'hi' ? `${what} ${action}` : `${action} ${what}`}</span>
                                <time dateTime={entry.at} className="text-slate-600">{formatDate(entry.at, { dateStyle: 'medium', timeStyle: 'short' })}</time>
                            </li>
                        );
                    })}
                </ul>
            </Section>

            <DeleteRecord child={child.data} />
        </div>
    );
}
