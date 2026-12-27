import { createClient } from '@supabase/supabase-js';
import { API_BASE } from '../config/api.js';

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = import.meta.env;
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

/** Used for signing in only. All records go through our own server. */
export const supabase = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_PUBLISHABLE_KEY || 'missing');

export class ApiFailure extends Error {
    status: number;
    constructor(status: number) {
        super(`Request failed: ${status}`);
        this.status = status;
    }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const { data } = await supabase.auth.getSession();
    const res = await fetch(`${API_BASE}/api/v2${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!res.ok) throw new ApiFailure(res.status);
    return res.json() as Promise<T>;
}

export const get = <T>(path: string) => request<T>('GET', path);
export const post = <T = unknown>(path: string, body: unknown) => request<T>('POST', path, body);
export const patch = <T = unknown>(path: string, body: unknown) => request<T>('PATCH', path, body);
export const remove = <T = unknown>(path: string) => request<T>('DELETE', path);

export type Role = 'clinician' | 'therapist' | 'clinic_admin';
export type Purpose = 'care' | 'camera' | 'voice' | 'research';
export type Me = {
    account: { id: string; displayName: string; locale: string; code: string; emailReminders: boolean } | null;
    roles: { clinicId: string; clinicName: string; role: Role }[];
    moderator: boolean;
    needsSecondStep: boolean;
    /** Whether this server can send emails */
    canEmail: boolean;
};
/** `deleteOn` is set while the record waits to be deleted */
export type ChildSummary = { id: string; name: string; birthMonth: string; mine: boolean; deleteOn: string | null };
export type Child = ChildSummary & {
    homeLanguages: string[];
    packs: { key: string; name: string }[];
    diagnoses: { id: string; codeSystem: string; code: string; label: string; diagnosedOn: string | null }[];
    guardians: { accountId: string; name: string; relationship: string; checked: { at: string; clinicName: string } | null }[];
};
export type Consent = { id: number; purpose: Purpose; granted: boolean; givenAt: string; /** The text the family agreed to speaks of following the eyes */ eyes: boolean };
export type ConsentDocument = { id: string; purpose: Purpose; version: number; locale: string; body: string };
export type CareLink = { id: string; accountId: string; name: string; clinicName: string; since: string };
export type Practitioner = { accountId: string; name: string; clinicId: string; clinicName: string; role: Role; registrationNumber: string | null };
export type CheckIn = {
    id: string; resultId: string; createdAt: string; advice: 'urgent' | 'monitor' | 'routine' | 'incomplete';
    instrument: string; instrumentVersion: string; scorer: string; scorerVersion: string; answers: Record<string, 'yes' | 'no' | undefined>; answeredBy: string | null;
    reviews: { id: number; verdict: 'agree' | 'disagree' | 'cannot_tell'; note: string; at: string; by: string | null }[];
};
export type Instrument = { questions: { id: string; domain: string; concernIf: 'yes' | 'no'; text: { en: string; hi: string } }[] };
export type LogEntry = { at: string; action: string; entity: string; by: string | null };
export type StaffMember = { accountId: string; name: string; role: Role };
