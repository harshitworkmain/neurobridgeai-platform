import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AudioLines, BookOpen, Bot, Brain, CalendarClock, Circle, Eye, Flower2, Gauge, Hand, History, Images, Moon, PersonStanding, Pause, Pencil, Play, RefreshCw, Smile, Sparkles, SpellCheck, Star, Timer, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router-dom';
import { get, post } from '../api.ts';
import { NineDots, useLooks, type Eyes } from '../Eyes.tsx';
import { BodyCamera, type Body } from '../bodyCamera.ts';
import { BodyCheck } from '../BodyCheck.tsx';
import { canFollowEyes } from '../gaze.ts';
import { GAZE_GAMES } from '../gaze.logic.ts';
import { StoryBox } from '../StoryBox.tsx';
import { chances, checkerInputs, centile, pauseInputs, proposeByAbility, proposeLevel, realChange, suggestsBreak, tableRow, withModel, ABILITY_ROUNDS, type OwnModels, type Past } from '../games/own.ts';
import { LONGEST, MOST_EVENTS, nextLevel, stateAt, withChance, type Act, type Chosen, type EndReason, type Game, type GameEvent, type Mode } from '../games/engine.ts';
import { games, type GameKey } from '../games/index.ts';
import { isWaiting, keep, sendWaiting, type Round } from '../games/queue.ts';
import { formatDate } from '../i18n.ts';
import { useMe } from '../session.tsx';
import { isCalm, useCalm } from '../calm.ts';
import { Back, Button, ButtonLink, CalmSwitch, Chip, Empty, Field, Notice, Section, Title, Waiting } from '../ui.tsx';
import { ChildTop, useChild, useConsents } from './Child.tsx';

type Choice = Omit<Chosen, 'ruleLevel' | 'levelByChance' | 'levelProbability'> & Pick<Round, 'ruleLevel' | 'levelByChance' | 'levelProbability' | 'levelModel'>;
export type SavedRound = Omit<Round, 'events' | 'device'> & { device: Omit<Round['device'], 'calm'> & { calm?: boolean }; gameKey: GameKey; createdAt: string };
type FullRound = SavedRound & { events: GameEvent[] };
const useRounds = (childId: string) => useQuery({ queryKey: ['child', childId, 'games'], queryFn: () => get<SavedRound[]>(`/children/${childId}/games`) });
/** Models that learned from play on this platform. A server without them answers with empty lists, and the hand-written rules decide. */
const useOwn = () => useQuery({ queryKey: ['own-models'], queryFn: async () => (await get<{ own: OwnModels }>('/models')).own, staleTime: 3_600_000, retry: false });
/** As the training rows count age: whole months of 30.4375 days */
const monthsOld = (birthMonth: string, at: string | number = Date.now()) => Math.floor((new Date(at).getTime() - new Date(birthMonth).getTime()) / (86_400_000 * 30.4375));
const ROUNDS_A_DAY = 8;
const playedToday = (rounds: SavedRound[] = []) => { const today = new Date().toDateString(); return rounds.filter(r => new Date(r.createdAt).toDateString() === today).length; };
const IDLE = 90_000;
/** Every child gets the same round in Measure mode */
const MEASURE_SEED = 20_261_224;

/** A picture and a colour for each game, the same on its card and its first screen */
const covers: Record<GameKey, [LucideIcon, string]> = {
    memory: [Brain, 'bg-lilac-soft'], day: [CalendarClock, 'bg-sun-200'], bubbles: [Circle, 'bg-sky-soft'], stars: [Star, 'bg-sun-200'], listen: [AudioLines, 'bg-kite-100'],
    story: [BookOpen, 'bg-leaf-soft'], look: [Eye, 'bg-sky-soft'], copy: [Hand, 'bg-kite-100'], switch: [RefreshCw, 'bg-lilac-soft'], rhyme: [Bot, 'bg-leaf-soft'],
    names: [Images, 'bg-sun-200'], trace: [Pencil, 'bg-sky-soft'], garden: [Flower2, 'bg-leaf-soft'], mirror: [Smile, 'bg-kite-100'], letters: [SpellCheck, 'bg-lilac-soft'], moves: [PersonStanding, 'bg-sky-soft']
};

/** Saves which games the page shows, and which one is then chosen. A lost note is no harm, so nobody hears of a failure. */
function useMenu(childId: string, open: boolean, calm: boolean, shown: GameKey[], moved: GameKey[]) {
    const note = useRef<{ id: string; about: string; openedAt: string } | null>(null);
    const sending = useRef<Promise<unknown>>(Promise.resolve());
    const save = (chosen: GameKey | null, chosenMode: Mode | null) => {
        const { id, openedAt } = note.current!;
        const body = { id, shown, moved, calm, openedAt, chosen, chosenMode };
        sending.current = sending.current.then(() => post(`/children/${childId}/game-menus`, body)).catch(() => {});
    };
    useEffect(() => {
        const about = `${childId} ${calm}`; // switching Calm Mode shows another list
        if (!open || note.current?.about === about) return;
        note.current = { id: crypto.randomUUID(), about, openedAt: new Date().toISOString() };
        save(null, null);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the lists follow from calm
    }, [childId, open, calm]);
    return (key: GameKey, mode: Mode) => { if (note.current) save(key, mode); };
}

export function GamesPage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const child = useChild(id);
    const consents = useConsents(id);
    const rounds = useRounds(id);
    const calm = useCalm();
    const lively = (key: GameKey) => calm && !!(games[key] as Game<unknown>).lively;
    const keys = Object.keys(games) as GameKey[];
    const shown = keys.filter(k => !lively(k)), moved = keys.filter(lively);
    const allowed = consents.data?.find(c => c.purpose === 'care')?.granted;
    const choose = useMenu(id, !!(child.data && rounds.data && allowed), calm, shown, moved);
    if (!child.data || !consents.data || !rounds.data) return <Waiting error={child.error ?? consents.error ?? rounds.error} retry={rounds.refetch} />;
    const list = (keys: GameKey[]) => (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {keys.map(key => { const [Icon, tint] = covers[key]; return (
                <li key={key} className="lift flex flex-col overflow-hidden rounded-3xl bg-white">
                    <div aria-hidden className={`relative h-28 overflow-hidden ${tint}`}>
                        <Icon className="absolute -bottom-7 -right-3 size-36 text-white/60" strokeWidth={1.5} /><Icon className="absolute left-5 top-6 size-16 text-slate-900" strokeWidth={1.75} />
                    </div>
                    <div className="flex flex-1 flex-col gap-3 p-5">
                    <div><p className="text-sm font-semibold text-primary-700">{t(`games.skills.${key}`)}</p><h3 className="text-2xl font-bold">{t(`games.names.${key}`)}</h3></div>
                    <p className="text-slate-600">{t(`games.how.${key}`)}</p>
                    <div className="mt-auto flex gap-2 pt-2">
                        {!(games[key] as Game<unknown>).measureOnly && <ButtonLink to={`play/${key}/play`} onClick={() => choose(key, 'play')} aria-label={`${t('games.play')}: ${t(`games.names.${key}`)}`}><Play aria-hidden className="size-5" />{t('games.play')}</ButtonLink>}
                        {!(games[key] as Game<unknown>).unscored && <ButtonLink look={(games[key] as Game<unknown>).measureOnly ? 'primary' : 'secondary'} to={`play/${key}/measure`} onClick={() => choose(key, 'measure')} aria-label={`${t('games.measure')}: ${t(`games.names.${key}`)}`}>{t('games.measure')}</ButtonLink>}
                    </div>
                    </div>
                </li>
            ); })}
        </ul>
    );
    return (
        <div className="space-y-6">
            <ChildTop child={child.data} />
            <Title>{t('games.title')}</Title>
            {!allowed && <Notice>{t('games.needsConsent')}</Notice>}
            {playedToday(rounds.data) >= ROUNDS_A_DAY && <Notice tone="warning">{t('games.enough')}</Notice>}
            {allowed && (
                <section aria-labelledby="choose" className="space-y-6">
                    <div className="lift grid gap-5 rounded-3xl bg-white p-5 sm:p-6 md:grid-cols-3">
                        <CalmSwitch />
                        <p className="flex gap-3"><Play aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-700" /><span><strong>{t('games.play')}:</strong> {t('games.playText')}</span></p>
                        <p className="flex gap-3"><Timer aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-700" /><span><strong>{t('games.measure')}:</strong> {t('games.measureText')}</span></p>
                    </div>
                    <h2 id="choose" className="text-3xl font-bold">{t('games.choose')}</h2>
                    {list(shown)}
                    {calm && <details><summary className="reveal">{t('calm.lively')}</summary>{list(moved)}</details>}
                </section>
            )}
            <Section title={t('games.history')} icon={History}>
                {rounds.data.length === 0 && <Empty icon={Sparkles}>{t('games.noHistory')}</Empty>}
                <ul className="divide-y divide-slate-200">
                    {rounds.data.map(r => {
                        const label = t('games.round', { game: t(`games.names.${r.gameKey}`), level: r.level });
                        const when = formatDate(r.startedAt, { dateStyle: 'medium', timeStyle: 'short' });
                        return (
                            <li key={r.id} className="flex items-center gap-4 py-3">
                                <Cover game={r.gameKey} />
                                <span className="min-w-0 flex-1"><strong className="block">{label}</strong>{t(`games.${r.mode}`)}, {t(`games.ends.${r.endReason}`)}, {when}</span>
                                <ButtonLink look="secondary" to={`rounds/${r.id}`} aria-label={`${t('games.watch')}: ${label}, ${when}`}>{t('games.watch')}</ButtonLink>
                            </li>
                        );
                    })}
                </ul>
            </Section>
        </div>
    );
}

function Cover({ game }: { game: GameKey }) {
    const [Icon, tint] = covers[game];
    return <span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-2xl ${tint}`}><Icon className="size-6" /></span>;
}

export function PlayPage() {
    const { childId, game: key, mode } = useParams() as { childId: string; game: GameKey; mode: Mode };
    const game = games[key] as Game<unknown> | undefined;
    const { t } = useTranslation();
    const me = useMe();
    const rounds = useRounds(childId);
    /** Opened from the screening, which has its own way back and is not held up by the eight rounds a day */
    const screening = useSearchParams()[0].get('from') === 'screening';
    const back = screening ? { to: `/app/children/${childId}/questions`, label: t('screening.back') } : { to: `/app/children/${childId}/games`, label: t('games.toGames') };
    const [run, setRun] = useState<{ choice: Choice; n: number } | null>(null);
    const [preparing, setPreparing] = useState(false);
    const accountId = me.data!.account!.id;
    const cache = useQueryClient();
    /** A grown-up allowed more for today */
    const [more, setMore] = useState(screening);
    const [asking, setAsking] = useState(false);
    /** The break model thinks the next round would be given up */
    const [tired, setTired] = useState(false);
    const own = useOwn();
    const child = useChild(childId);
    const consents = useConsents(childId);
    /** Off until a grown-up asks for it, on a computer, after the family agreed to the camera */
    const [follow, setFollow] = useState(screening);
    const [dots, setDots] = useState(false);
    const [checking, setChecking] = useState(false);
    const [eyes, setEyes] = useState<Eyes | null>(null);
    // The camera goes off with the page
    useEffect(() => () => eyes?.close(), [eyes]);
    /** In the screening the grown-up sees first whether the camera finds the child */
    const [body, setBody] = useState<Body | null>(null);
    const [without, setWithout] = useState(false);
    useEffect(() => () => body?.close(), [body]);
    const ageMonths = child.data ? monthsOld(child.data.birthMonth) : null;
    if (!game || (mode === 'play' ? game.measureOnly : mode !== 'measure' || game.unscored)) return <div className="p-6"><Waiting error={new Error('unknown game')} /></div>;

    async function chooseLevel(): Promise<Choice> {
        if (mode === 'measure') return { level: game!.measureLevel, levelReason: 'measure', ruleLevel: null, levelByChance: null, levelProbability: null };
        try {
            await sendWaiting(accountId); // so the round just played counts
            const list = (await rounds.refetch({ throwOnError: true })).data!.filter(r => r.gameKey === key && r.mode === 'play' && r.gameVersion === game!.version);
            const [last] = list;
            if (!last) return withChance(nextLevel());
            // A saved round never changes, so each is fetched once
            const scored = async (id: string) => {
                const r = await cache.fetchQuery({ queryKey: ['child', childId, 'games', id], queryFn: () => get<FullRound>(`/children/${childId}/games/${id}`), staleTime: Infinity });
                return { ...r, success: game!.success(stateAt(game!, r.seed, r.level, r.events)) };
            };
            const full = await scored(last.id), { success } = full;
            const rule = nextLevel({ unscored: game!.unscored, level: full.level, finished: full.endReason === 'finished', success });
            // A trained model for this game proposes the level instead, where it was judged better than the rule on families it had not seen
            const model = own.data?.level.find(m => m.variant === key);
            if (model && ageMonths !== null && full.endReason === 'finished' && !game!.unscored) {
                if (model.kind !== 'ability') return withModel(model.id, rule, proposeLevel(model, rule.level, { level: full.level, success }, list.length, ageMonths));
                // This kind goes by the child's newest rounds together. The last one counts always, the others when the child finished them without help.
                const others = list.slice(1).filter(r => r.endReason === 'finished' && r.helped !== true).slice(0, ABILITY_ROUNDS - 1);
                const history = [...(await Promise.all(others.map(r => scored(r.id)))).reverse(), full];
                return withModel(model.id, rule, proposeByAbility(model, rule.level, history, ageMonths));
            }
            return withChance(rule);
        } catch {
            return withChance({ level: 1, levelReason: 'offline' });
        }
    }
    const camera = consents.data?.find(c => c.purpose === 'camera');
    const offered = GAZE_GAMES.includes(game.key) && canFollowEyes() && !!camera?.granted && camera.eyes;
    const enough = !more && playedToday(rounds.data) >= ROUNDS_A_DAY;
    async function start() {
        if (enough) return setRun(null);
        if (offered && follow && !eyes) return setDots(true);
        if (screening && key === 'moves' && camera?.granted && !body && !without) return setChecking(true);
        return begin();
    }
    async function begin() {
        window.speechSynthesis?.getVoices(); // some browsers load voices only after the first ask
        setPreparing(true);
        const chosen = await chooseLevel();
        setPreparing(false);
        if (!more && own.data?.pause && ageMonths !== null) {
            const past: Past[] = (cache.getQueryData<SavedRound[]>(['child', childId, 'games']) ?? [])
                .map(r => ({ game: r.gameKey, mode: r.mode, level: r.level, finished: r.endReason === 'finished', at: new Date(r.createdAt).getTime() / 60_000 })).reverse();
            if (suggestsBreak(own.data.pause, pauseInputs(past, Date.now() / 60_000, { game: key, mode, level: chosen.level }, ageMonths))) {
                setTired(true);
                return setRun(null);
            }
        }
        setRun({ choice: chosen, n: (run?.n ?? 0) + 1 });
    }
    if (dots) return <NineDots onReady={found => { setEyes(found); setDots(false); void begin(); }} onSkip={() => { setFollow(false); setDots(false); }} />;
    if (checking) return <BodyCheck onReady={found => { setBody(found); setChecking(false); void begin(); }} onSkip={() => { setWithout(true); setChecking(false); void begin(); }} />;
    if (run) {
        return (
            <BodyCamera value={body}>
                <Running key={run.n} eyes={eyes} game={game} mode={mode} childId={childId} accountId={accountId} choice={run.choice} back={back}
                    onAgain={start} onEnd={() => { setBody(null); setEyes(screening ? null : eyes); }} onSaved={() => cache.invalidateQueries({ queryKey: ['child', childId, 'games'] })} />
            </BodyCamera>
        );
    }
    const [Icon, tint] = covers[key];
    if (enough || tired) {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center gap-7 bg-sun-100 p-6 text-center">
                <span className="grow grid size-32 place-items-center rounded-full bg-sun-400"><Moon aria-hidden className="size-16" strokeWidth={1.5} /></span>
                <Title>{t('games.breakTitle')}</Title>
                <p className="max-w-md text-2xl leading-snug">{t(enough ? 'games.breakText' : 'games.restText')}</p>
                <ButtonLink to={back.to}>{back.label}</ButtonLink>
                <Button look="quiet" onClick={() => setAsking(true)}>{t('games.more')}</Button>
                {asking && <GrownUp title={t('games.more')} text={t('games.moreText')} yes={t('games.allow')} no={t('app.cancel')} onYes={() => { setAsking(false); setMore(true); setTired(false); }} onNo={() => setAsking(false)} />}
            </div>
        );
    }
    return (
        <div className={`relative isolate flex min-h-dvh flex-col items-center justify-center gap-7 overflow-hidden p-6 text-center ${tint}`}>
            <Icon aria-hidden className="absolute -bottom-[12vmin] -right-[10vmin] -z-10 size-[80vmin] text-white/50" strokeWidth={1} />
            <span className="grow grid size-32 place-items-center rounded-[2.5rem] bg-white"><Icon aria-hidden className="size-16" strokeWidth={1.75} /></span>
            <Title>{t(`games.names.${key}`)}</Title>
            <p className="max-w-md text-2xl leading-snug">{t(`games.how.${key}`)}</p>
            {offered && (
                <label className="flex min-h-14 max-w-md items-center gap-3 rounded-2xl bg-white px-4 py-2 text-left">
                    <input type="checkbox" checked={follow} onChange={e => setFollow(e.target.checked)} className="size-6 shrink-0 accent-primary-700" />
                    <span><strong>{t('eyes.offer')}</strong><span className="block text-sm">{t('eyes.offerText')}</span></span>
                </label>
            )}
            <Button className="min-h-20 min-w-56 rounded-3xl! text-3xl!" disabled={preparing} onClick={start}>{t('games.start')}</Button>
            <ButtonLink look="secondary" to={back.to}>{back.label}</ButtonLink>
        </div>
    );
}

type RunProps = {
    eyes: Eyes | null; game: Game<unknown>; mode: Mode; childId: string; accountId: string; choice: Choice; back: { to: string; label: string };
    onAgain: () => void; /** The last touch is saved, so no camera is needed any more */ onEnd: () => void; onSaved: () => void;
};

function Running({ eyes, game, mode, childId, accountId, choice, back, onAgain, onEnd, onSaved }: RunProps) {
    const { t, i18n } = useTranslation();
    const [round] = useState<Round>(() => ({
        id: crypto.randomUUID(), gameKey: game.key, gameVersion: game.version, mode, ...choice,
        seed: mode === 'measure' ? MEASURE_SEED : crypto.getRandomValues(new Uint32Array(1))[0] >>> 1,
        startedAt: new Date().toISOString(), endReason: 'closed', helped: null, events: [],
        device: {
            width: window.innerWidth, height: window.innerHeight, pixelRatio: window.devicePixelRatio,
            touch: navigator.maxTouchPoints > 0, language: i18n.language, frameMs: null, calm: isCalm()
        }
    }));
    const [state, setState] = useState(() => game.start(round.seed, round.level));
    const [now, setNow] = useState(0);
    const [ended, setEnded] = useState<EndReason | null>(null);
    const [stopping, setStopping] = useState(false);
    const [sent, setSent] = useState<'no' | 'waiting' | 'yes'>('no');
    // The loop below runs outside React's drawing, so it keeps its own copy of what is going on
    const live = useRef({ events: [] as GameEvent[], ended: null as Round | null, state, start: 0, over: false, lastTouch: 0, frames: 0 });

    const finish = (reason: EndReason) => {
        const l = live.current;
        if (l.over) return;
        l.over = true;
        const passed = performance.now() - l.start;
        l.ended = { ...round, events: l.events, endReason: reason, device: { ...round.device, frameMs: l.frames ? Math.round(passed / l.frames * 10) / 10 : null } };
        keep(accountId, childId, l.ended, false);
        setStopping(false);
        setEnded(reason);
        onEnd();
    };
    const record = (time: number, type: string, data: GameEvent['data']) => {
        const l = live.current;
        const last = l.events.at(-1)?.t ?? 0;
        const event = { t: Math.max(last, Math.round(time)), type, data }; // never out of order, even if the clock and the touch disagree by a moment
        l.events.push(event);
        l.state = game.apply(l.state, event);
        setState(l.state);
        keep(accountId, childId, { ...round, events: l.events }, true);
        if (game.done(l.state)) finish('finished');
        // The server takes no longer round, so one that never comes to its end is closed while it can still be saved
        else if (l.events.length >= MOST_EVENTS || event.t >= LONGEST) finish('stopped');
    };
    /** Things that were due before this moment happen first. */
    const catchUp = (time: number) => {
        const l = live.current;
        for (let due = game.next(l.state); due && due.at <= time && !l.over; due = game.next(l.state)) record(due.at, due.type, {});
    };
    const act: Act = (type, data, event) => {
        const l = live.current;
        if (l.over || !l.start) return;
        const time = (event?.timeStamp || performance.now()) - l.start;
        l.lastTouch = performance.now();
        catchUp(time);
        if (l.over) return;
        const place: GameEvent['data'] = event && 'clientX' in event ? { px: Math.round(event.clientX / window.innerWidth * 1e4) / 1e4, py: Math.round(event.clientY / window.innerHeight * 1e4) / 1e4 } : {};
        record(time, type, { ...data, ...place });
    };

    useEffect(() => {
        const l = live.current;
        l.start ||= performance.now();
        l.lastTouch ||= l.start;
        let frame = requestAnimationFrame(function loop() {
            if (l.over) return;
            const clock = performance.now();
            l.frames++;
            catchUp(clock - l.start);
            if (game.moving) setNow(clock - l.start);
            // Games with a fixed length end by themselves
            if ((!game.moving || game.waits) && clock - l.lastTouch > IDLE) return finish('idle');
            frame = requestAnimationFrame(loop);
        });
        // Timings mean nothing once the game was out of sight
        const hidden = () => { if (document.hidden) finish('stopped'); };
        document.addEventListener('visibilitychange', hidden);
        return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', hidden); };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- one loop for the life of the round
    }, []);

    // A look is not a touch, so it does not keep a forgotten game open
    const board = useRef<HTMLDivElement>(null);
    useLooks(eyes, board, (type, data) => {
        const l = live.current;
        if (l.over || !l.start) return;
        const time = performance.now() - l.start;
        catchUp(time);
        if (!l.over) record(time, type, data);
    });

    async function answerHelp(helped: boolean | null) {
        keep(accountId, childId, { ...live.current.ended!, helped }, false);
        setSent('waiting');
        await sendWaiting(accountId);
        if (!isWaiting(accountId, round.id)) setSent('yes');
        onSaved();
    }

    if (ended) {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-sun-100 p-6 text-center">
                <span className="grow grid size-32 place-items-center rounded-full bg-sun-400"><Star aria-hidden className="size-16 fill-white text-slate-900" strokeWidth={1.5} /></span>
                <Title>{t('games.wellDone')}</Title>
                {sent === 'no' ? (
                    <>
                        <p className="text-xl">{t('games.helped')}</p>
                        <div className="flex gap-3">
                            <Button look="secondary" onClick={() => answerHelp(true)}>{t('games.yes')}</Button>
                            <Button look="secondary" onClick={() => answerHelp(false)}>{t('games.no')}</Button>
                        </div>
                    </>
                ) : (
                    <>
                        <p role="status">{t(sent === 'yes' ? 'games.saved' : 'games.waiting')}</p>
                        {mode === 'play' && <Button onClick={onAgain}>{t('games.again')}</Button>}
                        <ButtonLink look={back.to.endsWith('questions') ? 'primary' : 'secondary'} to={back.to}>{back.label}</ButtonLink>
                    </>
                )}
            </div>
        );
    }
    return (
        <div className="min-h-screen p-4">
            <div className="mb-4 flex justify-end"><Button look="secondary" onClick={() => setStopping(true)}>{t('games.stop')}</Button></div>
            <div ref={board}><game.View state={state} now={now} act={act} replay={false} /></div>
            {stopping && <GrownUp title={t('games.stopTitle')} text={t('games.stopText')} yes={t('games.stop')} no={t('games.goOn')} onYes={() => finish('stopped')} onNo={() => setStopping(false)} />}
        </div>
    );
}

/** A small sum keeps a young child from leaving by accident. */
function GrownUp({ title, text, yes, no, onYes, onNo }: { title: string; text: string; yes: string; no: string; onYes: () => void; onNo: () => void }) {
    const { t } = useTranslation();
    const [[a, b]] = useState(() => [3 + Math.floor(Math.random() * 6), 3 + Math.floor(Math.random() * 6)]);
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => { if (!dialog.current!.open) dialog.current!.showModal(); }, []);
    return (
        <dialog ref={dialog} onCancel={onNo} aria-labelledby="stop-title" className="m-auto max-w-sm rounded-3xl p-7 backdrop:bg-black/60">
            <form className="space-y-4" onSubmit={e => {
                e.preventDefault();
                if (Number(new FormData(e.currentTarget).get('sum')) === a + b) onYes();
            }}>
                <h2 id="stop-title" className="text-3xl font-bold">{title}</h2>
                <p>{text}</p>
                <Field label={t('games.sum', { a, b })} name="sum" inputMode="numeric" autoComplete="off" required />
                <div className="flex gap-3"><Button onClick={onNo}>{no}</Button><Button look="secondary" type="submit">{yes}</Button></div>
            </form>
        </dialog>
    );
}

export function ReplayPage() {
    const { childId, roundId } = useParams() as { childId: string; roundId: string };
    const { t } = useTranslation();
    const round = useQuery({ queryKey: ['child', childId, 'games', roundId], queryFn: () => get<FullRound>(`/children/${childId}/games/${roundId}`) });
    const [now, setNow] = useState(0);
    const [playing, setPlaying] = useState(false);
    const events = round.data?.events ?? [];
    const length = (events.at(-1)?.t ?? 0) + 500;
    // For the child's professionals: how this round compares, once models have learned from play on this platform
    const own = useOwn();
    const child = useChild(childId);
    const list = useRounds(childId);
    const mine = (x: { mode: Mode; endReason: string; helped: boolean | null }) => x.mode === 'measure' && x.endReason === 'finished' && x.helped !== true;
    const compare = !!child.data && !child.data.mine && !!round.data && mine(round.data) ? own.data?.tables ?? null : null;
    const firstId = compare ? list.data?.filter(x => x.gameKey === round.data!.gameKey && x.gameVersion === round.data!.gameVersion && mine(x)).at(-1)?.id : undefined;
    const first = useQuery({
        queryKey: ['child', childId, 'games', firstId], queryFn: () => get<FullRound>(`/children/${childId}/games/${firstId}`), enabled: !!firstId && firstId !== roundId
    });

    useEffect(() => {
        if (!playing) return;
        let before = performance.now();
        let frame = requestAnimationFrame(function loop(clock) {
            const step = Math.max(0, clock - before);
            before = clock;
            setNow(n => Math.min(length, n + step));
            frame = requestAnimationFrame(loop);
        });
        return () => cancelAnimationFrame(frame);
    }, [playing, length]);
    const running = playing && now < length;

    if (!round.data) return <Waiting error={round.error} retry={round.refetch} />;
    const r = round.data;
    const game = games[r.gameKey] as Game<unknown>;
    // The rules have changed since: replaying the touches with the new ones would show things that never happened
    if (r.gameVersion !== game.version) return <div className="space-y-4 p-6"><Back to={`/app/children/${childId}/games`}>{t('games.toGames')}</Back><Notice>{t('games.oldRules')}</Notice></div>;
    const state = stateAt(game, r.seed, r.level, events);
    const measures = Object.entries(game.measures(state));
    const age = child.data ? monthsOld(child.data.birthMonth, r.startedAt) : null;
    const before = first.data && first.data.id !== r.id ? game.measures(stateAt(game, first.data.seed, first.data.level, first.data.events)) : null;
    const compared = (name: string, value: number | null) => {
        if (!compare || value === null || age === null) return [];
        const among = tableRow(compare.age, game, name), steady = tableRow(compare.progress, game, name);
        const n = among ? centile(among, age, value) : null;
        const change = steady && typeof before?.[name] === 'number' ? realChange(steady, before[name], value, monthsOld(child.data!.birthMonth, first.data!.startedAt)) : null;
        return [...(n === null ? [] : [t('own.age', { n })]), ...(change ? [t(`own.change.${change}`)] : [])];
    };
    // What a grown-up said about the rounds before this one, oldest first
    const saidBefore = (list.data ?? []).filter(x => x.createdAt < r.createdAt).map(x => x.helped).reverse();
    const maybeHelped = !!child.data && !child.data.mine && r.helped === null && !!own.data?.checker && age !== null
        && suggestsBreak(own.data.checker, checkerInputs(events, { level: r.level, success: game.unscored ? null : game.success(state), touch: r.device.touch }, age, saidBefore));
    return (
        <div className="space-y-6">
            <Back to={`/app/children/${childId}/games`}>{t('games.toGames')}</Back>
            <Title>{t('games.round', { game: t(`games.names.${r.gameKey}`), level: r.level })}</Title>
            <p className="flex flex-wrap gap-2">
                {[t(`games.${r.mode}`), t('games.level', { level: r.level, reason: t(`games.reasons.${r.levelReason as 'first'}`) }), t(`games.ends.${r.endReason}`),
                    ...(!r.levelModel && r.ruleLevel && r.level !== r.ruleLevel ? [t('games.byChance', { level: r.ruleLevel })] : []), ...(maybeHelped ? [t('own.maybeHelped')] : []), ...(r.device.calm ? [t('calm.wasOn')] : []), t(r.helped === null ? 'games.helpedUnknown' : r.helped ? 'games.helpedYes' : 'games.helpedNo'), formatDate(r.startedAt, { dateStyle: 'medium', timeStyle: 'short' })].map(x => <Chip key={x}>{x}</Chip>)}
            </p>
            <Section title={t('games.replay')} icon={Play}>
                <div inert className="overflow-hidden rounded-2xl bg-slate-50 p-3"><game.View state={stateAt(game, r.seed, r.level, events, now)} now={now} act={() => {}} replay /></div>
                <div className="flex flex-wrap items-center gap-4">
                    <Button onClick={() => {
                        if (!running && now >= length) setNow(0);
                        setPlaying(!running);
                    }}>{running ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}{t(running ? 'games.pause' : 'games.playReplay')}</Button>
                    <label className="flex flex-1 items-center gap-3">{t('games.time')}
                        <input type="range" min={0} max={length} step={100} value={now} className="min-h-11 flex-1 accent-primary-700" aria-valuetext={t('games.seconds', { n: Math.round(now / 1000) })}
                            onChange={e => { setPlaying(false); setNow(Number(e.target.value)); }} />
                    </label>
                </div>
            </Section>
            {r.gameKey === 'story' && <Section title={t('games.storyType')} icon={BookOpen}><StoryBox childId={childId} sessionId={roundId} /></Section>}
            <Section title={t('games.numbers')} icon={Gauge}>
                <p className="text-slate-600">{t('games.notScore')}</p>
                <dl className="grid gap-3 sm:grid-cols-2">
                    {measures.map(([name, value]) => (
                        <div key={name} className="flex flex-wrap justify-between gap-x-4 border-b border-slate-200 py-2">
                            <dt>{t(`games.measures.${name as 'pairs'}`)}</dt><dd className="font-semibold">{value === null ? '—' : Math.round(value)}</dd>
                            {compared(name, value).map(line => <dd key={line} className="basis-full text-sm text-slate-600" data-compared>{line}</dd>)}
                        </div>
                    ))}
                </dl>
                {compare && <p className="text-sm text-slate-600">{t('own.note')}</p>}
            </Section>
        </div>
    );
}
