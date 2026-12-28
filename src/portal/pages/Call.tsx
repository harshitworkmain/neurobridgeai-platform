import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Mic, MicOff, PhoneOff, Video } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { startCall, type CallState } from '../call.ts';
import { useGuest } from '../guest.ts';
import { Back, Button, ButtonLink, Emergency, Notice, Problem, Title, Waiting } from '../ui.tsx';
import { useVisits } from './Visits.tsx';

/** Shows a stream. Your own picture is mirrored and silent. */
function Picture({ stream, own = false, label, className }: { stream: MediaStream; own?: boolean; label: string; className: string }) {
    const box = useRef<HTMLVideoElement>(null);
    useEffect(() => { box.current!.srcObject = stream; }, [stream]);
    return <video ref={box} autoPlay playsInline muted={own} aria-label={label} className={`bg-slate-900 ${own ? '-scale-x-100 object-cover' : 'object-contain'} ${className}`} />;
}

export function CallPage() {
    const { childId, visitId } = useParams() as { childId: string; visitId: string };
    const { t } = useTranslation();
    const visits = useVisits(childId);
    const guest = useGuest();
    const [mine, setMine] = useState<MediaStream | null>(null);
    const [theirs, setTheirs] = useState<MediaStream | null>(null);
    const [state, setState] = useState<CallState | 'left' | null>(null);
    const [problem, setProblem] = useState('');
    const [on, setOn] = useState({ audio: true, video: true });
    const leave = useRef(() => {});
    const devices = useRef<MediaStream | null>(null);
    const gone = useRef(false);
    const release = () => { leave.current(); devices.current?.getTracks().forEach(track => track.stop()); devices.current = null; };
    // Leaving the page must switch the camera and microphone off
    useEffect(() => { gone.current = false; return () => { gone.current = true; release(); }; }, []);

    if (!visits.data) return <div className="p-6"><Waiting error={visits.error} retry={visits.refetch} /></div>;
    const back = `/app/children/${childId}/visits`;
    const visit = visits.data.find(v => v.id === visitId && v.place === 'video' && !v.cancelledAt);
    if (!visit) return <div className="space-y-4 p-6"><Problem>{t('error.missing')}</Problem><Back to={back}>{t('call.back')}</Back></div>;
    if (guest) return <div className="space-y-4 p-6"><Notice>{t('guest.noCalls')}</Notice><Back to={back}>{t('call.back')}</Back></div>;

    async function join() {
        setProblem('');
        const ask = (video: boolean) => navigator.mediaDevices.getUserMedia({ audio: true, video: video && { width: { ideal: 1280 }, height: { ideal: 720 } } });
        let stream: MediaStream;
        try {
            // Without a camera the two can still talk
            stream = await ask(true).catch(() => ask(false));
        } catch {
            return setProblem(t('call.noDevices'));
        }
        if (gone.current) return stream.getTracks().forEach(track => track.stop());
        devices.current = stream;
        setMine(stream);
        setOn({ audio: true, video: stream.getVideoTracks().length > 0 });
        leave.current = startCall(`/children/${childId}/appointments/${visitId}/call`, stream, next => {
            setState(next);
            if (next === 'replaced' || next === 'closed') { release(); setMine(null); }
        }, setTheirs);
    }
    function hangUp() {
        release();
        setMine(null);
        setTheirs(null);
        setState('left');
    }
    const flip = (kind: 'audio' | 'video') => {
        const next = !on[kind];
        mine!.getTracks().filter(track => track.kind === kind).forEach(track => { track.enabled = next; });
        setOn({ ...on, [kind]: next });
    };

    if (!mine) {
        return (
            <div className="mx-auto max-w-2xl space-y-7 px-5 py-6 sm:py-10">
                <Back to={back}>{t('call.back')}</Back>
                <Emergency />
                <Title>{t(state === 'left' ? 'call.over' : 'call.title')}</Title>
                {(state === 'replaced' || state === 'closed') && <Notice tone="warning">{t(`call.states.${state}`)}</Notice>}
                <ul className="lift list-disc space-y-2 rounded-3xl bg-white p-6 pl-11">{(t('call.before', { returnObjects: true }) as string[]).map(x => <li key={x}>{x}</li>)}</ul>
                <Problem>{problem}</Problem>
                <div className="flex flex-wrap gap-3">
                    <Button onClick={join}><Video aria-hidden className="size-5" />{t(state ? 'call.again' : 'call.join')}</Button>
                    {state === 'left' && <ButtonLink look="secondary" to={back}>{t('call.back')}</ButtonLink>}
                </div>
            </div>
        );
    }
    return (
        <div className="on-dark relative flex h-dvh flex-col bg-slate-900 text-white">
            <h1 className="sr-only">{t('call.title')}</h1>
            <div className="relative min-h-0 flex-1">
                {theirs && <Picture stream={theirs} label={t('call.theirs')} className="size-full" />}
                <p role="status" className={`absolute inset-x-4 text-center text-xl font-semibold ${theirs && state === 'connected' ? 'sr-only' : 'top-1/3'}`}><span className="inline-block rounded-2xl bg-slate-900 px-5 py-3">{t(`call.states.${state as CallState}`)}</span></p>
                {on.video && <Picture own stream={mine} label={t('call.mine')} className="absolute bottom-4 right-4 aspect-[4/3] w-32 rounded-2xl ring-2 ring-white sm:w-56" />}
            </div>
            <div className="flex flex-wrap justify-center gap-3 bg-slate-900 p-4">
                <Button look="secondary" aria-pressed={!on.audio} onClick={() => flip('audio')}>{on.audio ? <Mic aria-hidden className="size-5" /> : <MicOff aria-hidden className="size-5" />}{t(on.audio ? 'call.mute' : 'call.muted')}</Button>
                {mine.getVideoTracks().length > 0 && <Button look="secondary" aria-pressed={!on.video} onClick={() => flip('video')}>{on.video ? <Camera aria-hidden className="size-5" /> : <CameraOff aria-hidden className="size-5" />}{t(on.video ? 'call.hide' : 'call.hidden')}</Button>}
                <Button look="danger" onClick={hangUp}><PhoneOff aria-hidden className="size-5" />{t('call.leave')}</Button>
            </div>
        </div>
    );
}
