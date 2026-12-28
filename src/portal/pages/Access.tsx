/** Everything before the records: signing in, a new account, the second step, and a first name. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { isConfigured, post, supabase } from '../api.ts';
import { guestEnded } from '../guest.ts';
import { LookAround } from '../LookAround.tsx';
import { MailCheck } from 'lucide-react';
import { Button, Field, Notice, Problem, Title, useProblem } from '../ui.tsx';
import { useSession } from '../session.tsx';

const read = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
};
const back = () => `${window.location.origin}/app`;

/** The first page: sign in, or look around with made-up people. */
export function Welcome() {
    const { t } = useTranslation();
    return (
        <>
            {guestEnded() && <div role="status" className="mb-6"><Notice>{t('guest.over')}</Notice></div>}
            {isConfigured ? <SignIn /> : <div className="space-y-4"><Title>{t('app.name')}</Title><Notice>{t('app.notConfigured')}</Notice></div>}
            <LookAround />
        </>
    );
}

function SignIn() {
    const { t } = useTranslation();
    const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
    const [sentTo, setSentTo] = useState('');
    const [problem, setProblem] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        const { email, password } = read(event);
        setProblem('');
        setBusy(true);
        const { error } = mode === 'in' ? await supabase.auth.signInWithPassword({ email, password })
            : mode === 'up' ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: back() } })
                : await supabase.auth.resetPasswordForEmail(email, { redirectTo: back() });
        setBusy(false);
        if (!error) return void (mode !== 'in' && setSentTo(email));
        setProblem(error.code === 'email_not_confirmed' ? t('signIn.unconfirmed')
            : error.code === 'weak_password' ? t('signIn.weak')
                : error.code === 'invalid_credentials' ? t('signIn.wrong')
                    : error.status === 429 ? t('error.busy')
                        : error.status ? t('error.general') : t('error.offline'));
    }

    if (sentTo) {
        return (
            <div className="space-y-5" role="status">
                <span className="grow grid size-20 place-items-center rounded-3xl bg-sun-200"><MailCheck aria-hidden className="size-9" /></span>
                <Title>{t('signIn.checkEmail')}</Title>
                <p>{t(mode === 'up' ? 'signIn.checkEmailText' : 'signIn.forgotSent', { email: sentTo })}</p>
                <Button look="secondary" onClick={() => { setSentTo(''); setMode('in'); }}>{t('app.back')}</Button>
            </div>
        );
    }
    const go = (next: typeof mode) => { setMode(next); setProblem(''); };
    return (
        <form onSubmit={submit} className="space-y-6">
            <Title>{t(mode === 'in' ? 'signIn.title' : mode === 'up' ? 'signIn.signUpTitle' : 'signIn.forgotTitle')}</Title>
            <Problem>{problem}</Problem>
            <Field label={t('signIn.email')} name="email" type="email" autoComplete="email" required />
            {mode !== 'forgot' && <Field key={mode} label={t('signIn.password')} name="password" type="password" required
                autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                {...(mode === 'up' && { minLength: 12, hint: t('signIn.passwordHint') })} />}
            <Button type="submit" disabled={busy} className="w-full">
                {t(mode === 'in' ? 'signIn.submit' : mode === 'up' ? 'signIn.signUpSubmit' : 'signIn.forgotSubmit')}
            </Button>
            <div className="flex flex-col gap-2 border-t border-slate-200 pt-6">
                <Button look="secondary" onClick={() => go(mode === 'in' ? 'up' : 'in')}>{t(mode === 'in' ? 'signIn.toSignUp' : 'signIn.toSignIn')}</Button>
                {mode === 'in' && <Button look="quiet" onClick={() => go('forgot')}>{t('signIn.forgot')}</Button>}
            </div>
        </form>
    );
}

export function NewPassword() {
    const { t } = useTranslation();
    const { endRecovery } = useSession();
    const [problem, setProblem] = useState('');
    async function submit(event: FormEvent<HTMLFormElement>) {
        const { error } = await supabase.auth.updateUser({ password: read(event).password });
        if (error) setProblem(t(error.code === 'weak_password' ? 'signIn.weak' : 'error.general'));
        else endRecovery();
    }
    return (
        <form onSubmit={submit} className="space-y-6">
            <Title>{t('signIn.newTitle')}</Title>
            <Problem>{problem}</Problem>
            <Field label={t('signIn.password')} hint={t('signIn.passwordHint')} name="password" type="password" autoComplete="new-password" minLength={12} required />
            <Button type="submit">{t('signIn.newSubmit')}</Button>
        </form>
    );
}

export function SetUpAccount() {
    const { t, i18n } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const save = useMutation({
        mutationFn: (displayName: string) => post('/me', { displayName, locale: i18n.language }),
        onSuccess: () => cache.invalidateQueries({ queryKey: ['me'] })
    });
    return (
        <form onSubmit={e => save.mutate(read(e).name)} className="space-y-6">
            <Title>{t('setUp.title')}</Title>
            <p>{t('setUp.text')}</p>
            <Problem>{save.error && problem(save.error)}</Problem>
            <Field label={t('setUp.name')} name="name" autoComplete="name" maxLength={100} required />
            <Button type="submit" disabled={save.isPending}>{t('setUp.submit')}</Button>
        </form>
    );
}

/** Asks for the second step, or sets it up first. Supabase keeps the secret; we never see it. */
export function SecondStep({ onDone }: { onDone: () => unknown }) {
    const { t } = useTranslation();
    const [factorId, setFactorId] = useState('');
    const [setup, setSetup] = useState<{ uri: string; secret: string } | null>(null);
    const [problem, setProblem] = useState('');
    const started = useRef(false);

    useEffect(() => {
        if (started.current) return; // StrictMode runs effects twice, and each run would make a new factor
        started.current = true;
        void (async () => {
            const { data, error } = await supabase.auth.mfa.listFactors();
            if (error) return setProblem(t('error.general'));
            if (data.totp[0]) return setFactorId(data.totp[0].id);
            // A half-finished earlier try would block a new one
            await Promise.all(data.all.filter(f => f.status === 'unverified').map(f => supabase.auth.mfa.unenroll({ factorId: f.id })));
            const made = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Neurobridge' });
            if (made.error) return setProblem(t('error.general'));
            setFactorId(made.data.id);
            setSetup({ uri: made.data.totp.uri, secret: made.data.totp.secret });
        })();
    }, [t]);

    async function submit(event: FormEvent<HTMLFormElement>) {
        const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: read(event).code.trim() });
        if (error) return setProblem(t('mfa.wrong'));
        try {
            await onDone();
        } catch {
            setProblem(t('error.general'));
        }
    }
    return (
        <form onSubmit={submit} className="space-y-6">
            <Title>{t(setup ? 'mfa.setUp' : 'mfa.title')}</Title>
            {setup ? (
                <>
                    <p>{t('mfa.scan')}</p>
                    <div className="inline-block rounded-2xl bg-white p-4 ring-1 ring-slate-300"><QRCodeSVG value={setup.uri} size={192} title={t('mfa.setUp')} /></div>
                    <p>{t('mfa.manual')} <code className="break-all font-mono">{setup.secret}</code></p>
                </>
            ) : <p>{t('mfa.enterText')}</p>}
            <Problem>{problem}</Problem>
            <Field label={t('mfa.code')} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\s*[0-9]{6}\s*" required />
            <Button type="submit" disabled={!factorId}>{t('mfa.submit')}</Button>
        </form>
    );
}
