/**
 * Looking around without an account: the server gave this tab a made-up parent and a made-up therapist, and one of them is shown.
 * Kept until the tab closes. Nothing here reaches the sign-in service or a real record (server/guest.ts).
 */
import { useSyncExternalStore } from 'react';

type Person = { id: string; key: string };
export type Side = 'parent' | 'therapist';
export type Guest = { parent: Person; therapist: Person; until: number; as: Side };

const KEY = 'neurobridge-guest';
const listeners = new Set<() => void>();
function read(): Guest | null {
    try {
        const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Guest | null;
        return kept && kept.until > Date.now() ? kept : null;
    } catch { return null; }
}
let now = read();
let ended = false;

export const guest = () => now;
/** The time was up, or the server started again, so the sign-in page can say why it is there */
export const guestEnded = () => ended;
export function setGuest(next: Guest | null, over = false) {
    now = next;
    ended = over;
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
    listeners.forEach(tell => tell());
}
export const onGuest = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };
export const useGuest = () => useSyncExternalStore(onGuest, guest);
