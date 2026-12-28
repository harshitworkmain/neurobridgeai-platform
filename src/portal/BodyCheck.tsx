import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Body } from './bodyCamera.ts';
import { openTracker } from './pose.ts';
import { Button, Title } from './ui.tsx';

const LOOK_MS = 250;
/** So many looks in a row must find the body, so that a lucky one does not count */
const ENOUGH = 4;

/** Shows the camera's picture and says when the child can be seen well enough to begin. */
export function BodyCheck({ onReady, onSkip }: { onReady: (body: Body) => void; onSkip: () => void }) {
    const { t } = useTranslation();
    const video = useRef<HTMLVideoElement>(null);
    const [body, setBody] = useState<Body | null>(null);
    const [problem, setProblem] = useState<'noCamera' | 'noTracker' | null>(null);
    const [seen, setSeen] = useState(0);
    const handed = useRef(false);

    useEffect(() => {
        let gone = false, off = () => {};
        (async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
                off = () => stream.getTracks().forEach(track => track.stop());
                // The camera must go off with the page, also when the answer to the permission question comes late
                if (gone) return off();
                if (video.current) video.current.srcObject = stream;
                const tracker = await openTracker();
                if (gone) return;
                if (!tracker) { off(); return setProblem('noTracker'); }
                setBody({ stream, tracker, close: off });
            } catch {
                if (!gone) setProblem('noCamera');
            }
        })();
        return () => { gone = true; if (!handed.current) off(); };
    }, []);
    useEffect(() => {
        if (!body) return;
        const timer = setInterval(() => {
            const found = video.current && body.tracker(video.current, performance.now());
            setSeen(n => found ? n + 1 : 0);
        }, LOOK_MS);
        return () => clearInterval(timer);
    }, [body]);

    const good = seen >= ENOUGH;
    return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-sky-soft p-6 text-center">
            <Title>{t('screening.cameraTitle')}</Title>
            {!problem && <video ref={video} autoPlay muted playsInline aria-label={t('games.yourBody')} className={`aspect-4/3 w-full max-w-md -scale-x-100 rounded-3xl border-8 bg-slate-200 object-cover ${good ? 'border-primary-700' : 'border-slate-400'}`} />}
            <p role={problem ? 'alert' : 'status'} className="max-w-md text-xl font-semibold">{t(problem ? `games.${problem}` : !body ? 'eyes.opening' : good ? 'screening.seen' : 'screening.notSeen')}</p>
            {!problem && <p className="max-w-md">{t('screening.cameraHow')}</p>}
            <Button disabled={!good} onClick={() => { handed.current = true; onReady(body!); }}>{t('games.start')}</Button>
            <Button look="quiet" onClick={onSkip}>{t('screening.withoutCamera')}</Button>
        </div>
    );
}
