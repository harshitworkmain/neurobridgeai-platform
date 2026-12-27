/** Rounds wait on this device, scrambled, until the server has them, so a lost connection or a closed page loses nothing. */
import { ApiFailure, post } from '../api.ts';
import { seal, unseal } from '../vault.ts';
import { fitting, type EndReason, type GameEvent, type Mode } from './engine.ts';

export type Round = {
    id: string; gameKey: string; gameVersion: number; mode: Mode; level: number; levelReason: string; seed: number; startedAt: string;
    /** Empty in Measure mode, where every child gets the same level */
    ruleLevel: number | null; levelByChance: boolean | null; levelProbability: number | null;
    /** The trained model that proposed the level. Left out while the hand-written rule chooses. */
    levelModel?: string | null;
    endReason: EndReason; helped: boolean | null; events: GameEvent[];
    device: { width: number; height: number; pixelRatio: number; touch: boolean; language: string; frameMs: number | null; calm: boolean };
};
type Waiting = { childId: string; round: Round; running: boolean; savedAt: number };

const prefix = (accountId: string) => `neurobridge-round:${accountId}:`;
/** A running round ends itself when idle, so one this old belongs to a page that was closed. */
const ABANDONED = 5 * 60_000;

const next = new Map<string, Waiting>();
let writing: Promise<void> | null = null;
/** Writes one at a time and always the newest, so a slow write never covers a later one. */
const written = () => writing ??= (async () => {
    while (next.size) {
        const [key, item] = next.entries().next().value!;
        next.delete(key);
        const sealed = await seal(item).catch(() => null);
        if (sealed && !next.has(key)) localStorage.setItem(key, sealed);
    }
})().finally(() => { writing = null; });

export function keep(accountId: string, childId: string, round: Round, running: boolean) {
    next.set(prefix(accountId) + round.id, { childId, round, running, savedAt: Date.now() });
    void written();
}
const keysOf = (accountId: string) => Object.keys(localStorage).filter(k => k.startsWith(prefix(accountId)));
export const isWaiting = (accountId: string, roundId: string) => localStorage.getItem(prefix(accountId) + roundId) !== null;

let sending = Promise.resolve();
/** Sends what is waiting, one call after the other. What cannot be sent now stays for the next try. */
export function sendWaiting(accountId: string) {
    sending = sending.then(async () => {
        await written();
        for (const key of keysOf(accountId)) {
            const item = await unseal<Waiting>(localStorage.getItem(key));
            if (!item) { localStorage.removeItem(key); continue; }
            const { childId, round, running, savedAt } = item;
            if (running && Date.now() - savedAt < ABANDONED) continue;
            try {
                await post(`/children/${childId}/games`, fitting(running ? { ...round, endReason: 'closed' } : round));
                localStorage.removeItem(key);
            } catch (error) {
                // Consent was withdrawn or access ended, so this round may not be kept anywhere
                if (error instanceof ApiFailure && (error.status === 403 || error.status === 404)) localStorage.removeItem(key);
                else if (!(error instanceof ApiFailure)) break; // offline
            }
        }
    }).catch(() => {});
    return sending;
}
