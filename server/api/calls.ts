/**
 * Brings the two sides of a video visit together. Sound and picture go between their devices (or through the
 * relay, still encrypted) and never through this server. Nothing here is saved, so one server process must hold all calls.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { z } from 'zod';

export const signal = z.discriminatedUnion('type', [
    z.strictObject({ type: z.enum(['offer', 'answer']), sdp: z.string().max(40_000) }),
    z.strictObject({ type: z.literal('candidate'), candidate: z.string().max(1000), sdpMid: z.string().max(40).nullable(), sdpMLineIndex: z.int().min(0).max(20).nullable() })
]);
export type Signal = z.infer<typeof signal>;
export type Side = 'family' | 'professional';
type Peer = { id: string; seen: number; inbox: { n: number; signal: Signal }[] };
type Room = Partial<Record<Side, Peer>>;

/** A side that has been silent this long has left */
const GONE = 20_000;
const rooms = new Map<string, Room>();
let counter = Date.now(); // still rising after a restart, so an old receipt never hides a new message
const other = (side: Side): Side => side === 'family' ? 'professional' : 'family';

/** One exchange: hand in messages for the other side, collect the ones waiting for this side. */
export function exchange(visit: string, side: Side, peer: string, received: number, signals: Signal[], to: string | null, now = Date.now()) {
    for (const [id, room] of rooms) if (!Object.values(room).some(p => now - p.seen < GONE)) rooms.delete(id);
    const room = rooms.get(visit) ?? {};
    rooms.set(visit, room);
    // Opening the call on a second device or after a reload takes over from the first
    if (room[side]?.id !== peer) {
        if (room[side] && received >= 0) return { replaced: true as const };
        room[side] = { id: peer, seen: now, inbox: [] };
    }
    const me = room[side]!;
    me.seen = now;
    me.inbox = me.inbox.filter(m => m.n > received);
    const them = room[other(side)];
    const here = them && now - them.seen < GONE ? them : undefined;
    // Messages meant for a page that was since closed would confuse the new one
    if (here && here.id === to) for (const s of signals) if (here.inbox.length < 200) here.inbox.push({ n: ++counter, signal: s });
    return { replaced: false as const, other: here?.id ?? null, inbox: me.inbox };
}

export function leave(visit: string, side: Side, peer: string) {
    const room = rooms.get(visit);
    if (room?.[side]?.id === peer) delete room[side];
}

/** The relay password works for a few hours only (the "use-auth-secret" setting of coturn). */
export function relays(env = process.env, now = Date.now()) {
    const list = (value?: string) => (value ?? '').split(',').map(u => u.trim()).filter(Boolean);
    const turn = list(env.TURN_URLS);
    if (turn.length && env.TURN_SECRET) {
        const username = `${Math.floor(now / 1000) + 6 * 3600}:${randomBytes(6).toString('hex')}`;
        return [{ urls: turn, username, credential: createHmac('sha1', env.TURN_SECRET).update(username).digest('base64') }];
    }
    return [{ urls: list(env.STUN_URLS || 'stun:stun.l.google.com:19302') }];
}
