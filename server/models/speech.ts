/**
 * The speech model is too large for this server: it needs a speech recogniser of more than a gigabyte. It runs in its own
 * small service (ml/speech_service), and this server sends it one recording at a time. Off until SPEECH_MODEL_URL is set.
 */
import { z } from 'zod';
import type { SpeechReply } from './heads.ts';

const reply = z.object({
    model: z.string().max(80), modelId: z.string().max(40), cut: z.number().min(0).max(1),
    words: z.array(z.object({
        word: z.string().max(60),
        sounds: z.array(z.object({ sound: z.string().max(8), start: z.number(), end: z.number(), chance: z.number().min(0).max(1) })).max(40)
    })).max(120)
});

/** Null means the service looked at the recording and could not score it. A throw means the service could not be reached. */
export type SpeechService = (sound: Buffer, mimeType: string, text: string) => Promise<SpeechReply | null>;

export function speechService(url = process.env.SPEECH_MODEL_URL, key = process.env.SPEECH_MODEL_KEY, send: typeof fetch = fetch): SpeechService | null {
    if (!url) return null;
    return async (sound, mimeType, text) => {
        const res = await send(new URL('/score', url), {
            method: 'POST', signal: AbortSignal.timeout(120_000),
            headers: { 'Content-Type': 'application/json', ...(key && { Authorization: `Bearer ${key}` }) },
            body: JSON.stringify({ audio: sound.toString('base64'), mimeType, text })
        });
        if (res.status === 422) return null;
        if (!res.ok) throw new Error(`the speech service answered ${res.status}`);
        return reply.parse(await res.json());
    };
}
