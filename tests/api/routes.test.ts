/** Starts the real API over HTTP and calls every route as every kind of person. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import * as s from '../../server/database/schema.ts';
import { supabaseTokens } from '../../server/api/auth.ts';
import { createApi } from '../../server/api/index.ts';
import { routes } from '../../server/api/routes.ts';
import { deleteOldRecordings } from '../../server/database/cleanup.ts';
import { memoryFiles } from '../../server/files.ts';
import type { Database } from '../../server/database/session.ts';

const SUPABASE = 'https://test.supabase.co';
const db = drizzle(new PGlite(), { schema: s, casing: 'snake_case' }) as unknown as Database;
const files = memoryFiles();
let server: Server;
let base: string;
let key: CryptoKey;

type Person = { id: string; token: string; code?: string };
const people = {} as Record<'parentA' | 'parentB' | 'clinician' | 'clinicianNoMfa' | 'unlinked' | 'admin' | 'noAccount', Person>;
const clinicId = randomUUID();
const docs: Record<string, string> = {};
let childA: string;
let childB: string;
let linkId: string;

const sign = (id: string, claims = {}, options: { issuer?: string; expires?: string; key?: CryptoKey } = {}) =>
    new SignJWT({ role: 'authenticated', aal: 'aal1', ...claims }).setProtectedHeader({ alg: 'ES256', kid: 'test' })
        .setSubject(id).setAudience('authenticated').setIssuer(options.issuer ?? `${SUPABASE}/auth/v1`)
        .setExpirationTime(options.expires ?? '5m').sign(options.key ?? key);

async function call(who: Person | string | null, method: string, path: string, body?: unknown) {
    const token = typeof who === 'string' ? who : who?.token;
    const res = await fetch(base + path, {
        method: method.toUpperCase(),
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() as any };
}
const ok = async (...args: Parameters<typeof call>) => {
    const res = await call(...args);
    assert.equal(res.status, 200, `${args[1]} ${args[2]}: ${JSON.stringify(res.data)}`);
    return res.data;
};

const answers = (concerns: number) => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`q${i + 1}`, i < concerns ? 'no' : 'yes']));
const visit = (concerns = 10, extra = {}) => ({ id: randomUUID(), packKey: 'autism', answers: answers(concerns), camera: null, appVersion: 'test', ...extra });

const round = (extra = {}) => ({
    id: randomUUID(), gameKey: 'memory', gameVersion: 1, mode: 'play', level: 1, levelReason: 'first', seed: 7, startedAt: new Date().toISOString(),
    endReason: 'finished', helped: null, device: { width: 1, height: 1, pixelRatio: 1, touch: true, language: 'en', frameMs: 16.7 },
    events: [{ t: 0, type: 'start', data: {} }, { t: 3000, type: 'hide', data: {} }, { t: 3500, type: 'tap', data: { card: 2, x: 0.5, y: 0.4 } }], ...extra
});

const SOUND = Buffer.alloc(200, 7).toString('base64');
const target = () => ({ title: 'K at the start', stage: 'practise', kind: 'word', language: 'en', items: ['cat', 'key'] });
const recording = (targetId: string, extra = {}) => ({ id: randomUUID(), targetId, item: 'cat', mimeType: 'audio/webm', durationMs: 900, helped: false, sound: SOUND, ...extra });

/** A valid body for every route that takes one, so a refusal can only come from the access rules. */
const bodies: Record<string, () => unknown> = {
    'post /me': () => ({ displayName: 'X' }),
    'post /children': () => ({ name: 'New', birthDate: '2023-01-15', homeLanguages: ['hi', 'en'], relationship: 'parent' }),
    'patch /children/:childId': () => ({ name: 'Renamed' }),
    'post /children/:childId/packs': () => ({ packKey: 'speech' }),
    'post /children/:childId/diagnoses': () => ({ codeSystem: 't', code: '1', label: 'x', diagnosedOn: null }),
    'post /children/:childId/consents': () => ({ purpose: 'research', documentId: docs.research, granted: true }),
    'post /children/:childId/care-links': () => ({ clinicId, accountId: people.unlinked.id }),
    'post /children/:childId/assessments': () => visit(),
    'post /children/:childId/games': () => round(),
    'post /children/:childId/speech/history': () => ({ hearing: 'not_done', concerns: '' }),
    'post /children/:childId/speech/targets': target,
    'post /children/:childId/speech/recordings': () => recording(randomUUID()),
    'post /children/:childId/speech/recordings/:id/marks': () => ({ mark: 'right', note: '' }),
    'patch /me': () => ({ locale: 'hi' }),
    'post /find-practitioner': () => ({ code: people.clinician.code }),
    'post /children/:childId/guardians': () => ({ code: people.unlinked.code, relationship: 'aunt' }),
    'post /clinics/:id/staff': () => ({ code: people.parentB.code, role: 'therapist', registrationNumber: null }),
    'post /clinics/:id/staff/end': () => ({ accountId: people.clinician.id, role: 'clinician' })
};
const fill = (path: string) => path.replace(':childId', childA).replace(':id', path.startsWith('/clinics') ? clinicId : linkId);

before(async () => {
    await migrate(db as never, { migrationsFolder: 'server/database/migrations' });
    const pair = await generateKeyPair('ES256');
    key = pair.privateKey;
    const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(pair.publicKey), kid: 'test', alg: 'ES256' }] });

    const app = express();
    app.use('/api/v2', createApi(db, supabaseTokens(SUPABASE, keys), files));
    await new Promise<void>(done => { server = app.listen(0, '127.0.0.1', () => done()); });
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v2`;

    for (const name of ['parentA', 'parentB', 'clinician', 'unlinked', 'admin', 'noAccount'] as const) {
        const id = randomUUID();
        people[name] = { id, token: await sign(id, { aal: name.startsWith('parent') ? 'aal1' : 'aal2' }) };
        if (name === 'noAccount') continue;
        await ok(people[name], 'post', '/me', { displayName: name });
        people[name].code = (await ok(people[name], 'get', '/me')).account.code;
    }
    people.clinicianNoMfa = { id: people.clinician.id, token: await sign(people.clinician.id) };

    await db.insert(s.clinics).values({ id: clinicId, name: 'Test clinic' });
    await db.insert(s.clinicMembers).values({ clinicId, accountId: people.admin.id, role: 'clinic_admin' });
    for (const purpose of ['care', 'camera', 'research', 'voice'] as const) {
        const [doc] = await db.insert(s.consentDocuments).values({ purpose, version: 99, locale: 'en', body: 'Test' }).returning();
        docs[purpose] = doc.id;
    }
    for (const who of [people.clinician, people.unlinked]) {
        await ok(people.admin, 'post', `/clinics/${clinicId}/staff`, { code: who.code, role: 'clinician', registrationNumber: 'T-1' });
    }
    childA = (await ok(people.parentA, 'post', '/children', { name: 'Child A', birthDate: '2022-05-17', homeLanguages: ['hi', 'en'], relationship: 'mother' })).id;
    childB = (await ok(people.parentB, 'post', '/children', { name: 'Child B', birthDate: '2022-05-17', homeLanguages: [], relationship: 'father' })).id;
    await ok(people.parentA, 'post', `/children/${childA}/consents`, { purpose: 'care', documentId: docs.care, granted: true });
    linkId = (await ok(people.parentA, 'post', `/children/${childA}/care-links`, { clinicId, accountId: people.clinician.id })).id;
});
after(() => { server.closeAllConnections(); server.close(); });

test('every route that takes a body is covered here', () => {
    assert.deepEqual(routes.filter(r => r.body).map(r => `${r.method} ${r.path}`).sort(), Object.keys(bodies).sort());
});

test('every route refuses missing, forged, expired and foreign tokens', async () => {
    const other = (await generateKeyPair('ES256')).privateKey;
    const id = people.parentA.id;
    const bad = [null, 'nonsense', await sign(id, {}, { key: other }), await sign(id, {}, { expires: '-1m' }),
        await sign(id, {}, { issuer: 'https://evil.supabase.co/auth/v1' }), await sign(id, { role: 'anon' }), await sign(id, { is_anonymous: true })];
    for (const r of routes) {
        for (const token of bad) {
            assert.equal((await call(token, r.method, fill(r.path), bodies[`${r.method} ${r.path}`]?.())).status, 401, `${r.method} ${r.path}`);
        }
    }
});

for (const name of ['parentB', 'clinicianNoMfa', 'unlinked', 'admin', 'noAccount'] as const) {
    test(`no route opens child A to ${name}`, async () => {
        for (const r of routes.filter(r => r.path.includes(':childId'))) {
            const res = await call(people[name], r.method, fill(r.path), bodies[`${r.method} ${r.path}`]?.());
            assert.equal(res.status, 404, `${r.method} ${r.path}`);
        }
        const list = await call(people[name], 'get', '/children');
        assert.ok(!JSON.stringify(list.data).includes(childA));
    });
}

test('a parent and a linked clinician see the profile', async () => {
    for (const who of [people.parentA, people.clinician]) {
        const child = await ok(who, 'get', `/children/${childA}`);
        assert.equal(child.name, 'Child A');
        assert.equal(child.birthMonth, '2022-05-01');
        assert.deepEqual(child.homeLanguages, ['hi', 'en']);
    }
});

test('a linked clinician cannot act as the guardian', async () => {
    const c = people.clinician;
    assert.equal((await call(c, 'patch', `/children/${childA}`, { name: 'x' })).status, 403);
    assert.equal((await call(c, 'post', `/children/${childA}/consents`, bodies['post /children/:childId/consents']())).status, 403);
    assert.equal((await call(c, 'post', `/children/${childA}/care-links`, bodies['post /children/:childId/care-links']())).status, 403);
    assert.deepEqual(await ok(c, 'get', `/children/${childA}/access-log`), []);
});

test('a parent cannot record a diagnosis, and a linked clinician can', async () => {
    const body = bodies['post /children/:childId/diagnoses']();
    assert.equal((await call(people.parentA, 'post', `/children/${childA}/diagnoses`, body)).status, 403);
    await ok(people.clinician, 'post', `/children/${childA}/diagnoses`, body);
});

test('staff routes work only for that clinic’s admin', async () => {
    for (const who of [people.parentA, people.clinician, people.noAccount]) {
        // Someone without an account cannot even look up a code
        assert.equal((await call(who, 'post', `/clinics/${clinicId}/staff`, bodies['post /clinics/:id/staff']())).status, who === people.noAccount ? 404 : 403);
        assert.equal((await call(who, 'post', `/clinics/${clinicId}/staff/end`, bodies['post /clinics/:id/staff/end']())).status, 404);
    }
    assert.deepEqual(await ok(people.parentA, 'get', `/clinics/${clinicId}/staff`), []);
    assert.equal((await ok(people.admin, 'get', `/clinics/${clinicId}/staff`)).length, 3);
});

test('a code finds only its own practitioner, and only for someone with an account', async () => {
    const [found, ...others] = await ok(people.parentB, 'post', '/find-practitioner', { code: people.clinician.code!.toLowerCase() });
    assert.equal(others.length, 0);
    assert.deepEqual([found.name, found.clinicName, found.accountId], ['clinician', 'Test clinic', people.clinician.id]);
    for (const code of [people.parentA.code, 'WRONGCODE1']) assert.deepEqual(await ok(people.parentB, 'post', '/find-practitioner', { code }), []);
    assert.deepEqual(await ok(people.noAccount, 'post', '/find-practitioner', { code: people.clinician.code }), []);
});

test('a guardian can add another guardian, and a linked clinician cannot', async () => {
    const child = (await ok(people.parentA, 'post', '/children', bodies['post /children']())).id;
    const body = { code: people.parentB.code, relationship: 'father' };
    assert.equal((await call(people.clinician, 'post', `/children/${childA}/guardians`, body)).status, 403);
    assert.equal((await call(people.parentB, 'get', `/children/${child}`)).status, 404);
    await ok(people.parentA, 'post', `/children/${child}/guardians`, body);
    assert.equal((await ok(people.parentB, 'get', `/children/${child}`)).guardians.length, 2);
});

test('staff who leave lose access to every child at the clinic', async () => {
    const child = (await ok(people.parentB, 'post', '/children', bodies['post /children']())).id;
    await ok(people.parentB, 'post', `/children/${child}/consents`, { purpose: 'care', documentId: docs.care, granted: true });
    await ok(people.parentB, 'post', `/children/${child}/care-links`, { clinicId, accountId: people.unlinked.id });
    await ok(people.unlinked, 'get', `/children/${child}`);
    await ok(people.admin, 'post', `/clinics/${clinicId}/staff/end`, { accountId: people.unlinked.id, role: 'clinician' });
    assert.equal((await call(people.unlinked, 'get', `/children/${child}`)).status, 404);
});

test('10 concerning answers always advise seeing a clinician, and nothing is scored without consent', async () => {
    const result = await ok(people.parentA, 'post', `/children/${childA}/assessments`, visit(10));
    assert.equal(result.advice, 'urgent');
    assert.equal(result.detail.triage.label, 'See a clinician');
    assert.equal((await call(people.parentB, 'post', `/children/${childB}/assessments`, visit(10))).status, 403);
});

test('unanswered questions give no reassurance', async () => {
    const result = await ok(people.parentA, 'post', `/children/${childA}/assessments`, visit(0, { answers: { q1: 'yes' } }));
    assert.equal(result.advice, 'incomplete');
    assert.equal(result.concernShare, null);
});

test('sending the same visit twice returns the first result', async () => {
    const v = visit(4);
    const first = await ok(people.parentA, 'post', `/children/${childA}/assessments`, v);
    const again = await ok(people.parentA, 'post', `/children/${childA}/assessments`, { ...v, answers: answers(0) });
    assert.deepEqual(again, first);
    assert.equal((await ok(people.parentA, 'get', `/children/${childA}/assessments`)).filter((a: { id: string }) => a.id === v.id).length, 1);
});

test('camera measurements need consent', async () => {
    const camera = { attention_series: [90, 91], session_duration: 15, total_frames: 2, face_detected_frames: 2, multi_face_frames: 0, face_presence: 1, fixation_avg: null };
    assert.equal((await call(people.parentA, 'post', `/children/${childA}/assessments`, visit(0, { camera }))).status, 403);
    await ok(people.parentA, 'post', `/children/${childA}/consents`, { purpose: 'camera', documentId: docs.camera, granted: true });
    assert.equal((await ok(people.parentA, 'post', `/children/${childA}/assessments`, visit(0, { camera }))).advice, 'routine');
});

test('unknown fields and wrong values are refused with the field names', async () => {
    const res = await call(people.parentA, 'post', '/children', { name: '', birthDate: '2999-01-01', homeLanguages: ['x"}'], relationship: 'p' });
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.data.fields).sort(), ['birthDate', 'homeLanguages', 'name']);
    assert.equal((await call(people.parentA, 'post', `/children/${childA}/assessments`, { ...visit(), recordedBy: people.parentB.id })).status, 400);
});

test('clinic staff are told to finish the second sign-in step', async () => {
    assert.equal((await ok(people.clinicianNoMfa, 'get', '/me')).needsSecondStep, true);
    assert.equal((await ok(people.clinician, 'get', '/me')).needsSecondStep, false);
    assert.equal((await ok(people.parentA, 'get', '/me')).needsSecondStep, false);
});

test('the family sees who opened the record', async () => {
    await ok(people.clinician, 'get', `/children/${childA}/assessments`);
    const log = await ok(people.parentA, 'get', `/children/${childA}/access-log`);
    assert.ok(log.some((l: { by: string; action: string; entity: string }) => l.by === 'clinician' && l.action === 'read' && l.entity === 'assessments'));
});

test('ending a link closes the record at once', async () => {
    await ok(people.parentA, 'delete', `/children/${childA}/care-links/${linkId}`);
    assert.equal((await call(people.clinician, 'get', `/children/${childA}`)).status, 404);
});

test('a game round is saved once with every event, in order, and only with consent', async () => {
    const r = round();
    assert.deepEqual(await ok(people.parentA, 'post', `/children/${childA}/games`, r), { saved: true });
    assert.deepEqual(await ok(people.parentA, 'post', `/children/${childA}/games`, { ...r, events: [] }), { saved: false });
    const saved = await ok(people.parentA, 'get', `/children/${childA}/games/${r.id}`);
    assert.deepEqual(saved.events, r.events);
    assert.equal(saved.seed, 7);
    assert.equal((await call(people.parentA, 'post', `/children/${childA}/games`, round({ events: [...r.events].reverse() }))).status, 400);

    const noConsent = (await ok(people.parentB, 'post', '/children', bodies['post /children']())).id;
    assert.equal((await call(people.parentB, 'post', `/children/${noConsent}/games`, round())).status, 403);
    // The other family's round stays hidden even when asked for under one's own child
    assert.equal((await call(people.parentB, 'get', `/children/${noConsent}/games/${r.id}`)).status, 404);
});

test('one full cycle of speech therapy, and consent stops it at once', async () => {
    const { parentA, parentB, clinician } = people;
    const child = (await ok(parentA, 'post', '/children', bodies['post /children']())).id;
    const at = `/children/${child}`;
    const consent = (purpose: string, granted: boolean) => ok(parentA, 'post', `${at}/consents`, { purpose, documentId: docs[purpose], granted });
    await consent('care', true);
    await ok(parentA, 'post', `${at}/care-links`, { clinicId, accountId: clinician.id });
    await ok(parentA, 'post', `${at}/speech/history`, { hearing: 'not_done', concerns: 'Few words' });

    // Only the therapist chooses targets
    assert.equal((await call(parentA, 'post', `${at}/speech/targets`, target())).status, 403);
    const { id: targetId } = await ok(clinician, 'post', `${at}/speech/targets`, target());

    // No sound is stored before the family agrees to recording
    const r = recording(targetId);
    assert.equal((await call(parentA, 'post', `${at}/speech/recordings`, r)).status, 403);
    assert.equal(files.all.size, 0);
    await consent('voice', true);
    assert.equal((await call(parentA, 'post', `${at}/speech/recordings`, recording(targetId, { item: 'not on the list' }))).status, 403);
    assert.deepEqual(await ok(parentA, 'post', `${at}/speech/recordings`, r), { saved: true });
    assert.deepEqual(await ok(parentA, 'post', `${at}/speech/recordings`, r), { saved: false });
    assert.equal(files.all.size, 1);

    // The therapist listens and marks; the parent sees the mark but cannot give one
    const one = `${at}/speech/recordings/${r.id}`;
    assert.deepEqual(await ok(clinician, 'get', one), { mimeType: 'audio/webm', sound: SOUND });
    assert.equal((await call(parentA, 'post', `${one}/marks`, { mark: 'right', note: '' })).status, 403);
    await ok(clinician, 'post', `${one}/marks`, { mark: 'close', note: '' });
    await ok(clinician, 'post', `${one}/marks`, { mark: 'right', note: 'Clear k' });
    assert.equal((await ok(parentA, 'get', `${at}/speech`)).recordings[0].mark.mark, 'right');
    assert.equal((await call(parentB, 'get', one)).status, 404);

    // Withdrawing consent closes the sounds to the therapist, and the parent can still delete them
    await consent('voice', false);
    assert.equal((await call(clinician, 'get', one)).status, 404);
    assert.deepEqual((await ok(clinician, 'get', `${at}/speech`)).recordings, []);
    assert.equal((await call(parentA, 'post', `${at}/speech/recordings`, recording(targetId))).status, 403);
    assert.equal((await call(clinician, 'delete', one)).status, 403);
    await ok(parentA, 'delete', one);
    assert.equal(files.all.size, 0);
    assert.equal((await call(parentA, 'get', one)).status, 404);
});

test('sounds past their date are deleted, and newer ones stay', async () => {
    const child = (await ok(people.parentA, 'post', '/children', bodies['post /children']())).id;
    const [t] = await db.insert(s.speechTargets).values({ childId: child, createdBy: people.clinician.id, title: 't', stage: 'practise', kind: 'word', language: 'en', items: ['cat'] }).returning();
    const add = async (keepUntil: string) => {
        const id = randomUUID();
        await db.insert(s.speechRecordings).values({ id, childId: child, targetId: t.id, item: 'cat', mimeType: 'audio/webm', durationMs: 1, helped: false, recordedBy: people.parentA.id, keepUntil });
        await files.put(`${child}/${id}`, Buffer.from('x'), 'audio/webm');
        return id;
    };
    await add('2020-01-01');
    const newer = await add('2999-01-01');
    assert.equal(await deleteOldRecordings(db, files), 1);
    assert.deepEqual([...files.all.keys()], [`${child}/${newer}`]);
});

test('once a parent turns on the second step, a password alone opens nothing', async () => {
    const strong = { id: people.parentA.id, token: await sign(people.parentA.id, { aal: 'aal2' }) };
    assert.equal((await call(people.parentA, 'patch', '/me', { requiresSecondStep: true })).status, 403);
    await ok(strong, 'patch', '/me', { requiresSecondStep: true });
    assert.equal((await ok(people.parentA, 'get', '/me')).needsSecondStep, true);
    assert.equal((await call(people.parentA, 'get', `/children/${childA}`)).status, 404);
    assert.equal((await ok(strong, 'get', `/children/${childA}`)).name, 'Child A');
});

test('every demo question has a Hindi draft', async () => {
    const { questions } = await ok(people.parentB, 'get', '/instruments/demo-10');
    assert.equal(questions.length, 10);
    for (const q of questions) assert.ok(q.text.en && q.text.hi, q.id);
});
