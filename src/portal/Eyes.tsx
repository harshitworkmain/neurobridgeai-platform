import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { GAZE_MODEL, openEyes, toCm, type EyeReader } from './gaze.ts';
import { BEFORE_CLICK, calibrate, correct, DOTS_RIGHT, dotsOf, FRAMES_PER_DOT, LOOK_MS, lookOf, type Calibration, type Frame, type P } from './gaze.logic.ts';
import type { GameEvent } from './games/engine.ts';
import { Button, Title } from './ui.tsx';

/** About fifteen pictures a second, and never two at the same time */
const PICTURE_MS = 66;

/** Eyes that are being followed, after the nine dots. */
export type Eyes = { reader: EyeReader; video: HTMLVideoElement; calibration: Calibration; close: () => void };

function follow(reader: EyeReader, video: HTMLVideoElement, seen: (point: P | null) => void) {
    let busy = false;
    const timer = setInterval(async () => {
        if (busy) return;
        busy = true;
        try { seen(await reader.read(video)); } catch { /* one lost picture */ } finally { busy = false; }
    }, PICTURE_MS);
    return () => clearInterval(timer);
}

/** Saves one look a second while a round runs. `board` holds the game's picture. */
export function useLooks(eyes: Eyes | null, board: RefObject<HTMLDivElement | null>, record: (type: string, data: GameEvent['data']) => void) {
    useEffect(() => {
        if (!eyes) return;
        let frames: (P | null)[] = [];
        record('gaze', { model: GAZE_MODEL, error: Math.round(eyes.calibration.error * 10) / 10, right: eyes.calibration.right });
        const stop = follow(eyes.reader, eyes.video, point => { frames.push(point && correct(eyes.calibration.correction, point)); });
        const timer = setInterval(() => {
            const box = board.current?.firstElementChild?.getBoundingClientRect(), all = frames;
            frames = [];
            if (!box) return;
            const cm = (left: number, top: number, right: number, bottom: number) => { const [a, b] = [toCm(left, top), toCm(right, bottom)]; return { left: a[0], top: a[1], right: b[0], bottom: b[1] }; };
            const look = lookOf(all, cm(box.left, box.top, box.right, box.bottom), cm(0, 0, window.innerWidth, window.innerHeight));
            if (look) record('look', look);
        }, LOOK_MS);
        return () => { stop(); clearInterval(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- one watch for the life of the round
    }, [eyes]);
}

/** Opens the camera and asks the child to touch nine dots, so the model learns how these eyes sit before this screen. */
export function NineDots({ onReady, onSkip }: { onReady: (eyes: Eyes) => void; onSkip: () => void }) {
    const { t } = useTranslation();
    const [stage, setStage] = useState<'opening' | 'dots' | 'camera' | 'tracker' | 'poor'>('opening');
    const [at, setAt] = useState(0);
    const [again, setAgain] = useState(false);
    const [size] = useState(() => [window.innerWidth, window.innerHeight] as const);
    const dots = dotsOf(...size);
    const live = useRef({ eyes: null as Omit<Eyes, 'calibration'> | null, frames: [] as Frame[], found: [] as P[][], handed: false });

    useEffect(() => {
        const l = live.current;
        let gone = false, stop = () => {};
        (async () => {
            let stream: MediaStream;
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
            } catch {
                if (!gone) setStage('camera');
                return;
            }
            const off = () => stream.getTracks().forEach(track => track.stop());
            // The camera must go off with the page, also when the answer to the permission question comes late
            if (gone) return off();
            const video = document.createElement('video');
            Object.assign(video, { muted: true, playsInline: true, srcObject: stream });
            const [reader] = await Promise.all([openEyes(), video.play().catch(() => {})]);
            const close = () => { reader?.close(); off(); };
            if (gone) return close();
            if (!reader) { off(); return setStage('tracker'); }
            l.eyes = { reader, video, close };
            stop = follow(reader, video, point => {
                const now = performance.now();
                l.frames = [...l.frames.filter(f => now - f.at <= BEFORE_CLICK), ...(point ? [{ at: now, point }] : [])];
            });
            setStage('dots');
        })();
        return () => { gone = true; stop(); if (!l.handed) l.eyes?.close(); };
    }, []);

    function touch() {
        const l = live.current, now = performance.now();
        const frames = l.frames.filter(f => now - f.at <= BEFORE_CLICK).map(f => f.point);
        if (frames.length < FRAMES_PER_DOT) return setAgain(true);
        setAgain(false);
        l.found.push(frames);
        l.frames = [];
        if (l.found.length < dots.length) return setAt(l.found.length);
        const calibration = calibrate(l.found, dots.map(([x, y]) => toCm(x, y)));
        if (calibration.right < DOTS_RIGHT) return setStage('poor');
        l.handed = true;
        onReady({ ...l.eyes!, calibration });
    }

    if (stage === 'dots') {
        const [x, y] = dots[at];
        return (
            <div className="fixed inset-0 z-50 bg-white" data-dot={at}>
                <div className="absolute inset-x-0 top-[20%] mx-auto max-w-md space-y-3 px-4 text-center">
                    <h1 className="text-2xl font-bold">{t('eyes.dots')}</h1>
                    <p role="status">{again ? t('eyes.again') : t('eyes.count', { n: at + 1 })}</p>
                </div>
                <button key={at} type="button" autoFocus onClick={touch} aria-label={t('eyes.dot', { n: at + 1 })} style={{ left: x, top: y }}
                    className="absolute grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-primary-700 bg-white"><span aria-hidden className="size-3 rounded-full bg-slate-900" /></button>
                <div className="absolute inset-x-0 top-[70%] text-center"><Button look="quiet" onClick={onSkip}>{t('eyes.without')}</Button></div>
            </div>
        );
    }
    return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
            <Title>{t('eyes.title')}</Title>
            <p role={stage === 'opening' ? 'status' : 'alert'} className="max-w-md text-xl">{t(`eyes.${stage}`)}</p>
            {stage === 'poor' && <Button onClick={() => { live.current.found = []; setAt(0); setStage('dots'); }}>{t('eyes.retry')}</Button>}
            <Button look={stage === 'opening' ? 'quiet' : 'secondary'} onClick={onSkip}>{t('eyes.without')}</Button>
        </div>
    );
}
