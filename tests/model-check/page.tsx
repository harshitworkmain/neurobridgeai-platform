/** The page of `node tests/model-check/start.ts`: every model with your own camera, hands, words and voice, without an account. Nothing is saved. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import '../../src/portal/portal.css';
import i18n from '../../src/portal/i18n.ts';
import { NineDots, useLooks, type Eyes } from '../../src/portal/Eyes.tsx';
import { canFollowEyes, toCm } from '../../src/portal/gaze.ts';
import { correct, medianPoint, type P } from '../../src/portal/gaze.logic.ts';
import { openTracker, type Tracker } from '../../src/portal/pose.ts';
import { Button, Chip, Notice, Section, Title } from '../../src/portal/ui.tsx';
import { LONGEST, MOST_EVENTS, type Act, type Game, type GameEvent } from '../../src/portal/games/engine.ts';
import { bubbles } from '../../src/portal/games/bubbles.tsx';
import { letters } from '../../src/portal/games/letters.tsx';
import { figureOf } from '../../src/portal/games/moves.tsx';
import { CLIP, EXTRA, MOVES, SHOW, type Move, type Pose } from '../../src/portal/games/moves.logic.ts';
import { stars } from '../../src/portal/games/stars.tsx';
import { trace } from '../../src/portal/games/trace.tsx';
import type { PlayedRound, Sample } from './answers.ts';

type Output = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- every model writes its own kind of answer
type Head = Sample['head'];
type Named = { head: Head; answer: { state: string; model: string; output: Output }; sure?: string };
type About = { samples: Sample[]; speech: boolean; right: Record<string, { right: number; on: string; counts: boolean }> };

async function ask<T = Named[]>(path: string, body?: unknown): Promise<T> {
    const res = await fetch(`/check/${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const found = await res.json();
    if (!res.ok) throw new Error(found?.error ?? `answer ${res.status}`);
    return found as T;
}
const t = i18n.t.bind(i18n) as (key: string, values?: Output) => string;
const percent = (v: number) => Math.round(v * 100);
const list = (names: string[]) => names.join(', ') || 'none';

/** The same words as on the app's page Model notes */
function wordsOf({ head, answer: { state, output: o } }: Named): string {
    if (state !== 'done') return `No answer. ${t(`models.reasons.${o.reason ?? 'too_few'}`)}.`;
    switch (head) {
        case 'touch': return `This hand touches like ${o.flagged ? 'an adult' : 'a young child'}. ${t('models.lines.touch', { percent: percent(o.chance), cut: percent(o.cut) })}. Read from ${o.from === 'both' ? 'taps and lines together' : o.from === 'taps' ? 'taps alone' : 'lines alone'}, with the model for a ${o.device}.`;
        case 'attention': return `${o.above ? 'Among the least steady tenth.' : 'As steady as most.'} Score ${percent(o.score)}%. Nine in ten of the ${o.reference.rounds} made-up rounds it is compared with are at ${percent(o.cut)}% or lower.`;
        case 'looking': return t('models.lines.looking', { game: t(`games.names.${o.game}`), seconds: o.seconds, on: percent(o.on / o.seconds), elsewhere: percent(o.elsewhere / o.seconds), unseen: percent(o.unseen / o.seconds) });
        case 'dyslexia': return `${o.flagged ? t('models.facts.dyslexiaYes') : t('models.facts.dyslexiaNo')} ${t('models.lines.dyslexia', { percent: percent(o.chance), cut: percent(o.cut), right: o.right, wrong: o.wrong })}`;
        case 'story': {
            const parts = Object.entries(o.parts as Record<string, { there: boolean }>), name = (p: string) => t(`models.parts.${p}`);
            return t('models.lines.story', { words: o.words, found: list(parts.filter(([, p]) => p.there).map(([p]) => name(p))), missing: list(parts.filter(([, p]) => !p.there).map(([p]) => name(p))) });
        }
        case 'speech': return t('models.lines.speech', { flagged: o.flagged.length, sounds: o.sounds, list: list(o.flagged.map((f: Output) => `${f.sound} (${f.word})`)) });
        default: return '';
    }
}
function Answers({ found, error }: { found: Named[] | null; error?: string }) {
    if (error) return <Notice tone="warning">{error}</Notice>;
    return found && <div role="status" className="space-y-2" data-answers={found.length}>{found.map(n => <p key={n.head} data-head={n.head} data-state={n.answer.state} className="rounded-xl bg-primary-50 p-4 text-lg font-semibold">{t(`models.heads.${n.head}`)}: {wordsOf(n)}</p>)}</div>;
}
const problem = (err: unknown) => `That did not work: ${(err as Error).message}`;

// ---------- Games ----------

const games = { bubbles, trace, stars, letters };
type Name = keyof typeof games;

/** One round of a real game of the app, with the app's own rules and pictures. */
function Round({ name, eyes, asFinger, age, onEnd }: { name: Name; eyes: Eyes | null; asFinger: boolean; age: number | null; onEnd: (round: PlayedRound) => void }) {
    const game = games[name] as Game<any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- the state differs from game to game
    const [seed] = useState(() => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1);
    const [state, setState] = useState(() => game.start(seed, game.measureLevel));
    const [now, setNow] = useState(0);
    const live = useRef({ events: [] as GameEvent[], state, start: 0, over: false, finger: false });
    const board = useRef<HTMLDivElement>(null);

    const finish = (finished: boolean) => {
        const l = live.current;
        if (l.over) return;
        l.over = true;
        // The touch games trust only a real finger, unless the person asked to count the mouse as one. The others ask the device, as the app does.
        const touch = name === 'bubbles' || name === 'trace' ? l.finger || asFinger : navigator.maxTouchPoints > 0;
        onEnd({ game: name, seed, level: game.measureLevel, events: l.events, finished, age, device: { width: window.innerWidth, height: window.innerHeight, touch } });
    };
    const record = (time: number, type: string, data: GameEvent['data']) => {
        const l = live.current, event = { t: Math.max(l.events.at(-1)?.t ?? 0, Math.round(time)), type, data };
        l.events.push(event);
        l.state = game.apply(l.state, event);
        setState(l.state);
        if (game.done(l.state)) finish(true);
        else if (l.events.length >= MOST_EVENTS || event.t >= LONGEST) finish(false);
    };
    const catchUp = (time: number) => {
        const l = live.current;
        for (let due = game.next(l.state); due && due.at <= time && !l.over; due = game.next(l.state)) record(due.at, due.type, {});
    };
    const act: Act = (type, data, event) => {
        const l = live.current;
        if (l.over || !l.start) return;
        const time = (event?.timeStamp || performance.now()) - l.start;
        if (event && 'pointerType' in event && event.pointerType === 'touch') l.finger = true;
        catchUp(time);
        if (l.over) return;
        record(time, type, { ...data, ...event && 'clientX' in event ? { px: Math.round(event.clientX / window.innerWidth * 1e4) / 1e4, py: Math.round(event.clientY / window.innerHeight * 1e4) / 1e4 } : {} });
    };
    useEffect(() => {
        const l = live.current;
        l.start ||= performance.now();
        let frame = requestAnimationFrame(function loop() {
            if (l.over) return;
            const time = performance.now() - l.start;
            catchUp(time);
            if (game.moving) setNow(time);
            frame = requestAnimationFrame(loop);
        });
        return () => cancelAnimationFrame(frame);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- one loop for the life of the round
    }, []);
    useLooks(eyes, board, (type, data) => {
        const l = live.current;
        if (l.over || !l.start) return;
        const time = performance.now() - l.start;
        catchUp(time);
        if (!l.over) record(time, type, data);
    });
    const { View } = game;
    return (
        <div className="fixed inset-0 z-40 overflow-auto bg-slate-50 p-4" data-game={name}>
            <div className="mb-4 flex justify-end"><Button look="secondary" onClick={() => finish(false)}>Stop</Button></div>
            <div ref={board}><View state={state} now={now} act={act} replay={false} /></div>
        </div>
    );
}

/** `eyes`: the caller has the camera open already and wants the looks saved too. */
function Play({ names, eyes = null, children, age = null, asFinger = false }: { names: [Name, string][]; eyes?: Eyes | null; children?: ReactNode; age?: number | null; asFinger?: boolean }) {
    const [playing, setPlaying] = useState<Name | null>(null);
    const [found, setFound] = useState<Named[] | null>(null);
    const [error, setError] = useState('');
    const before = useRef<Partial<Record<Name, PlayedRound>>>({});
    async function end(round: PlayedRound) {
        setPlaying(null);
        const other = round.game === 'bubbles' ? before.current.trace : round.game === 'trace' ? before.current.bubbles : undefined;
        before.current[round.game] = round;
        try { setError(''); setFound(await ask('round', { ...round, before: other })); } catch (err) { setError(problem(err)); }
    }
    return (
        <>
            {children}
            <div className="flex flex-wrap gap-3">{names.map(([name, label]) => <Button key={name} data-play={name} onClick={() => { setFound(null); setPlaying(name); }}>{label}</Button>)}</div>
            <Answers found={found} error={error} />
            {playing && <Round name={playing} eyes={eyes} asFinger={asFinger} age={age} onEnd={end} />}
        </>
    );
}

// ---------- Movement ----------

/** Head to ankles, as in games/moves.tsx */
const BONES = [[1, 2], [1, 7], [2, 8], [7, 8], [1, 3], [3, 5], [2, 4], [4, 6], [7, 9], [9, 11], [8, 10], [10, 12]];
function Stick({ points, label }: { points: number[][]; label: string }) {
    return (
        <svg viewBox="0 0 100 125" role="img" aria-label={label} className="h-64">
            {BONES.map(([a, b]) => <line key={`${a}-${b}`} x1={points[a][0]} y1={points[a][1]} x2={points[b][0]} y2={points[b][1]} stroke="#0e7490" strokeWidth="5" strokeLinecap="round" />)}
            <circle cx={points[0][0]} cy={points[0][1]} r="9" fill="#fcd9b6" stroke="#7c2d12" strokeWidth="1.5" />
        </svg>
    );
}
type Guess = { move: Move; chance: number };

function Movement() {
    const [stream, setStream] = useState<MediaStream | null>(null);
    const [tracker, setTracker] = useState<Tracker | null>(null);
    const [note, setNote] = useState('');
    const [show, setShow] = useState<Move>('armSwing');
    const [body, setBody] = useState<number[][] | null>(null);
    const [guesses, setGuesses] = useState<Guess[]>([]);
    const [part, setPart] = useState(0);
    const video = useRef<HTMLVideoElement>(null), gone = useRef(false);
    useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
    useEffect(() => { if (video.current) video.current.srcObject = stream; return () => stream?.getTracks().forEach(track => track.stop()); }, [stream]);
    useEffect(() => {
        if (!stream) return;
        const timer = setInterval(() => setPart(performance.now() % SHOW / SHOW), 50);
        return () => clearInterval(timer);
    }, [stream]);
    // Ten times a second, as in the game. Once a second the last six and a half seconds go to the model.
    useEffect(() => {
        if (!tracker) return;
        let poses: Pose[] = [], busy = false;
        const look = setInterval(() => {
            const now = performance.now(), seen = video.current && tracker(video.current, now);
            poses = poses.filter(p => now - p.t <= CLIP);
            if (seen) poses.push({ t: now, ...seen });
            setBody(seen ? seen.points.map(([x, y]) => [50 - x * 45, 72 + y * 45]) : null);
        }, 100);
        const score = setInterval(async () => {
            if (busy) return;
            // As long as a turn of the game, or the model would see half a move
            if (poses.length < 30 || poses.at(-1)!.t - poses[0].t < CLIP - 1000) return setGuesses([]);
            busy = true;
            try {
                // One turn for each move, all with the same poses, so the answer holds the chance of every move
                const [{ answer }] = await ask('moves', { turns: (Object.keys(MOVES) as Move[]).map(move => ({ move, mark: null, poses })) });
                if (answer.state === 'done') setGuesses((answer.output.moves as Output[]).map(m => ({ move: m.asked, chance: m.chance })).sort((a, b) => b.chance - a.chance));
            } catch (err) { setNote(problem(err)); } finally { busy = false; }
        }, 1000);
        return () => { clearInterval(look); clearInterval(score); };
    }, [tracker]);

    async function open() {
        setNote('Starting the camera and the body tracker. The first time takes some seconds.');
        try {
            const live = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
            if (gone.current) return live.getTracks().forEach(track => track.stop());
            setStream(live);
        } catch { return setNote('The camera did not open. Allow it for this page in the browser, and close other programs that use it.'); }
        const follow = await openTracker();
        if (gone.current) return;
        setTracker(() => follow);
        setNote(follow ? '' : 'The body tracker did not start. Its files must be in public/pose: run "npm.cmd run pose:files" once.');
    }
    const close = () => { setStream(null); setTracker(null); setBody(null); setGuesses([]); setNote(''); };
    return (
        <>
            <p>Stand back until your head and knees are in the picture, better your whole body. Copy a move for about seven seconds and see which one the model names.</p>
            <div className="flex flex-wrap gap-2">
                {(Object.keys(MOVES) as Move[]).map(move => <Button key={move} look={move === show ? 'sun' : 'secondary'} aria-pressed={move === show} onClick={() => setShow(move)}>{t(`games.moveNames.${move}`)}</Button>)}
            </div>
            {show === EXTRA && <p className="text-slate-600">The model is known to miss clapping. The app leaves it out of the summary.</p>}
            {stream ? <Button look="secondary" onClick={close}>Turn the camera off</Button> : <Button data-open="body" onClick={open}>Turn the camera on</Button>}
            {note && <p role="status">{note}</p>}
            {stream && (
                <div className="flex flex-wrap items-center gap-6">
                    <figure><Stick points={figureOf(show, part)} label="The move to copy" /><figcaption className="text-center">Copy this</figcaption></figure>
                    <video ref={video} autoPlay muted playsInline aria-label="You" className="h-64 -scale-x-100 rounded-2xl bg-slate-200" />
                    <figure>{body ? <Stick points={body} label="What the camera follows" /> : <p className="grid h-64 w-52 place-items-center text-center">No body in view. Your shoulders and hips must be visible.</p>}<figcaption className="text-center">What the model gets</figcaption></figure>
                    <div className="min-w-64 flex-1 space-y-2" data-guesses={guesses.length}>
                        {guesses.length ? guesses.slice(0, 4).map((g, i) => (
                            <div key={g.move}>
                                <p className={i ? '' : 'text-2xl font-bold'}>{t(`games.moveNames.${g.move}`)} {percent(g.chance)}%</p>
                                <div className="h-3 rounded-full bg-slate-200"><div className="h-full rounded-full bg-primary-700" style={{ width: `${g.chance * 100}%` }} /></div>
                            </div>
                        )) : <p>Keep moving for about six seconds.</p>}
                        <p className="text-sm text-slate-600">It always names one of the eight moves, also when you stand still.</p>
                    </div>
                </div>
            )}
        </>
    );
}

// ---------- Eyes ----------

/** Shows on the whole window where the model thinks you look, in the nine zones it was tested on. */
function Zones({ eyes, onClose }: { eyes: Eyes; onClose: () => void }) {
    const [at, setAt] = useState<P | null>(null);
    useEffect(() => {
        let busy = false, recent: { at: number; point: P }[] = [];
        const timer = setInterval(async () => {
            if (busy) return;
            busy = true;
            try {
                const point = await eyes.reader.read(eyes.video), now = performance.now();
                recent = [...recent.filter(r => now - r.at < 1000), ...point ? [{ at: now, point: correct(eyes.calibration.correction, point) }] : []];
                if (recent.length < 3) return setAt(null);
                // From cm back to shares of the window
                const [x, y] = medianPoint(recent.map(r => r.point)), [left, top] = toCm(0, 0), [right, bottom] = toCm(window.innerWidth, window.innerHeight);
                setAt([(x - left) / (right - left), (y - top) / (bottom - top)]);
            } catch { /* one lost picture */ } finally { busy = false; }
        }, 66);
        return () => clearInterval(timer);
    }, [eyes]);
    const third = (v: number) => Math.min(2, Math.max(0, Math.floor(v * 3))), zone = at && third(at[1]) * 3 + third(at[0]);
    return (
        <div className="fixed inset-0 z-40 grid grid-cols-3 grid-rows-3 bg-white" data-zone={zone ?? 'none'}>
            {Array.from({ length: 9 }, (_, i) => <div key={i} className={`grid place-items-center border border-slate-300 text-4xl font-bold ${i === zone ? 'bg-sun-200' : ''}`}>{i + 1}</div>)}
            {at && <span aria-hidden className="absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-700/70" style={{ left: `${Math.min(1, Math.max(0, at[0])) * 100}%`, top: `${Math.min(1, Math.max(0, at[1])) * 100}%` }} />}
            <div className="absolute inset-x-0 top-[56%] mx-auto w-fit space-y-2 rounded-2xl bg-white/90 p-3 text-center">
                <p role="status">{at ? 'Look at a number and wait a second.' : 'Your face is not in view.'}</p>
                <Button onClick={onClose}>Close</Button>
            </div>
        </div>
    );
}
function Looking() {
    const [stage, setStage] = useState<'off' | 'dots' | 'ready' | 'zones'>('off');
    const [eyes, setEyes] = useState<Eyes | null>(null);
    useEffect(() => () => eyes?.close(), [eyes]);
    return (
        <>
            <p>Sit as you usually do, with light on your face. First look at nine dots and click each one while you look at it. Then see where the model thinks you look, or play a game while it watches.</p>
            {!canFollowEyes() && <Notice tone="warning">This needs a computer with a camera, a mouse or touchpad, and a window at least 900 pixels wide.</Notice>}
            {stage !== 'ready' && <Button data-open="eyes" disabled={!canFollowEyes()} onClick={() => setStage('dots')}>Turn the camera on and start with the nine dots</Button>}
            {stage === 'dots' && <div className="fixed inset-0 z-50 overflow-auto bg-slate-50"><NineDots onReady={ready => { setEyes(ready); setStage('ready'); }} onSkip={() => setStage('off')} /></div>}
            {eyes && stage === 'ready' && (
                <>
                    <p className="font-semibold">{eyes.calibration.right} of 9 dots right, {eyes.calibration.error.toFixed(1)} cm off on average. Keep your head about where it is, and do not move the window.</p>
                    <div className="flex flex-wrap gap-3"><Button data-open="zones" onClick={() => setStage('zones')}>Show where I look</Button><Button look="secondary" onClick={() => { setEyes(null); setStage('off'); }}>Turn the camera off</Button></div>
                    <Play eyes={eyes} names={[['stars', 'Play Star Catcher while it watches (90 seconds)']]}><p>Try one round looking at the game and one looking away often. The answer should change.</p></Play>
                </>
            )}
            {eyes && stage === 'zones' && <Zones eyes={eyes} onClose={() => setStage('ready')} />}
        </>
    );
}

// ---------- Touch, reading, story, speech ----------

function Touch() {
    const [asFinger, setAsFinger] = useState(false);
    return (
        <Play asFinger={asFinger} names={[['bubbles', 'Bubble Pop (30 seconds)'], ['trace', 'Trace Trail']]}>
            <p>Play both, one after the other. The second answer uses both rounds. The model learned from fingers on glass, so on a laptop with only a mouse it gives no answer, as in the app.</p>
            <p className="text-slate-600">On new people it was right for about 90 of 100 when it saw lines, and for about 71 of 100 from taps alone, so taps alone are advice only.</p>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" checked={asFinger} onChange={e => setAsFinger(e.target.checked)} data-as-finger /> Count my mouse as a finger. This only shows the model running: its answer means nothing for a mouse.</label>
        </Play>
    );
}
function Reading() {
    const [age, setAge] = useState(9);
    return (
        <Play age={age} names={[['letters', 'Letter Detective (32 questions, up to 14 minutes)']]}>
            <p>This game reads letters and words aloud. It needs all 32 questions, so for a quick look use the samples at the top. The model covers ages 7 to 17.</p>
            <label className="flex items-center gap-3 font-semibold">Age to play as <input type="number" min={3} max={20} value={age} onChange={e => setAge(Number(e.target.value))} className="w-24 rounded-xl border-2 border-slate-400 bg-white px-3 py-2" /></label>
        </Play>
    );
}
const EXAMPLE = 'Once there was a girl called Maya who lived near a big park. One day she lost her little brown dog. She was sad because she loved him. So she decided to look behind the trees and she called his name. Then she heard a bark and found him under a bench. After that they went home and she was very happy.';
function Story() {
    const [text, setText] = useState(EXAMPLE);
    const [found, setFound] = useState<Named[] | null>(null);
    const [error, setError] = useState('');
    const read = async () => { try { setError(''); setFound(await ask('story', { text })); } catch (err) { setError(problem(err)); } };
    return (
        <>
            <p>Change the story or write your own, in English and with at least 15 words. Take out the ending, or the names, and see what goes missing.</p>
            <textarea aria-label="Story" rows={5} value={text} onChange={e => setText(e.target.value)} className="block w-full rounded-xl border-2 border-slate-400 bg-white p-3" />
            <Button data-open="story" onClick={read}>Read this story</Button>
            <Answers found={found} error={error} />
        </>
    );
}
function Speech({ ready }: { ready: boolean }) {
    const [text, setText] = useState('The red fish swims under the ship');
    const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
    const [note, setNote] = useState('');
    const [found, setFound] = useState<Named[] | null>(null);
    useEffect(() => () => recorder?.stream.getTracks().forEach(track => track.stop()), [recorder]);
    if (!ready) return <Notice>The speech model is not running, so it cannot be tried here yet. It is the only one that needs a separate program and a download of about 1.2 GB. In a second PowerShell window, in the project folder, run: python ml/speech_service/start.py. When it says it is ready, open this page again.</Notice>;
    async function record() {
        setFound(null);
        try {
            // Without the browser's clean-up, as in the app: it makes the model flag more sounds
            const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
            const r = new MediaRecorder(stream), parts: Blob[] = [];
            r.ondataavailable = e => parts.push(e.data);
            r.onstop = async () => {
                setRecorder(null);
                setNote('Listening. This takes a few seconds.');
                try {
                    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
                    let raw = '';
                    for (const b of bytes) raw += String.fromCharCode(b);
                    setFound(await ask('speech', { audio: btoa(raw), mimeType: r.mimeType.split(';')[0], text }));
                    setNote('');
                } catch (err) { setNote(problem(err)); }
            };
            r.start();
            setRecorder(r);
            setNote('Read the sentence aloud, then press Stop.');
        } catch { setNote('The microphone did not open. Allow it for this page in the browser.'); }
    }
    return (
        <>
            <p>Read the sentence aloud once as it is, and once with a wrong sound, such as "wed" for "red".</p>
            <input aria-label="Sentence" value={text} onChange={e => setText(e.target.value)} disabled={!!recorder} className="block w-full rounded-xl border-2 border-slate-400 bg-white p-3" />
            {recorder ? <Button onClick={() => recorder.stop()}>Stop</Button> : <Button data-open="speech" onClick={record}>Record</Button>}
            {note && <p role="status">{note}</p>}
            <Answers found={found} />
        </>
    );
}

// ---------- The page ----------

const names: [Head, () => ReactNode][] = [['movement', () => <Movement />], ['looking', () => <Looking />], ['touch', () => <Touch />], ['attention', () => <Play names={[['stars', 'Star Catcher (90 seconds)']]}><p>Touch or click the stars and leave the clouds alone. Play one round steadily and one with long pauses.</p></Play>], ['story', () => <Story />], ['dyslexia', () => <Reading />]];

function Page() {
    const [about, setAbout] = useState<About | null>(null);
    const [error, setError] = useState('');
    useEffect(() => { ask<About>('about').then(setAbout, err => setError(problem(err))); }, []);
    if (!about) return <p role="status" className="p-8">{error || 'Asking the models'}</p>;
    const right = about.samples.filter(s => s.ok).length;
    const level = (head: Head) => about.right[head] && <p className="flex flex-wrap items-center gap-2 text-slate-600"><Chip tone={about.right[head].counts ? 'good' : 'plain'}>{about.right[head].counts ? 'Counts for the summary' : 'Advice only'}</Chip> Lowest result on new people: {percent(about.right[head].right)}% ({about.right[head].on})</p>;
    return (
        <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
            <Title>Check the models</Title>
            <Notice tone="warning">For testing only. This page uses the same model files and the same code as the app, needs no account and saves nothing. The camera picture stays in this browser. No answer here is a diagnosis.</Notice>
            <Section title={`Samples: ${right} of ${about.samples.length} as expected`}>
                <p>Movement uses body points of real children from the study. All others are made up: they show that the models work, not how often they are right about real children.</p>
                <div className="overflow-x-auto"><table className="w-full text-left" data-samples={right}>
                    <thead><tr>{['Model', 'What it was given', 'Expected', 'Answer'].map(h => <th key={h} className="py-2 pr-4">{h}</th>)}</tr></thead>
                    <tbody>{about.samples.map(s => <tr key={s.head + s.what} className="border-t border-slate-200"><td className="py-2 pr-4">{t(`models.heads.${s.head}`)}</td><td className="pr-4">{s.what}</td><td className="pr-4">{s.expect}</td><td className={s.ok ? 'font-semibold' : 'font-bold text-red-800'}>{s.got}</td></tr>)}</tbody>
                </table></div>
            </Section>
            {names.map(([head, View]) => <Section key={head} title={t(`models.heads.${head}`)}>{level(head)}{View()}</Section>)}
            <Section title={t('models.heads.speech')}>{level('speech')}<Speech ready={about.speech} /></Section>
        </main>
    );
}
void i18n.changeLanguage('en');
createRoot(document.getElementById('root')!).render(<Page />);
