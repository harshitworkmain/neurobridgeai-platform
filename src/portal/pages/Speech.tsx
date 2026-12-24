import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mic, Square, Volume2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { get, post, remove } from '../api.ts';
import { formatDate } from '../i18n.ts';
import { Button, ButtonLink, Field, Notice, Problem, Section, Select, TextArea, Title, useProblem, Waiting } from '../ui.tsx';
import { useChild, useConsents } from './Child.tsx';

const MARKS = ['right', 'close', 'not_yet', 'unclear'] as const;
type Mark = typeof MARKS[number];
type Kind = 'word' | 'sentence' | 'story';
type Target = { id: string; title: string; stage: 'assess' | 'practise'; kind: Kind; language: string; items: string[]; endedAt: string | null };
type Recording = { id: string; targetId: string; item: string; durationMs: number; helped: boolean; createdAt: string; mark: { mark: Mark; note: string; at: string } | null };
type Speech = { history: { hearing: 'normal' | 'problem' | 'not_done' | 'unsure'; concerns: string; createdAt: string } | null; targets: Target[]; recordings: Recording[] };
/** The longest one recording may be, in seconds */
const LIMIT: Record<Kind, number> = { word: 8, sentence: 15, story: 90 };

const useSpeech = (id: string) => useQuery({ queryKey: ['child', id, 'speech'], queryFn: () => get<Speech>(`/children/${id}/speech`) });

export function SpeechPage() {
    const id = useParams().childId!;
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const child = useChild(id);
    const consents = useConsents(id);
    const speech = useSpeech(id);
    const refresh = () => cache.invalidateQueries({ queryKey: ['child', id, 'speech'] });
    const saveHistory = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/speech/history`, body), onSuccess: refresh });
    const addTarget = useMutation({ mutationFn: (body: unknown) => post(`/children/${id}/speech/targets`, body), onSuccess: refresh });
    const end = useMutation({ mutationFn: (target: string) => remove(`/children/${id}/speech/targets/${target}`), onSuccess: refresh });
    if (!child.data || !consents.data || !speech.data) return <Waiting error={child.error ?? consents.error ?? speech.error} retry={refresh} />;

    const { mine, name } = child.data;
    const mayRecord = consents.data.find(c => c.purpose === 'voice')?.granted ?? false;
    const { history, targets, recordings } = speech.data;
    const waiting = recordings.filter(r => !r.mark);
    return (
        <div className="space-y-6">
            <ButtonLink look="secondary" to={`/app/children/${id}`}>{t('checkIn.toChild', { name })}</ButtonLink>
            <Title>{t('speech.title')}</Title>
            {!mayRecord && <Notice>{t(mine ? 'speech.needsConsent' : 'speech.waitingConsent')} {mine && <a className="font-semibold underline" href={`/app/children/${id}/sharing`}>{t('child.toConsent')}</a>}</Notice>}
            {history && history.hearing !== 'normal' && <Notice tone="warning">{t('speech.hearingFirst')}</Notice>}

            {!mine && waiting.length > 0 && (
                <Section title={t('speech.toReview', { n: waiting.length })}>
                    <ul className="divide-y divide-slate-300">{waiting.map(r => <RecordingRow key={r.id} childId={id} recording={r} mine={mine} onChange={refresh} />)}</ul>
                </Section>
            )}

            <Section title={t('speech.targets')}>
                <Problem>{end.error && problem(end.error)}</Problem>
                {targets.length === 0 && <p>{t(mine ? 'speech.noTargets' : 'speech.noTargetsYet')}</p>}
                <ul className="space-y-4">
                    {targets.map(target => {
                        const done = recordings.filter(r => r.targetId === target.id && r.mark && r.mark.mark !== 'unclear');
                        // Newest first, so the first ten are the latest
                        const latest = done.slice(0, 10);
                        return (
                            <li key={target.id} className="space-y-3 rounded-lg border border-slate-400 p-4">
                                <h3 className="text-lg font-semibold">{target.title}</h3>
                                <p>{t(`speech.stages.${target.stage}`)}, {t(`speech.kinds.${target.kind}`)}{target.endedAt && `, ${t('speech.ended')}`}</p>
                                {target.kind !== 'story' && <p lang={target.language}>{target.items.join(', ')}</p>}
                                <p>{latest.length ? t('speech.progress', { right: latest.filter(r => r.mark!.mark === 'right').length, total: latest.length }) : t('speech.noMarks')}</p>
                                {!target.endedAt && (
                                    <div className="flex flex-wrap gap-2">
                                        {mayRecord && <ButtonLink to={`practise/${target.id}`} aria-label={`${t('speech.start')}: ${target.title}`}>{t('speech.start')}</ButtonLink>}
                                        {!mine && <Button look="danger" disabled={end.isPending} aria-label={`${t('speech.end')}: ${target.title}`} onClick={() => end.mutate(target.id)}>{t('speech.end')}</Button>}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </Section>

            {!mine && (
                <Section title={t('speech.add')}>
                    <form className="space-y-4" onSubmit={e => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const { items, ...rest } = Object.fromEntries(new FormData(form)) as Record<string, string>;
                        addTarget.mutate({ ...rest, items: items.split('\n').map(x => x.trim()).filter(Boolean) }, { onSuccess: () => form.reset() });
                    }}>
                        <Problem>{addTarget.error && problem(addTarget.error)}</Problem>
                        <Field label={t('speech.targetTitle')} name="title" maxLength={100} required />
                        <Select label={t('speech.stage')} name="stage" options={t('speech.stages', { returnObjects: true })} />
                        <Select label={t('speech.kind')} name="kind" options={t('speech.kinds', { returnObjects: true })} />
                        <Select label={t('app.language')} name="language" options={t('addChild.languageNames', { returnObjects: true })} />
                        <TextArea label={t('speech.items')} hint={t('speech.itemsHint')} name="items" rows={5} required />
                        <Button type="submit" disabled={addTarget.isPending}>{t('app.save')}</Button>
                    </form>
                </Section>
            )}

            <Section title={t('speech.recordings')}>
                <p className="text-slate-600">{t('speech.kept')}</p>
                {recordings.length === 0 && <p>{t('speech.noRecordings')}</p>}
                <ul className="divide-y divide-slate-300">
                    {recordings.filter(r => mine || r.mark).map(r => <RecordingRow key={r.id} childId={id} recording={r} mine={mine} onChange={refresh} />)}
                </ul>
            </Section>

            <Section title={t('speech.history')}>
                {history
                    ? <><p>{t('speech.hearing')}: <strong>{t(`speech.hearingAnswers.${history.hearing}`)}</strong> ({formatDate(history.createdAt)})</p>{history.concerns && <p className="whitespace-pre-line">{history.concerns}</p>}</>
                    : <p>{t('speech.noHistory')}</p>}
                <details open={mine && !history}>
                    <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary-800">{t('speech.changeHistory')}</summary>
                    <form className="space-y-4" onSubmit={e => {
                        e.preventDefault();
                        saveHistory.mutate(Object.fromEntries(new FormData(e.currentTarget)));
                    }}>
                        <Problem>{saveHistory.error && problem(saveHistory.error)}</Problem>
                        <Select label={t('speech.hearing')} name="hearing" options={t('speech.hearingAnswers', { returnObjects: true })} defaultValue={history?.hearing ?? 'unsure'} />
                        <TextArea label={t('speech.concerns')} name="concerns" rows={4} maxLength={2000} defaultValue={history?.concerns} />
                        <Button type="submit" disabled={saveHistory.isPending}>{t('app.save')}</Button>
                    </form>
                </details>
            </Section>
        </div>
    );
}

function RecordingRow({ childId, recording: r, mine, onChange }: { childId: string; recording: Recording; mine: boolean; onChange: () => void }) {
    const { t } = useTranslation();
    const problem = useProblem();
    const [note, setNote] = useState(r.mark?.note ?? '');
    const path = `/children/${childId}/speech/recordings/${r.id}`;
    const sound = useMutation({
        mutationFn: async () => {
            const { mimeType, sound } = await get<{ mimeType: string; sound: string }>(path);
            return `data:${mimeType};base64,${sound}`;
        }
    });
    const mark = useMutation({ mutationFn: (value: Mark) => post(`${path}/marks`, { mark: value, note }), onSuccess: onChange });
    const erase = useMutation({ mutationFn: () => remove(path), onSuccess: onChange });
    const [sure, setSure] = useState(false);
    const failed = sound.error ?? mark.error ?? erase.error;
    return (
        <li className="space-y-3 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <span><strong className="block text-lg">{r.item}</strong>
                    {formatDate(r.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}, {t('games.seconds', { n: Math.round(r.durationMs / 1000) })}{r.helped && `, ${t('games.helpedYes')}`}
                </span>
                {r.mark && <span className="rounded-lg bg-slate-200 px-3 py-1 font-semibold">{t(`speech.marks.${r.mark.mark}`)}</span>}
            </div>
            {mine && r.mark?.note && <p>{t('speech.noteFrom')} {r.mark.note}</p>}
            <Problem>{failed && problem(failed)}</Problem>
            {sound.data
                ? <audio controls autoPlay src={sound.data} aria-label={`${t('speech.listen')}: ${r.item}`} className="w-full" />
                : <Button look="secondary" disabled={sound.isPending} aria-label={`${t('speech.listen')}: ${r.item}`} onClick={() => sound.mutate()}>{t('speech.listen')}</Button>}
            {!mine && (
                <div className="space-y-3">
                    <Field label={t('speech.note')} value={note} maxLength={1000} onChange={e => setNote(e.target.value)} />
                    <div role="group" aria-label={`${t('speech.mark')}: ${r.item}`} className="flex flex-wrap gap-2">
                        {MARKS.map(m => <Button key={m} look={r.mark?.mark === m ? 'primary' : 'secondary'} aria-pressed={r.mark?.mark === m} disabled={mark.isPending} onClick={() => mark.mutate(m)}>{t(`speech.marks.${m}`)}</Button>)}
                    </div>
                </div>
            )}
            {mine && (sure
                ? <div className="flex flex-wrap items-center gap-3"><span>{t('speech.sure')}</span><Button look="danger" disabled={erase.isPending} onClick={() => erase.mutate()}>{t('speech.erase')}</Button><Button look="secondary" onClick={() => setSure(false)}>{t('app.cancel')}</Button></div>
                : <Button look="danger" aria-label={`${t('speech.erase')}: ${r.item}`} onClick={() => setSure(true)}>{t('speech.erase')}</Button>)}
        </li>
    );
}

const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});
type Taken = { id: string; blob: Blob; url: string; durationMs: number };

/** One thing at a time: hear it, say it, listen back, keep it or try again. */
export function PractisePage() {
    const { childId, targetId } = useParams() as { childId: string; targetId: string };
    const { t } = useTranslation();
    const problem = useProblem();
    const cache = useQueryClient();
    const speech = useSpeech(childId);
    const target = speech.data?.targets.find(x => x.id === targetId && !x.endedAt);
    const [at, setAt] = useState(0);
    const [taken, setTaken] = useState<Taken | null>(null);
    const [recording, setRecording] = useState(false);
    const [micProblem, setMicProblem] = useState('');
    const recorder = useRef<MediaRecorder | null>(null);
    const timer = useRef(0);
    const save = useMutation({
        mutationFn: async ({ helped, item }: { helped: boolean; item: string }) => post(`/children/${childId}/speech/recordings`, {
            id: taken!.id, targetId, item, helped, durationMs: taken!.durationMs, mimeType: taken!.blob.type.split(';')[0], sound: await base64(taken!.blob)
        }),
        onSuccess: () => { drop(); setAt(n => n + 1); void cache.invalidateQueries({ queryKey: ['child', childId, 'speech'] }); }
    });
    const drop = () => { if (taken) URL.revokeObjectURL(taken.url); setTaken(null); };
    // Leaving the page must switch the microphone off
    useEffect(() => () => { clearTimeout(timer.current); recorder.current?.stream.getTracks().forEach(track => track.stop()); }, []);

    if (!speech.data) return <div className="p-6"><Waiting error={speech.error} retry={speech.refetch} /></div>;
    const back = <ButtonLink look="secondary" to={`/app/children/${childId}/speech`}>{t('speech.back')}</ButtonLink>;
    if (!target) return <div className="space-y-4 p-6"><Problem>{t('error.missing')}</Problem>{back}</div>;
    const item = target.items[at];

    async function record() {
        setMicProblem('');
        window.speechSynthesis?.cancel(); // the model voice must not end up in the recording
        let stream: MediaStream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
            return setMicProblem(t('speech.noMicrophone'));
        }
        const type = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(x => MediaRecorder.isTypeSupported(x));
        const machine = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 64_000 });
        const parts: Blob[] = [];
        const started = performance.now();
        machine.ondataavailable = e => parts.push(e.data);
        machine.onstop = () => {
            stream.getTracks().forEach(track => track.stop());
            const blob = new Blob(parts, { type: machine.mimeType });
            setRecording(false);
            setTaken({ id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob), durationMs: Math.round(performance.now() - started) });
        };
        recorder.current = machine;
        machine.start();
        setRecording(true);
        timer.current = window.setTimeout(stop, LIMIT[target!.kind] * 1000);
    }
    function stop() {
        clearTimeout(timer.current);
        if (recorder.current?.state === 'recording') recorder.current.stop();
    }
    function model() {
        const voice = window.speechSynthesis?.getVoices().find(v => v.lang.toLowerCase().startsWith(target!.language));
        if (!voice) return setMicProblem(t('speech.noVoice'));
        const line = new SpeechSynthesisUtterance(item);
        Object.assign(line, { voice, lang: voice.lang, rate: 0.8 });
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(line);
    }

    if (!item) {
        return <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center"><Title>{t('games.wellDone')}</Title><p>{t('speech.sent')}</p>{back}</div>;
    }
    return (
        <div className="flex min-h-screen flex-col items-center gap-6 p-6 text-center">
            <div className="self-end">{back}</div>
            <p className="text-slate-600">{t('speech.count', { n: at + 1, total: target.items.length })}</p>
            <h1 lang={target.language} className="max-w-2xl text-4xl font-bold">{item}</h1>
            {target.stage === 'practise' && target.kind !== 'story' && !recording && !taken && <Button look="secondary" onClick={model}><Volume2 aria-hidden className="mr-2" />{t('speech.model')}</Button>}
            <Problem>{micProblem || (save.error && problem(save.error))}</Problem>
            {taken ? (
                <div className="space-y-5">
                    <audio controls src={taken.url} aria-label={t('speech.listenBack')} />
                    <p className="font-medium">{t('speech.helped')}</p>
                    <div className="flex flex-wrap justify-center gap-3">
                        <Button disabled={save.isPending} onClick={() => save.mutate({ helped: false, item })}>{t('speech.keepAlone')}</Button>
                        <Button disabled={save.isPending} onClick={() => save.mutate({ helped: true, item })}>{t('speech.keepHelped')}</Button>
                        <Button look="secondary" disabled={save.isPending} onClick={drop}>{t('speech.retry')}</Button>
                    </div>
                </div>
            ) : (
                <>
                    <Button look={recording ? 'danger' : 'primary'} className="min-h-28 min-w-28 flex-col gap-2 rounded-full! text-lg" onClick={recording ? stop : record}>
                        {recording ? <Square aria-hidden className="size-10" /> : <Mic aria-hidden className="size-10" />}{t(recording ? 'speech.stop' : 'speech.record')}
                    </Button>
                    <p role="status">{recording && t('speech.recording')}</p>
                    {!recording && <Button look="secondary" onClick={() => setAt(at + 1)}>{t('checkIn.skip')}</Button>}
                </>
            )}
        </div>
    );
}
