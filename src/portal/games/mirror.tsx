import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { randomFrom, shuffled, type Game, type ViewProps } from './engine.ts';

const FACES = ['happy', 'sad', 'surprised', 'calm', 'angry', 'scared', 'sleepy', 'silly'] as const;
type Feeling = typeof FACES[number];
const COUNTS = [3, 4, 5, 6, 8];
type State = { faces: Feeling[]; at: number; camera: boolean };

/** Practice only. The app cannot read faces, so it never says whether one was right, and it saves no picture. */
export const mirror: Game<State> = {
    key: 'mirror', version: 1, measureLevel: 1, moving: false, unscored: true,
    start(seed, level) {
        const count = COUNTS[level - 1];
        return { faces: shuffled(FACES.slice(0, Math.max(4, count)), randomFrom(seed)).slice(0, count), at: 0, camera: false };
    },
    apply(s, { type }) {
        if (type === 'camera') return { ...s, camera: true };
        return type === 'next' && s.at < s.faces.length ? { ...s, at: s.at + 1 } : s;
    },
    next: () => null,
    done: s => s.at === s.faces.length,
    success: () => 1,
    measures: s => ({ facesTried: s.at, sawThemselves: Number(s.camera) }),
    View: MirrorView
};

function MirrorView({ state: s, act, replay }: ViewProps<State>) {
    const { t } = useTranslation();
    const video = useRef<HTMLVideoElement>(null);
    const [stream, setStream] = useState<MediaStream | null>(null);
    const [failed, setFailed] = useState(false);
    const gone = useRef(false);
    useEffect(() => { if (video.current) video.current.srcObject = stream; }, [stream]);
    // The camera must go off with the page, also when the answer to the permission question comes late
    useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
    useEffect(() => () => stream?.getTracks().forEach(track => track.stop()), [stream]);
    const feeling = s.faces[s.at];
    if (!feeling) return null;
    async function open() {
        try {
            const live = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
            if (gone.current) return live.getTracks().forEach(track => track.stop());
            setFailed(false);
            setStream(live);
            act('camera', {});
        } catch {
            setFailed(true);
        }
    }
    return (
        <div className="mx-auto max-w-2xl space-y-5 text-center">
            <p className="text-3xl font-bold">{t(`games.feelings.${feeling}`)}</p>
            <div className="flex flex-wrap items-center justify-center gap-5">
                <Face feeling={feeling} />
                {stream && <video ref={video} autoPlay muted playsInline aria-label={t('games.yourFace')} className="size-48 -scale-x-100 rounded-3xl border-4 border-slate-400 object-cover sm:size-64" />}
            </div>
            <p>{t('games.mirrorNote')}</p>
            {failed && <p role="alert">{t('games.noCamera')}</p>}
            <div className="flex flex-wrap justify-center gap-3">
                {!stream && !replay && <button type="button" onClick={open} className="min-h-14 rounded-2xl border-4 border-slate-500 bg-white px-6 text-lg font-semibold">{t('games.showMe')}</button>}
                <button type="button" onClick={e => act('next', {}, e)} className="min-h-14 rounded-2xl bg-primary-700 px-8 text-xl font-semibold text-white">{t('games.nextFace')}</button>
            </div>
        </div>
    );
}

/** Left eyebrow (the right one is its mirror image), how open the eyes are, and the mouth */
const LOOKS: Record<Feeling, [string, number, string, boolean?]> = {
    happy: ['M25 32 Q33 27 41 32', 5, 'M30 62 Q50 86 70 62 Z', true], sad: ['M25 36 L41 29', 4, 'M34 76 Q50 62 66 76'],
    surprised: ['M25 24 Q33 18 41 24', 7, 'M50 60 a9 12 0 1 0 .1 0 Z', true], calm: ['M25 33 L41 33', 0, 'M38 69 Q50 75 62 69'],
    angry: ['M25 28 L42 37', 4, 'M34 74 L66 74'], scared: ['M25 31 L41 23', 7, 'M32 72 L39 66 L46 72 L54 66 L61 72 L68 66'],
    sleepy: ['M25 36 L41 36', 0, 'M50 66 a6 7 0 1 0 .1 0 Z', true], silly: ['M25 24 L41 32', 6, 'M32 64 Q50 78 68 64 M46 71 L46 82 Q52 90 58 82 L58 70']
};
function Face({ feeling }: { feeling: Feeling }) {
    const [brow, eye, mouth, filled] = LOOKS[feeling];
    const half = <g><path d={brow} fill="none" stroke="#7c2d12" strokeWidth="3.5" strokeLinecap="round" />{eye ? <circle cx="34" cy="46" r={eye} fill="#0f172a" /> : <path d="M27 46 Q34 51 41 46" fill="none" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />}</g>;
    return (
        <svg viewBox="0 0 100 100" aria-hidden className="size-48 sm:size-64">
            <circle cx="50" cy="50" r="46" fill="#fcd9b6" stroke="#7c2d12" strokeWidth="2.5" />
            {half}<g transform="translate(100 0) scale(-1 1)">{half}</g>
            <path d={mouth} fill={filled ? '#7f1d1d' : 'none'} stroke="#7f1d1d" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}
