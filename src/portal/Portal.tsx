import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FlaskConical, House, Languages, MessagesSquare, UserRound, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import './portal.css';
import './i18n.ts';
import { ApiFailure, patch } from './api.ts';
import { useGuest } from './guest.ts';
import { GuestBar } from './LookAround.tsx';
import { SessionProvider, useMe, useSession } from './session.tsx';
import { Button, Notice, Offline, Waiting, Words } from './ui.tsx';
import { NewPassword, SecondStep, SetUpAccount, Welcome } from './pages/Access.tsx';
import { Home } from './pages/Home.tsx';
import { ChildPage } from './pages/Child.tsx';
import { sendWaiting } from './games/queue.ts';
import { showCalm } from './calm.ts';
import { Scene } from './Scene.tsx';
import { SignOut } from './SignOut.tsx';

document.documentElement.classList.add('nb');
showCalm();

/** The first screens come at once. The others are fetched when needed, or quietly beforehand on a good connection. */
const parts = {
    add: () => import('./pages/AddChild.tsx'), checkIn: () => import('./pages/CheckIn.tsx'), sharing: () => import('./pages/Sharing.tsx'), games: () => import('./pages/Games.tsx'),
    speech: () => import('./pages/Speech.tsx'), plan: () => import('./pages/Plan.tsx'), day: () => import('./pages/Day.tsx'), visits: () => import('./pages/Visits.tsx'), report: () => import('./pages/Report.tsx'),
    call: () => import('./pages/Call.tsx'), timeline: () => import('./pages/Timeline.tsx'), result: () => import('./pages/Result.tsx'),
    community: () => import('./pages/Community.tsx'), areas: () => import('./pages/Areas.tsx'), settings: () => import('./pages/Settings.tsx'), models: () => import('./pages/Models.tsx')
};
const AddChild = lazy(() => parts.add().then(m => ({ default: m.AddChild })));
const CheckInPage = lazy(() => parts.checkIn().then(m => ({ default: m.CheckInPage })));
const SharingPage = lazy(() => parts.sharing().then(m => ({ default: m.SharingPage })));
const GamesPage = lazy(() => parts.games().then(m => ({ default: m.GamesPage })));
const PlayPage = lazy(() => parts.games().then(m => ({ default: m.PlayPage })));
const ReplayPage = lazy(() => parts.games().then(m => ({ default: m.ReplayPage })));
const SpeechPage = lazy(() => parts.speech().then(m => ({ default: m.SpeechPage })));
const PractisePage = lazy(() => parts.speech().then(m => ({ default: m.PractisePage })));
const PlanPage = lazy(() => parts.plan().then(m => ({ default: m.PlanPage })));
const DayPage = lazy(() => parts.day().then(m => ({ default: m.DayPage })));
const VisitsPage = lazy(() => parts.visits().then(m => ({ default: m.VisitsPage })));
const ReportPage = lazy(() => parts.report().then(m => ({ default: m.ReportPage })));
const CallPage = lazy(() => parts.call().then(m => ({ default: m.CallPage })));
const TimelinePage = lazy(() => parts.timeline().then(m => ({ default: m.TimelinePage })));
const ResultPage = lazy(() => parts.result().then(m => ({ default: m.ResultPage })));
const CommunityPage = lazy(() => parts.community().then(m => ({ default: m.CommunityPage })));
const QuestionPage = lazy(() => parts.community().then(m => ({ default: m.QuestionPage })));
const ModerationPage = lazy(() => parts.community().then(m => ({ default: m.ModerationPage })));
const DraftAreasPage = lazy(() => parts.areas().then(m => ({ default: m.DraftAreasPage })));
const AccountPage = lazy(() => parts.settings().then(m => ({ default: m.AccountPage })));
const ModelsPage = lazy(() => parts.models().then(m => ({ default: m.ModelsPage })));
const ClinicPage = lazy(() => parts.settings().then(m => ({ default: m.ClinicPage })));

const queries = new QueryClient({
    defaultOptions: { queries: { retry: (count, error) => count < 2 && !(error instanceof ApiFailure && error.status < 500) } }
});

/** If a screen breaks or cannot be fetched, the person can try again instead of facing a blank page. */
class Catch extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        // Loading the page again is the only way to fetch a missing part a second time
        return this.state.failed ? <Waiting error={new TypeError('screen')} retry={() => window.location.reload()} /> : this.props.children;
    }
}

const TopNotice = () => {
    const { t } = useTranslation();
    const guest = useGuest();
    return guest ? <GuestBar guest={guest} /> : <p className="flex items-center justify-center gap-2 bg-sun-100 px-4 py-2 text-center text-sm font-semibold text-sun-900 print:hidden"><FlaskConical aria-hidden className="size-4 shrink-0" />{t('app.testNotice')}</p>;
};
function Logo({ light = false }: { light?: boolean }) {
    const { t } = useTranslation();
    return (
        <Link to="/app" className={`flex min-h-11 items-center gap-3 font-display text-2xl font-bold ${light ? 'text-white' : 'text-primary-800'}`}>
            <svg viewBox="0 0 40 40" aria-hidden className="size-10"><rect width="40" height="40" rx="12" fill="#0b5659" /><circle cx="25" cy="17" r="7" fill="#ffbe3d" /><path d="M4 30C12 17 28 17 36 30" fill="none" stroke="#fff6e3" strokeWidth="4" strokeLinecap="round" /><path d="M13 23V31M20 21V31M27 23V31" stroke="#fff6e3" strokeWidth="2.5" strokeLinecap="round" /></svg>
            {t('app.name')}
        </Link>
    );
}
function LanguageButton() {
    const { i18n } = useTranslation();
    const { session } = useSession();
    const other = i18n.language === 'hi' ? 'en' : 'hi';
    return (
        <Button look="quiet" lang={other} className="px-3!" onClick={() => {
            void i18n.changeLanguage(other);
            if (session) patch('/me', { locale: other }).catch(() => {}); // the choice is also kept on this device
        }}><Languages aria-hidden className="size-5" />{other === 'hi' ? 'हिन्दी' : 'English'}</Button>
    );
}

function Tabs({ side = false }: { side?: boolean }) {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const items: [string, LucideIcon, string, boolean][] = [
        ['/app', House, t('app.home'), pathname === '/app' || pathname.startsWith('/app/children')],
        ['/app/community', MessagesSquare, t('community.title'), /^\/app\/(community|moderation)/.test(pathname)],
        ['/app/account', UserRound, t('app.account'), pathname === '/app/account']
    ];
    return items.map(([to, Icon, label, here]) => side
        ? <Link key={to} to={to} aria-current={here ? 'page' : undefined} className={`flex min-h-12 items-center gap-3 rounded-xl px-4 font-semibold ${here ? 'bg-primary-700 text-white' : 'text-slate-700 hover:bg-slate-100'}`}><Icon aria-hidden className="size-5" />{label}</Link>
        : (
            <Link key={to} to={to} aria-current={here ? 'page' : undefined} className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-sm font-semibold ${here ? 'text-primary-800' : 'text-slate-600'}`}>
                <span className={`grid h-8 w-16 place-items-center rounded-full ${here ? 'bg-primary-100' : ''}`}><Icon aria-hidden className="size-5" /></span>{label}
            </Link>
        ));
}

function Frame({ children }: { children: ReactNode }) {
    const { t } = useTranslation();
    const { session } = useSession();
    const { pathname } = useLocation();
    const me = useMe();
    useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
    // A child playing sees only the game, and a parent answering sees only the question
    if (/\/(games\/play|speech\/practise)\//.test(pathname) || /\/(questions|children\/new|call)$/.test(pathname) && me.data?.account && !me.data.needsSecondStep) {
        return <main id="main" className="min-h-dvh bg-slate-50 text-slate-900">{children}</main>;
    }
    const skip = <a href="#main" className="sr-only rounded-xl bg-white font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:p-4">{t('app.skip')}</a>;
    const inside = session && (!me.data || (me.data.account && !me.data.needsSecondStep));
    if (!inside) {
        return (
            <div className="min-h-dvh bg-white text-slate-900 lg:grid lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
                {skip}
                <div className="on-dark relative h-80 overflow-hidden bg-primary-800 p-4 text-white sm:h-80 lg:sticky lg:top-0 lg:h-dvh lg:p-10">
                    <Scene slice="xMidYMid" className="absolute inset-x-0 bottom-0 h-[calc(100%-4rem)] w-full lg:h-[calc(100%-13rem)]" />
                    <div className="relative"><Logo light /></div>
                    <p className="relative mt-5 hidden max-w-xl font-display text-4xl font-bold leading-[1.1] lg:block xl:text-5xl"><Words text={t('welcome.line')} /></p>
                </div>
                <div className="flex min-h-[calc(100dvh-20rem)] flex-col lg:min-h-dvh">
                    <TopNotice /><Offline />
                    <div className="flex justify-end gap-2 p-3"><LanguageButton />{session && <SignOut />}</div>
                    <main id="main" className="mx-auto w-full max-w-md flex-1 px-5 pb-16 pt-4 lg:pt-[8vh]">{children}</main>
                </div>
            </div>
        );
    }
    return (
        <div className="min-h-dvh bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] print:block">
            {skip}
            <header className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-slate-200 bg-white p-5 lg:flex print:hidden!">
                <Logo />
                <nav aria-label={t('app.menu')} className="space-y-1"><Tabs side /></nav>
                <div className="mt-auto"><LanguageButton /></div>
            </header>
            <div className="flex min-h-dvh min-w-0 flex-col pb-20 lg:pb-0 print:block print:pb-0">
                <TopNotice /><Offline />
                <header className="flex items-center justify-between bg-white px-4 py-2 lg:hidden print:hidden"><Logo /><LanguageButton /></header>
                <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 lg:py-10">{children}</main>
            </div>
            <nav aria-label={t('app.menu')} className="fixed inset-x-0 bottom-0 z-20 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"><Tabs /></nav>
        </div>
    );
}

function Gate() {
    const { t } = useTranslation();
    const { session, ready, recovering } = useSession();
    const me = useMe();
    const { pathname } = useLocation();
    const accountId = me.data?.account?.id;
    useEffect(() => {
        if (!accountId) return;
        const send = () => void sendWaiting(accountId);
        send();
        window.addEventListener('online', send);
        const again = setInterval(send, 60_000);
        // Someone saving data gets each part only when it is opened
        const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
        const timer = setTimeout(() => { if (!saving) Object.values(parts).forEach(part => part().catch(() => {})); }, 3000);
        return () => { window.removeEventListener('online', send); clearInterval(again); clearTimeout(timer); };
    }, [accountId]);
    if (!ready) return <Waiting />;
    if (!session) return <Welcome />;
    if (recovering) return <NewPassword />;
    if (!me.data) return <Waiting error={me.error} retry={me.refetch} />;
    if (!me.data.account) return <SetUpAccount />;
    if (me.data.needsSecondStep) {
        return <div className="space-y-6">{(me.data.roles.length > 0 || me.data.moderator) && <Notice>{t('mfa.required')}</Notice>}<SecondStep onDone={() => queries.invalidateQueries()} /></div>;
    }
    return (
        <Catch key={accountId + pathname}>
            <Suspense fallback={<Waiting />}>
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
                    <Route path="/app/children/:childId/day" element={<DayPage />} />
                    <Route path="/app/children/:childId/visits" element={<VisitsPage />} />
                    <Route path="/app/children/:childId/visits/:visitId/call" element={<CallPage />} />
                    <Route path="/app/children/:childId/timeline" element={<TimelinePage />} />
                    <Route path="/app/children/:childId/results/:visitId" element={<ResultPage />} />
                    <Route path="/app/children/:childId/report" element={<ReportPage />} />
                    <Route path="/app/children/:childId/models" element={<ModelsPage />} />
                    <Route path="/app/community" element={<CommunityPage />} />
                    <Route path="/app/community/:postId" element={<QuestionPage />} />
                    <Route path="/app/moderation" element={<ModerationPage />} />
                    <Route path="/app/drafts" element={<DraftAreasPage />} />
                    <Route path="/app/clinics/:clinicId" element={<ClinicPage />} />
                    <Route path="/app/account" element={<AccountPage />} />
                    <Route path="*" element={<Navigate to="/app" replace />} />
                </Routes>
            </Suspense>
        </Catch>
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
