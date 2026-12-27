/** The real API on a fresh database in memory, with one clinic and one person of every kind. */
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { supabaseTokens } from '../../server/api/auth.ts';
import { createApi } from '../../server/api/index.ts';
import * as s from '../../server/database/schema.ts';
import type { Database } from '../../server/database/session.ts';
import { memoryFiles } from '../../server/files.ts';
import { verified } from '../../server/models/heads.ts';
import { readModels } from '../../server/models/portable.ts';
import type { Scorer } from '../../server/models/score.ts';
import { speechService } from '../../server/models/speech.ts';
import { fixtures, shelfOf } from '../support/models.ts';

const ISSUER = 'https://test.supabase.co';
export type Person = { id: string; token: string; code: string };

export async function world() {
    const db = drizzle(new PGlite(), { schema: s, casing: 'snake_case' }) as unknown as Database;
    await migrate(db as never, { migrationsFolder: 'server/database/migrations' });
    const pair = await generateKeyPair('ES256');
    const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(pair.publicKey), kid: 'test', alg: 'ES256' }] });

    // The trained models if they are in the folder, else small made-up ones. The report says which.
    const real = verified(readModels());
    const trained = real.models.length > 0;
    const scorer: Scorer = { shelf: trained ? real : shelfOf(fixtures()), speech: speechService() };
    const files = memoryFiles();
    const app = express();
    app.use('/api/v2', createApi(db, supabaseTokens(ISSUER, keys), files, { shelf: scorer.shelf, speech: Boolean(scorer.speech) }));
    const server = await new Promise<Server>(done => { const it = app.listen(0, '127.0.0.1', () => done(it)); });
    server.keepAliveTimeout = 600_000; // a long job in between must not cut the line
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v2`;

    const sign = (id: string, aal: string) => new SignJWT({ role: 'authenticated', aal }).setProtectedHeader({ alg: 'ES256', kid: 'test' })
        .setSubject(id).setAudience('authenticated').setIssuer(`${ISSUER}/auth/v1`).setExpirationTime('2h').sign(pair.privateKey);

    /** `body` as text is sent as it is, to try broken JSON. */
    async function call(who: Pick<Person, 'token'> | null, method: string, path: string, body?: unknown) {
        const res = await fetch(base + path, {
            method: method.toUpperCase(), headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${who.token}` }) },
            body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
        });
        const text = await res.text();
        let data: any = text;
        try { data = JSON.parse(text); } catch { /* not JSON: kept as text */ }
        return { status: res.status, data };
    }
    async function ok(...args: Parameters<typeof call>) {
        const { status, data } = await call(...args);
        if (status !== 200) throw new Error(`${args[1]} ${args[2]}: ${status} ${JSON.stringify(data).slice(0, 300)}`);
        return data;
    }
    async function person(name: string, aal = 'aal1'): Promise<Person> {
        const id = randomUUID(), token = await sign(id, aal);
        await ok({ token }, 'post', '/me', { displayName: name });
        return { id, token, code: (await ok({ token }, 'get', '/me')).account.code };
    }
    const clinicId = randomUUID();
    await db.insert(s.clinics).values({ id: clinicId, name: 'Made-up clinic' });
    const admin = await person('Clinic admin', 'aal2'), clinician = await person('Dr Made-up', 'aal2'), unlinked = await person('Another therapist', 'aal2');
    await db.insert(s.clinicMembers).values({ clinicId, accountId: admin.id, role: 'clinic_admin' });
    await ok(admin, 'post', `/clinics/${clinicId}/staff`, { code: clinician.code, role: 'clinician', registrationNumber: 'T-1' });
    await ok(admin, 'post', `/clinics/${clinicId}/staff`, { code: unlinked.code, role: 'therapist', registrationNumber: null });
    const moderator = await person('Moderator', 'aal2');
    await db.insert(s.moderators).values({ accountId: moderator.id });
    const noAccount = { token: await sign(randomUUID(), 'aal1') }, oneStep = { ...clinician, token: await sign(clinician.id, 'aal1') };

    const documents = await ok(admin, 'get', '/consent-documents') as { id: string; purpose: string; version: number; locale: string }[];
    const newest = (purpose: string) => documents.filter(d => d.purpose === purpose && d.locale === 'en').sort((a, b) => b.version - a.version)[0].id;
    const consent = (who: Person, childId: string, purpose: string, granted = true) =>
        ok(who, 'post', `/children/${childId}/consents`, { purpose, documentId: newest(purpose), granted });
    const share = (who: Person, childId: string) => ok(who, 'post', `/children/${childId}/care-links`, { clinicId, accountId: clinician.id });

    return {
        db, files, scorer, trained, base, call, ok, person, consent, share, newest, clinicId, admin, clinician, unlinked, moderator, noAccount, oneStep,
        close: () => { server.closeAllConnections(); server.close(); }
    };
}
export type World = Awaited<ReturnType<typeof world>>;
