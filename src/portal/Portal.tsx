import { useEffect, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import './i18n.ts';
import { ApiFailure, isConfigured, patch } from './api.ts';
import { SessionProvider, useMe, useSession } from './session.tsx';
import { Button, ButtonLink, Notice, Waiting } from './ui.tsx';
import { NewPassword, SecondStep, SetUpAccount, SignIn } from './pages/Access.tsx';
import { AddChild, Home } from './pages/Home.tsx';
import { ChildPage } from './pages/Child.tsx';
import { CheckInPage } from './pages/CheckIn.tsx';
import { SharingPage } from './pages/Sharing.tsx';
import { GamesPage, PlayPage, ReplayPage } from './pages/Games.tsx';
import { sendWaiting } from './games/queue.ts';
import { PractisePage, SpeechPage } from './pages/Speech.tsx';
import { showCalm } from './calm.ts';
import { PlanPage } from './pages/Plan.tsx';
import { VisitsPage } from './pages/Visits.tsx';
import { ReportPage } from './pages/Report.tsx';
import { CommunityPage, ModerationPage, QuestionPage } from './pages/Community.tsx';
import { DraftAreasPage } from './pages/Areas.tsx';
import { AccountPage, ClinicPage, SignOut } from './pages/Settings.tsx';

showCalm();

const queries = new QueryClient({
    defaultOptions: { queries: { retry: (count, error) => count < 2 && !(error instanceof ApiFailure && error.status < 500) } }
});

function Frame({ children }: { children: ReactNode }) {
    const { t, i18n } = useTranslation();
    const { session } = useSession();
    const { pathname } = useLocation();
    const me = useMe();
    useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
    // A child playing sees only the game
    if (/\/(games\/play|speech\/practise)\//.test(pathname)) return <main id="main" className="min-h-screen bg-slate-50 text-slate-900">{children}</main>;
    const other = i18n.language === 'hi' ? 'en' : 'hi';
    const switchLanguage = () => {
        void i18n.changeLanguage(other);
        if (session) patch('/me', { locale: other }).catch(() => {}); // the choice is also kept on this device
    };
    return (
        <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
            <a href="#main" className="sr-only focus:not-sr-only focus:p-3">{t('app.skip')}</a>
            <p className="print:hidden bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950">{t('app.testNotice')}</p>
            <header className="print:hidden border-b border-slate-300 bg-white">
                <nav aria-label={t('app.name')} className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 px-4 py-2">
                    <Link to="/app" className="mr-auto text-xl font-bold text-primary-800">{t('app.name')}</Link>
                    <Button look="secondary" lang={other} onClick={switchLanguage}>{other === 'hi' ? 'हिन्दी' : 'English'}</Button>
                    {me.data?.account && !me.data.needsSecondStep
                        ? <ButtonLink look="secondary" to="/app/account">{t('app.account')}</ButtonLink>
                        : session && <SignOut />}
                </nav>
            </header>
            <main id="main" className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">{children}</main>
        </div>
    );
}

const Narrow = ({ children }: { children: ReactNode }) => <div className="mx-auto max-w-md">{children}</div>;

function Gate() {
    const { t } = useTranslation();
    const { session, ready, recovering } = useSession();
    const me = useMe();
    const accountId = me.data?.account?.id;
    useEffect(() => {
        if (!accountId) return;
        const send = () => void sendWaiting(accountId);
        send();
        window.addEventListener('online', send);
        return () => window.removeEventListener('online', send);
    }, [accountId]);
    if (!isConfigured) return <Narrow><Notice>{t('app.notConfigured')} <a className="underline" href="/">{t('app.demo')}</a></Notice></Narrow>;
    if (!ready) return <Waiting />;
    if (!session) return <Narrow><SignIn /></Narrow>;
    if (recovering) return <Narrow><NewPassword /></Narrow>;
    if (!me.data) return <Waiting error={me.error} retry={me.refetch} />;
    if (!me.data.account) return <Narrow><SetUpAccount /></Narrow>;
    if (me.data.needsSecondStep) {
        return <Narrow><div className="space-y-4">{(me.data.roles.length > 0 || me.data.moderator) && <Notice>{t('mfa.required')}</Notice>}<SecondStep onDone={() => queries.invalidateQueries()} /></div></Narrow>;
    }
    return (
        <Routes>
            <Route path="/app" element={<Home />} />
            <Route path="/app/children/new" element={<AddChild />} />
            <Route path="/app/children/:childId" element={<ChildPage />} />
            <Route path="/app/children/:childId/questions" element={<CheckInPage />} />
            <Route path="/app/children/:childId/sharing" element={<SharingPage />} />
            <Route path="/app/children/:childId/games" element={<GamesPage />} />
            <Route path="/app/children/:childId/games/play/:game/:mode" element={<PlayPage />} />
            <Route path="/app/children/:childId/games/rounds/:roundId" element={<ReplayPage />} />
            <Route path="/app/children/:childId/speech" element={<SpeechPage />} />
            <Route path="/app/children/:childId/speech/practise/:targetId" element={<PractisePage />} />
            <Route path="/app/children/:childId/plan" element={<PlanPage />} />
            <Route path="/app/children/:childId/visits" element={<VisitsPage />} />
            <Route path="/app/children/:childId/report" element={<ReportPage />} />
            <Route path="/app/community" element={<CommunityPage />} />
            <Route path="/app/community/:postId" element={<QuestionPage />} />
            <Route path="/app/moderation" element={<ModerationPage />} />
            <Route path="/app/drafts" element={<DraftAreasPage />} />
            <Route path="/app/clinics/:clinicId" element={<ClinicPage />} />
            <Route path="/app/account" element={<AccountPage />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
    );
}

export default function Portal() {
    return (
        <QueryClientProvider client={queries}>
            <SessionProvider>
                <BrowserRouter><Frame><Gate /></Frame></BrowserRouter>
            </SessionProvider>
        </QueryClientProvider>
    );
}
