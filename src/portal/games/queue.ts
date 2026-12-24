/** Rounds wait on this device until the server has them, so a lost connection or a closed page loses nothing. */
import { ApiFailure, post } from '../api.ts';
import type { EndReason, GameEvent, Mode } from './engine.ts';

export type Round = {
    id: string; gameKey: string; gameVersion: number; mode: Mode; level: number; levelReason: string; seed: number; startedAt: string;
    endReason: EndReason; helped: boolean | null; events: GameEvent[];
    device: { width: number; height: number; pixelRatio: number; touch: boolean; language: string; frameMs: number | null; calm: boolean };
};
type Waiting = { childId: string; round: Round; running: boolean; savedAt: number };

const prefix = (accountId: string) => `neurobridge-round:${accountId}:`;
/** A running round ends itself when idle, so one this old belongs to a page that was closed. */
const ABANDONED = 5 * 60_000;

export function keep(accountId: string, childId: string, round: Round, running: boolean) {
    localStorage.setItem(prefix(accountId) + round.id, JSON.stringify({ childId, round, running, savedAt: Date.now() } satisfies Waiting));
}
const waiting = (accountId: string) => Object.keys(localStorage).filter(k => k.startsWith(prefix(accountId)))
    .map(key => ({ key, ...JSON.parse(localStorage.getItem(key)!) as Waiting }));
export const countWaiting = (accountId: string) => waiting(accountId).filter(w => !w.running).length;

let sending: Promise<void> | null = null;
/** Sends what is waiting. What cannot be sent now stays for the next try. */
export function sendWaiting(accountId: string) {
    sending ??= (async () => {
        for (const { key, childId, round, running, savedAt } of waiting(accountId)) {
            if (running && Date.now() - savedAt < ABANDONED) continue;
            try {
                await post(`/children/${childId}/games`, running ? { ...round, endReason: 'closed' } : round);
                localStorage.removeItem(key);
            } catch (error) {
                // Consent was withdrawn or access ended, so this round may not be kept anywhere
                if (error instanceof ApiFailure && (error.status === 403 || error.status === 404)) localStorage.removeItem(key);
                else if (!(error instanceof ApiFailure)) break; // offline
            }
        }
    })().finally(() => { sending = null; });
    return sending;
}
