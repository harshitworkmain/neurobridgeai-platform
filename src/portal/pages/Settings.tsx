import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { get, patch, post, supabase, type StaffMember } from '../api.ts';
import { useMe } from '../session.tsx';
import { Button, CalmSwitch, Field, Problem, Section, Select, Title, useProblem, Waiting } from '../ui.tsx';
import { SecondStep } from './Access.tsx';

export function SignOut() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    return (
        <Button look="secondary" onClick={async () => {
            await supabase.auth.signOut();
            navigate('/app'); // so the next person does not land on this one's page
        }}>{t('app.signOut')}</Button>
    );
}

export function AccountPage() {
    const { t } = useTranslation();
    const me = useMe();
    const [settingUp, setSettingUp] = useState(false);
    const factors = useQuery({
        queryKey: ['factors'], queryFn: async () => {
            const { data, error } = await supabase.auth.mfa.listFactors();
            if (error) throw error;
            return data.totp.length;
        }
    });
    if (!me.data?.account) return <Waiting />;
    if (settingUp) return <SecondStep onDone={async () => {
        // From now on the server refuses this account without the second step
        await patch('/me', { requiresSecondStep: true });
        setSettingUp(false);
        void factors.refetch();
    }} />;
    return (
        <div className="space-y-6">
            <Title>{t('account.title')}</Title>
            <Section title={t('account.yourCode')}>
                <p className="font-mono text-2xl font-bold tracking-widest">{me.data.account.code}</p>
                <p>{t('account.codeText')}</p>
            </Section>
            <Section title={t('mfa.title')}>
                {factors.data === undefined ? <Waiting error={factors.error} retry={factors.refetch} />
                    : factors.data > 0 ? <p>{t('mfa.on')}</p>
                        : <><p>{t('mfa.off')}</p><Button onClick={() => setSettingUp(true)}>{t('mfa.setUp')}</Button></>}
            </Section>
            <Section title={t('calm.section')}><CalmSwitch /></Section>
            <SignOut />
        </div>
    );
}

export function ClinicPage() {
    const id = useParams().clinicId!;
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const me = useMe();
    const staff = useQuery({ queryKey: ['clinic', id], queryFn: () => get<StaffMember[]>(`/clinics/${id}/staff`) });
    const refresh = () => cache.invalidateQueries({ queryKey: ['clinic', id] });
    const add = useMutation({ mutationFn: (body: unknown) => post(`/clinics/${id}/staff`, body), onSuccess: refresh });
    const end = useMutation({ mutationFn: ({ accountId, role }: StaffMember) => post(`/clinics/${id}/staff/end`, { accountId, role }), onSuccess: refresh });
    const clinic = me.data?.roles.find(r => r.clinicId === id && r.role === 'clinic_admin');
    if (!clinic) return <Problem>{t('error.denied')}</Problem>;
    if (!staff.data) return <Waiting error={staff.error} retry={staff.refetch} />;
    const { clinician, therapist } = t('clinic.roles', { returnObjects: true });
    return (
        <div className="space-y-6">
            <Title>{clinic.clinicName}</Title>
            <Section title={t('clinic.staff')}>
                <Problem>{end.error && problem(end.error)}</Problem>
                <ul className="divide-y divide-slate-300">
                    {staff.data.map(m => (
                        <li key={m.accountId + m.role} className="flex items-center justify-between gap-4 py-3">
                            <span><strong className="block">{m.name}</strong>{t(`clinic.roles.${m.role}`)}</span>
                            {m.role !== 'clinic_admin' && <Button look="danger" disabled={end.isPending} aria-label={t('clinic.endFor', { name: m.name })} onClick={() => end.mutate(m)}>{t('clinic.end')}</Button>}
                        </li>
                    ))}
                </ul>
            </Section>
            <Section title={t('clinic.add')}>
                <p>{t('clinic.addText')}</p>
                <form className="space-y-4" onSubmit={e => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const { code, role, registration } = Object.fromEntries(new FormData(form)) as Record<string, string>;
                    add.mutate({ code, role, registrationNumber: registration.trim() || null }, { onSuccess: () => form.reset() });
                }}>
                    <Problem>{add.error && problem(add.error)}</Problem>
                    <Field label={t('sharing.code')} name="code" minLength={6} maxLength={20} autoComplete="off" required />
                    <Select label={t('clinic.role')} name="role" options={{ clinician, therapist }} />
                    <Field label={t('clinic.registration')} name="registration" maxLength={60} autoComplete="off" />
                    <Button type="submit" disabled={add.isPending}>{t('clinic.submit')}</Button>
                </form>
            </Section>
        </div>
    );
}
