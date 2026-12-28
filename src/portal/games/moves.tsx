import { useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BodyCamera } from '../bodyCamera.ts';
import { openTracker, type Tracker } from '../pose.ts';
import type { Game, ViewProps } from './engine.ts';
import { CLIP, movesLogic, poseData, RESULTS, SHOW, WAIT, type Move, type State } from './moves.logic.ts';

export const moves: Game<State> = { ...movesLogic, View: MovesView };

type P = [number, number];
/** Head, shoulders, elbows, wrists, hips, knees, ankles, as the model reads them. The figure faces the child, so its left is on the right. */
const STANDING: P[] = [[50, 18], [60, 38], [40, 38], [64, 56], [36, 56], [66, 74], [34, 74], [56, 72], [44, 72], [56, 92], [44, 92], [56, 112], [44, 112]];
const [HEAD, LS, RS, LE, RE, LW, RW, LH, RH, LK, RK, LA, RA] = STANDING.map((_, i) => i);

/** Where the figure's points are for a move, `part` of the way through showing it. */
export function figureOf(move: Move | undefined, part: number): P[] {
    const p = STANDING.map(([x, y]) => [x, y] as P);
    const swing = Math.sin(part * Math.PI * 6), open = (1 + swing) / 2;
    const shift = (points: number[], dx: number, dy: number) => points.forEach(i => { p[i] = [p[i][0] + dx, p[i][1] + dy]; });
    const arm = (elbow: number, wrist: number, ex: number, ey: number, wx: number, wy: number) => { p[elbow] = [ex, ey]; p[wrist] = [wx, wy]; };
    if (move === 'armSwing') { arm(LE, LW, 66, 50 - 8 * swing, 68, 62 - 34 * swing); arm(RE, RW, 34, 50 + 8 * swing, 32, 62 + 34 * swing); }
    if (move === 'bodySwing') { shift([HEAD, LS, RS, LE, RE, LW, RW], 9 * swing, 0); shift([LH, RH], 3 * swing, 0); }
    if (move === 'chest') { arm(LE, LW, 62 + 12 * open, 42, 56 + 34 * open, 42); arm(RE, RW, 38 - 12 * open, 42, 44 - 34 * open, 42); }
    if (move === 'squat') { shift([HEAD, LS, RS, LH, RH], 0, 14 * open); arm(LE, LW, 64, 52 + 14 * open, 72, 46 + 14 * open); arm(RE, RW, 36, 52 + 14 * open, 28, 46 + 14 * open); shift([LK], 6 * open, 4 * open); shift([RK], -6 * open, 4 * open); }
    if (move === 'clap') { arm(LE, LW, 64, 54, 56 + 10 * open, 50); arm(RE, RW, 36, 54, 44 - 10 * open, 50); }
    if (move === 'frog') { shift([HEAD, LS, RS], 0, 28 + 2 * swing); shift([LH, RH], 0, 24 + 2 * swing); p[LK] = [70, 94]; p[RK] = [30, 94]; p[LA] = [62, 112]; p[RA] = [38, 112]; arm(LE, LW, 60, 88, 54, 108); arm(RE, RW, 40, 88, 46, 108); }
    if (move === 'tree') { p[RK] = [32, 84]; p[RA] = [44, 92]; arm(LE, LW, 62, 20, 52, 4); arm(RE, RW, 38, 20, 48, 4); }
    if (move === 'twist') { const turn = Math.cos(swing * 1.1); p[LS] = [50 + 10 * turn, 38]; p[RS] = [50 - 10 * turn, 38]; arm(LE, LW, 50 + 24 * turn, 40, 50 + 38 * turn, 42); arm(RE, RW, 50 - 24 * turn, 40, 50 - 38 * turn, 42); }
    return p;
}
/** What the camera followed, drawn like a mirror: hips in the middle, a metre about 45 units. */
const seen = (points: number[][]): P[] => points.map(([x, y]) => [50 - x * 45, 72 + y * 45]);

function Body({ points, label, move }: { points: P[]; label: string; move?: string }) {
    const line = (...at: number[]) => at.map(i => points[i].join(',')).join(' ');
    return (
        <svg viewBox="0 0 100 120" role="img" aria-label={label} data-move={move ?? 'none'} className="mx-auto h-[40vh] max-h-80">
            <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="7">
                <polyline points={line(LA, LK, LH)} stroke="#1e3a8a" /><polyline points={line(RA, RK, RH)} stroke="#1e3a8a" />
                <polygon points={line(LS, RS, RH, LH)} fill="#0e7490" stroke="#0e7490" />
                <polyline points={line(LS, LE, LW)} stroke="#0891b2" /><polyline points={line(RS, RE, RW)} stroke="#0891b2" />
            </g>
            <circle cx={points[HEAD][0]} cy={points[HEAD][1]} r="11" fill="#fcd9b6" stroke="#7c2d12" strokeWidth="1.5" />
            <circle cx={points[LW][0]} cy={points[LW][1]} r="4.5" fill="#fcd9b6" stroke="#7c2d12" /><circle cx={points[RW][0]} cy={points[RW][1]} r="4.5" fill="#fcd9b6" stroke="#7c2d12" />
        </svg>
    );
}

function MovesView({ state: s, now, act, replay }: ViewProps<State>) {
    const { t } = useTranslation();
    const video = useRef<HTMLVideoElement>(null);
    /** Already open and checked, in the screening */
    const given = useContext(BodyCamera);
    const [stream, setStream] = useState<MediaStream | null>(given?.stream ?? null);
    const [tracker, setTracker] = useState<Tracker | null>(() => given?.tracker ?? null);
    const [problem, setProblem] = useState<'camera' | 'tracker' | null>(null);
    const gone = useRef(false);
    useEffect(() => { if (video.current) video.current.srcObject = stream; }, [stream]);
    // The camera must go off with the page, also when the answer to the permission question comes late
    useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
    useEffect(() => () => { if (stream !== given?.stream) stream?.getTracks().forEach(track => track.stop()); }, [stream, given]);
    // A moment later, because the round starts its clock only after this view is drawn
    useEffect(() => {
        if (!given || replay) return;
        const timer = setTimeout(() => act('camera', {}), 0);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once in a round
    }, []);
    const copying = s.shown !== null && now <= s.shown + CLIP;
    // Ten times a second while the child copies the move
    useEffect(() => {
        if (!tracker || !copying || replay) return;
        const timer = setInterval(() => {
            const body = video.current && tracker(video.current, performance.now());
            if (body) act('pose', poseData(body.points, body.hx, body.hy, body.hs));
        }, 100);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- act is the same for the whole round
    }, [tracker, copying, replay]);

    const move = s.turns[s.at];
    if (!move) return null;
    async function open() {
        try {
            const live = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
            if (gone.current) return live.getTracks().forEach(track => track.stop());
            setStream(live);
            const follow = await openTracker();
            if (gone.current) return;
            setProblem(follow ? null : 'tracker');
            if (follow) { setTracker(() => follow); act('camera', {}); }
        } catch {
            setProblem('camera');
        }
    }
    const time = now - s.from - WAIT;
    const showing = s.shown === null && time >= 0;
    const name = t(`games.moveNames.${move}`);
    const poses = s.poses[s.at];
    // A replay shows what the camera followed, not the child
    const last = replay && s.shown !== null ? poses.findLast(p => p.t <= now) : undefined;
    const button = 'min-h-14 rounded-2xl border-4 px-5 text-lg font-semibold';
    return (
        <div className="mx-auto max-w-2xl space-y-5 text-center" data-turn={s.at} data-turns={s.turns.length} data-poses={poses.length}>
            <p className="text-3xl font-bold">{name}</p>
            <div className="flex flex-wrap items-center justify-center gap-5">
                {last ? <Body points={seen(last.points)} label={t('games.movesSeen')} /> : <Body points={figureOf(showing || copying ? move : undefined, (time % SHOW) / SHOW)} move={showing || copying ? move : undefined} label={showing || copying ? name : t('games.standing')} />}
                {stream && <video ref={video} autoPlay muted playsInline aria-label={t('games.yourBody')} className="h-48 w-64 -scale-x-100 rounded-3xl border-4 border-slate-400 object-cover" />}
            </div>
            {s.shown === null ? <p role="status" className="text-2xl font-bold">{t('games.watchMe')}</p> : (
                <>
                    <p role="status" className="text-2xl font-bold">{t('games.yourTurn')}</p>
                    <p>{t('games.copyAdult')} <strong>{name}</strong></p>
                    <div className="flex flex-wrap justify-center gap-3">
                        {RESULTS.map(r => <button key={r} type="button" className={`${button} border-slate-500 bg-white`} onClick={e => act('mark', { result: r }, e)}>{t(`games.copyResults.${r}`)}</button>)}
                        <button type="button" className={`${button} border-slate-300 bg-white`} onClick={e => act('again', {}, e)}>{t('games.showAgain')}</button>
                    </div>
                </>
            )}
            {!replay && (
                <>
                    <p>{t(tracker ? 'games.movesCameraOn' : 'games.movesNote')}</p>
                    {problem && <p role="alert">{t(problem === 'camera' ? 'games.noCamera' : 'games.noTracker')}</p>}
                    {!stream && <button type="button" onClick={open} className={`${button} border-slate-500 bg-white`}>{t('games.movesCamera')}</button>}
                </>
            )}
        </div>
    );
}
