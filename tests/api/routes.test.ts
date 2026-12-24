/** Starts the real API over HTTP and calls every route as every kind of person. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import * as s from '../../server/database/schema.ts';
import { supabaseTokens } from '../../server/api/auth.ts';
import { createApi } from '../../server/api/index.ts';
import { routes } from '../../server/api/routes.ts';
import { deleteOldRecordings, deleteRequestedRecords } from '../../server/database/cleanup.ts';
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

const menu = (extra = {}) => ({ id: randomUUID(), shown: ['memory', 'day'], moved: ['bubbles'], calm: true, openedAt: new Date().toISOString(), chosen: null, chosenMode: null, ...extra });

const SOUND = Buffer.alloc(200, 7).toString('base64');
const target = () => ({ title: 'K at the start', stage: 'practise', kind: 'word', language: 'en', items: ['cat', 'key'] });
const recording = (targetId: string, extra = {}) => ({ id: randomUUID(), targetId, item: 'cat', mimeType: 'audio/webm', durationMs: 900, helped: false, sound: SOUND, ...extra });

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const soon = () => new Date(Date.now() + 3 * 86_400_000).toISOString();

/** A valid body for every route that takes one, so a refusal can only come from the access rules. */
const bodies: Record<string, () => unknown> = {
    'post /me': () => ({ displayName: 'X' }),
    'post /children': () => ({ name: 'New', birthDate: '2023-01-15', homeLanguages: ['hi', 'en'], relationship: 'parent' }),
    'patch /children/:childId': () => ({ name: 'Renamed' }),
    'post /children/:childId/deletion': () => ({}),
    'post /children/:childId/packs': () => ({ packKey: 'speech' }),
    'post /children/:childId/guardian-checks': () => ({ guardianId: people.parentA.id, document: 'passport' }),
    'post /children/:childId/results/:id/reviews': () => ({ verdict: 'agree', note: '' }),
    'post /children/:childId/appointments/:id/call': () => ({ peer: randomUUID(), received: -1, to: null, signals: [] }),
    'post /children/:childId/diagnoses': () => ({ codeSystem: 't', code: '1', label: 'x', diagnosedOn: null }),
    'post /children/:childId/consents': () => ({ purpose: 'research', documentId: docs.research, granted: true }),
    'post /children/:childId/care-links': () => ({ clinicId, accountId: people.unlinked.id }),
    'post /children/:childId/assessments': () => visit(),
    'post /children/:childId/games': () => round(),
    'post /children/:childId/game-menus': () => menu(),
    'post /children/:childId/speech/history': () => ({ hearing: 'not_done', concerns: '' }),
    'post /children/:childId/speech/targets': target,
    'post /children/:childId/speech/recordings': () => recording(randomUUID()),
    'post /children/:childId/speech/recordings/:id/marks': () => ({ mark: 'right', note: '' }),
    'post /children/:childId/goals': () => ({ title: 'Say two words together', detail: '' }),
    'post /children/:childId/goals/:id/end': () => ({ reason: 'reached' }),
    'post /children/:childId/activities': () => ({ goalId: randomUUID(), title: 'Name things at dinner', timesAWeek: 3 }),
    'post /children/:childId/activity-logs': () => ({ id: randomUUID(), activityId: randomUUID(), doneOn: day(0), feeling: 'right', note: '' }),
    'post /children/:childId/appointments': () => ({ accountId: people.clinician.id, startsAt: soon(), minutes: 30, place: 'clinic' }),
    'post /children/:childId/appointments/:id/notes': () => ({ body: 'x', forFamily: true }),
    'post /community': () => ({ topic: 'speech', title: 'Bilingual homes', body: 'Which language do you use?' }),
    'post /community/:id/replies': () => ({ body: 'Both.' }),
    'post /community/:id/flags': () => ({ reason: 'Names a child' }),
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

test('games shown: kept when the page opens, and the first choice is added once', async () => {
    const at = `/children/${childA}/game-menus`;
    const m = menu();
    const stored = async (id: string) => (await db.select().from(s.gameMenus).where(eq(s.gameMenus.id, id)))[0];
    await ok(people.parentA, 'post', at, m);
    assert.deepEqual([(await stored(m.id)).shown, (await stored(m.id)).moved, (await stored(m.id)).chosen], [m.shown, m.moved, null]);
    await ok(people.parentA, 'post', at, { ...m, chosen: 'day', chosenMode: 'play' });
    await ok(people.parentA, 'post', at, { ...m, chosen: 'memory', chosenMode: 'play' });
    assert.deepEqual([(await stored(m.id)).chosen, (await stored(m.id)).chosenMode], ['day', 'play']);
    // The first note got lost: the choice brings the whole of it
    const late = menu({ chosen: 'bubbles', chosenMode: 'measure' });
    await ok(people.parentA, 'post', at, late);
    assert.equal((await stored(late.id)).chosen, 'bubbles');
    // Nobody finishes someone else's note, and a choice must have been on the page
    const open = menu();
    await ok(people.parentA, 'post', at, open);
    assert.notEqual((await call(people.parentB, 'post', `/children/${childB}/game-menus`, { ...open, chosen: 'day', chosenMode: 'play' })).status, 500);
    assert.equal((await stored(open.id)).chosen, null);
    assert.equal((await call(people.parentA, 'post', at, menu({ chosen: 'trace', chosenMode: 'play' }))).status, 400);
    assert.equal((await call(people.parentA, 'post', at, menu({ chosen: 'day' }))).status, 400);
    const { id: noConsent } = await ok(people.parentB, 'post', '/children', bodies['post /children']());
    assert.equal((await call(people.parentB, 'post', `/children/${noConsent}/game-menus`, menu())).status, 403);
});

test('a round keeps how its level was chosen, and older rounds without it still arrive', async () => {
    const r = round({ level: 2, ruleLevel: 3, levelByChance: true, levelProbability: 0.1 / 3 });
    await ok(people.parentA, 'post', `/children/${childA}/games`, r);
    const saved = await ok(people.parentA, 'get', `/children/${childA}/games/${r.id}`);
    assert.deepEqual([saved.ruleLevel, saved.levelByChance, saved.levelProbability], [3, true, 0.1 / 3]);
    assert.deepEqual(await ok(people.parentA, 'post', `/children/${childA}/games`, round()), { saved: true });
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

/** A fresh child of parent A that the clinician may see, because earlier tests end the access to child A. */
async function sharedChild() {
    const { id } = await ok(people.parentA, 'post', '/children', bodies['post /children']());
    await ok(people.parentA, 'post', `/children/${id}/consents`, { purpose: 'care', documentId: docs.care, granted: true });
    await ok(people.parentA, 'post', `/children/${id}/care-links`, { clinicId, accountId: people.clinician.id });
    return id as string;
}

test('a therapy plan: only a professional sets it, and the family logs practice', async () => {
    const { parentA, clinician } = people;
    const at = `/children/${await sharedChild()}`;
    assert.equal((await call(parentA, 'post', `${at}/goals`, bodies['post /children/:childId/goals']())).status, 403);
    const { id: goalId } = await ok(clinician, 'post', `${at}/goals`, bodies['post /children/:childId/goals']());
    const activity = { goalId, title: 'Name things at dinner', timesAWeek: 3 };
    assert.equal((await call(parentA, 'post', `${at}/activities`, activity)).status, 403);
    const { id: activityId } = await ok(clinician, 'post', `${at}/activities`, activity);

    const log = { id: randomUUID(), activityId, doneOn: day(0), feeling: 'hard', note: 'Tired' };
    assert.deepEqual(await ok(parentA, 'post', `${at}/activity-logs`, log), { saved: true });
    assert.deepEqual(await ok(parentA, 'post', `${at}/activity-logs`, log), { saved: false });
    for (const doneOn of [day(-30), day(5)]) assert.equal((await call(parentA, 'post', `${at}/activity-logs`, { ...log, id: randomUUID(), doneOn })).status, 403);

    assert.equal((await call(parentA, 'post', `${at}/goals/${goalId}/end`, { reason: 'stopped' })).status, 403);
    await ok(clinician, 'post', `${at}/goals/${goalId}/end`, { reason: 'reached' });
    const plan = await ok(parentA, 'get', `${at}/plan`);
    assert.deepEqual([plan.goals[0].endReason, plan.activities[0].endedAt !== null, plan.logs.length], ['reached', true, 1]);
    assert.equal((await call(parentA, 'post', `${at}/activity-logs`, { ...log, id: randomUUID() })).status, 403, 'an ended activity takes no more practice');
});

test('appointments: only with someone the family linked, and private notes stay private', async () => {
    const { parentA, parentB, clinician, unlinked } = people;
    const at = `/children/${await sharedChild()}/appointments`;
    const body = bodies['post /children/:childId/appointments']() as object;
    assert.equal((await call(parentA, 'post', at, { ...body, accountId: unlinked.id })).status, 403);
    assert.equal((await call(parentA, 'post', at, { ...body, startsAt: '2020-01-01T00:00:00Z' })).status, 400);
    const { id } = await ok(parentA, 'post', at, body);
    for (const who of [parentA, clinician]) assert.equal((await ok(who, 'get', '/appointments')).find((a: { id: string }) => a.id === id)?.childName !== undefined, true);
    assert.deepEqual(await ok(parentB, 'get', '/appointments'), []);

    await ok(clinician, 'post', `${at}/${id}/notes`, { body: 'Think about a hearing test', forFamily: false });
    await ok(clinician, 'post', `${at}/${id}/notes`, { body: 'Read together daily', forFamily: true });
    assert.equal((await call(parentA, 'post', `${at}/${id}/notes`, { body: 'x', forFamily: true })).status, 403);
    const notes = async (who: Person) => (await ok(who, 'get', at)).find((a: { id: string }) => a.id === id).notes.map((n: { body: string }) => n.body);
    assert.deepEqual(await notes(parentA), ['Read together daily']);
    assert.deepEqual(await notes(clinician), ['Think about a hearing test', 'Read together daily']);
    await ok(parentA, 'delete', `${at}/${id}`);
    assert.equal((await ok(clinician, 'get', '/appointments')).length, 0);
});

test('the worklist lists only linked children', async () => {
    const child = await sharedChild();
    const listed = (await ok(people.clinician, 'get', '/worklist')).map((r: { childId: string }) => r.childId);
    assert.deepEqual([listed.includes(child), listed.includes(childB)], [true, false]);
    for (const who of [people.parentA, people.parentB, people.clinicianNoMfa]) assert.deepEqual(await ok(who, 'get', '/worklist'), []);
});

test('community: nothing shows before a moderator approves it, and nobody learns who wrote it', async () => {
    const { parentA, parentB, clinician, admin } = people;
    const { id } = await ok(parentA, 'post', '/community', bodies['post /community']());
    assert.equal((await call(parentB, 'get', `/community/${id}`)).status, 404);
    assert.equal((await call(parentB, 'post', `/community/${id}/replies`, { body: 'x' })).status, 404);
    for (const who of [parentA, parentB, admin]) {
        assert.equal((await call(who, 'get', '/moderation')).status, 403);
        assert.equal((await call(who, 'post', `/moderation/${id}/approve`)).status, 403);
    }
    await db.insert(s.moderators).values({ accountId: admin.id });
    assert.equal((await ok(admin, 'get', '/moderation'))[0].id, id);
    assert.equal((await call({ ...admin, token: await sign(admin.id) }, 'get', '/moderation')).status, 403, 'needs the second step');
    await ok(admin, 'post', `/moderation/${id}/approve`);

    const seen = await ok(parentB, 'get', `/community/${id}`);
    assert.equal(seen.mine, false);
    assert.ok(!JSON.stringify([seen, await ok(admin, 'get', '/moderation')]).includes(parentA.id));
    await ok(clinician, 'post', `/community/${id}/replies`, { body: 'Use the one you speak best.' });
    assert.equal((await ok(parentB, 'get', `/community/${id}`)).replies.length, 0);
    const [reply] = await ok(admin, 'get', '/moderation');
    assert.equal(reply.byProfessional, true);
    await ok(admin, 'post', `/moderation/${reply.id}/approve`);
    assert.equal((await ok(parentB, 'get', '/community'))[0].replies, 1);

    // A report brings it back to the moderator, and approving again settles it
    await ok(parentB, 'post', `/community/${id}/flags`, { reason: 'Names a child' });
    assert.deepEqual((await ok(admin, 'get', '/moderation')).map((p: { reports: string[] }) => p.reports), [['Names a child']]);
    await ok(admin, 'post', `/moderation/${id}/approve`);
    assert.deepEqual(await ok(admin, 'get', '/moderation'), []);

    assert.equal((await call(parentB, 'delete', `/community/${id}`)).status, 403);
    await ok(parentA, 'delete', `/community/${id}`);
    assert.equal((await call(parentB, 'get', `/community/${id}`)).status, 404);
    await db.delete(s.moderators);
});

test('a parent deletes a record: closed at once, gone after 14 days, and any guardian can stop it', async () => {
    const { parentA, parentB, clinician } = people;
    const child = await sharedChild();
    const other = await sharedChild();
    const at = `/children/${child}`;
    await ok(parentA, 'post', `${at}/guardians`, { code: parentB.code, relationship: 'father' });
    await ok(parentA, 'post', `${at}/consents`, { purpose: 'voice', documentId: docs.voice, granted: true });
    // Something in every table that holds a child's data
    for (const id of [child, other]) {
        const to = `/children/${id}`;
        if (id === other) await ok(parentA, 'post', `${to}/consents`, { purpose: 'voice', documentId: docs.voice, granted: true });
        await ok(parentA, 'post', `${to}/packs`, { packKey: 'speech' });
        await ok(clinician, 'post', `${to}/results/${(await ok(parentA, 'post', `${to}/assessments`, visit())).id}/reviews`, { verdict: 'agree', note: 'x' });
        await ok(clinician, 'post', `${to}/guardian-checks`, { guardianId: parentA.id, document: 'aadhaar' });
        await ok(parentA, 'post', `${to}/games`, round());
        await ok(parentA, 'post', `${to}/game-menus`, menu());
        await ok(parentA, 'post', `${to}/speech/history`, { hearing: 'normal', concerns: '' });
        await ok(clinician, 'post', `${to}/diagnoses`, bodies['post /children/:childId/diagnoses']());
        const r = recording((await ok(clinician, 'post', `${to}/speech/targets`, target())).id);
        await ok(parentA, 'post', `${to}/speech/recordings`, r);
        await ok(clinician, 'post', `${to}/speech/recordings/${r.id}/marks`, { mark: 'right', note: '' });
        const { id: goalId } = await ok(clinician, 'post', `${to}/goals`, bodies['post /children/:childId/goals']());
        const { id: activityId } = await ok(clinician, 'post', `${to}/activities`, { goalId, title: 'x', timesAWeek: 1 });
        await ok(parentA, 'post', `${to}/activity-logs`, { id: randomUUID(), activityId, doneOn: day(0), feeling: 'right', note: '' });
        const { id: visitId } = await ok(clinician, 'post', `${to}/appointments`, bodies['post /children/:childId/appointments']());
        await ok(clinician, 'post', `${to}/appointments/${visitId}/notes`, { body: 'x', forFamily: true });
    }
    const tables = (await db.execute(sql`select table_name from information_schema.columns where table_schema = 'app' and column_name = 'child_id' and table_name <> 'audit_log'`) as unknown as { rows: { table_name: string }[] }).rows.map(r => r.table_name);
    const rowsAbout = async (id: string) => Object.fromEntries(await Promise.all(tables.map(async name =>
        [name, (await db.execute(sql`select count(*)::int as n from app.${sql.identifier(name)} where child_id = ${id}`) as unknown as { rows: { n: number }[] }).rows[0].n])));
    const full = await rowsAbout(child);
    assert.deepEqual(Object.entries(full).filter(([, n]) => n === 0), [], 'this test fills every table');
    const untouched = await rowsAbout(other);

    assert.equal((await call(clinician, 'post', `${at}/deletion`, {})).status, 403);
    await ok(parentA, 'post', `${at}/deletion`, {});
    assert.equal((await call(clinician, 'get', at)).status, 404);
    assert.equal((await call(parentA, 'post', `${at}/games`, round())).status, 403);
    assert.ok(Math.abs(Date.parse((await ok(parentB, 'get', at)).deleteOn) - Date.now() - 14 * 86_400_000) < 60_000);
    assert.equal(await deleteRequestedRecords(db, files), 0, 'the wait is not over');

    // The other parent stops it, and everything works as before
    await ok(parentB, 'delete', `${at}/deletion`);
    assert.equal((await ok(clinician, 'get', at)).deleteOn, null);
    assert.deepEqual(await rowsAbout(child), full);

    await ok(parentA, 'post', `${at}/deletion`, {});
    await db.update(s.children).set({ deleteRequestedAt: new Date(Date.now() - 15 * 86_400_000) }).where(eq(s.children.id, child));
    assert.equal(await deleteRequestedRecords(db, files), 1);
    assert.equal((await call(parentA, 'get', at)).status, 404);
    assert.deepEqual(Object.values(await rowsAbout(child)).filter(n => n !== 0), []);
    assert.ok([...files.all.keys()].every(path => !path.startsWith(child)));
    assert.deepEqual(await rowsAbout(other), untouched);
    assert.ok([...files.all.keys()].some(path => path.startsWith(other)));
    files.all.clear();
});

test('a professional signs off a result, and the family sees it and the timeline', async () => {
    const { parentA, clinician } = people;
    const at = `/children/${await sharedChild()}`;
    const { id: resultId } = await ok(parentA, 'post', `${at}/assessments`, visit(3));
    assert.equal((await call(parentA, 'post', `${at}/results/${resultId}/reviews`, { verdict: 'agree', note: '' })).status, 403);
    await ok(clinician, 'post', `${at}/results/${resultId}/reviews`, { verdict: 'cannot_tell', note: 'Too few answers' });
    await ok(clinician, 'post', `${at}/results/${resultId}/reviews`, { verdict: 'disagree', note: '' });
    const [saved] = await ok(parentA, 'get', `${at}/assessments`);
    assert.deepEqual(saved.reviews.map((r: any) => [r.verdict, r.by]), [['disagree', 'clinician'], ['cannot_tell', 'clinician']]);
    assert.equal(saved.answers.q1, 'no');
    await ok(clinician, 'post', `${at}/diagnoses`, { codeSystem: 'icd-11', code: '6A02', label: 'Autism spectrum disorder', diagnosedOn: null });
    await ok(parentA, 'post', `${at}/games`, round({ mode: 'measure' }));
    const { id: goal } = await ok(clinician, 'post', `${at}/goals`, { title: 'Waves', detail: '' });
    await ok(clinician, 'post', `${at}/goals/${goal}/end`, { reason: 'reached' });
    const line = await ok(parentA, 'get', `${at}/timeline`);
    assert.deepEqual(line.map((x: any) => x.kind).sort(), ['answers', 'diagnosis', 'goal', 'goal_reached', 'measure', 'review', 'review']);
    assert.ok(line.every((x: any, i: number) => i === 0 || x.at <= line[i - 1].at));
});

test('an ID check needs another person who is linked, and shows on the profile', async () => {
    const { parentA, clinician, unlinked } = people;
    const at = `/children/${await sharedChild()}`;
    const body = { guardianId: parentA.id, document: 'passport' };
    assert.equal((await call(parentA, 'post', `${at}/guardian-checks`, body)).status, 403);
    assert.equal((await call(clinician, 'post', `${at}/guardian-checks`, { ...body, guardianId: unlinked.id })).status, 403);
    assert.equal((await ok(parentA, 'get', at)).guardians[0].checked, null);
    await ok(clinician, 'post', `${at}/guardian-checks`, body);
    assert.equal((await ok(parentA, 'get', at)).guardians[0].checked.clinicName, 'Test clinic');
});

test('a video call opens only for the two sides of that visit, around its time', async () => {
    const { parentA, clinician, unlinked, admin } = people;
    const at = `/children/${await sharedChild()}`;
    const plan = async (startsAt: Date, place = 'video') => (await ok(parentA, 'post', `${at}/appointments`, { accountId: clinician.id, startsAt: startsAt.toISOString(), minutes: 30, place })).id;
    const soonVisit = `${at}/appointments/${await plan(new Date(Date.now() + 5 * 60_000))}/call`;
    const [p, c] = [randomUUID(), randomUUID()];
    const say = (peer: string, extra = {}) => ({ peer, received: -1, to: null, signals: [], ...extra });
    const first = await ok(parentA, 'post', soonVisit, say(p));
    assert.deepEqual([first.side, first.other, first.inbox], ['family', null, []]);
    assert.ok(first.relays.length);
    const second = await ok(clinician, 'post', soonVisit, say(c));
    assert.deepEqual([second.side, second.other], ['professional', p]);
    await ok(clinician, 'post', soonVisit, say(c, { received: 0, to: p, signals: [{ type: 'offer', sdp: 'x' }] }));
    const got = await ok(parentA, 'post', soonVisit, say(p, { received: 0 }));
    assert.deepEqual([got.other, got.inbox[0].signal], [c, { type: 'offer', sdp: 'x' }]);
    assert.equal((await ok(parentA, 'post', soonVisit, say(p, { received: got.inbox[0].n }))).inbox.length, 0);

    // Another professional who may read the record still cannot walk in
    await ok(admin, 'post', `/clinics/${clinicId}/staff`, { code: unlinked.code, role: 'therapist', registrationNumber: null });
    const link = await ok(parentA, 'post', `${at}/care-links`, { clinicId, accountId: unlinked.id });
    assert.equal((await call(unlinked, 'post', soonVisit, say(randomUUID()))).status, 403);
    await ok(parentA, 'delete', `${at}/care-links/${link.id}`);
    assert.equal((await call(admin, 'post', soonVisit, say(randomUUID()))).status, 404);
    assert.equal((await call(parentA, 'post', `${at}/appointments/${await plan(new Date(Date.now() + 3 * 3_600_000))}/call`, say(p))).status, 409);
    assert.equal((await call(parentA, 'post', `${at}/appointments/${await plan(new Date(Date.now() + 5 * 60_000), 'phone')}/call`, say(p))).status, 404);
    await ok(parentA, 'delete', soonVisit.replace('/call', ''));
    assert.equal((await call(clinician, 'post', soonVisit, say(c, { received: 0 }))).status, 404, 'a cancelled visit ends the call');
});

test('the health check needs no sign-in and says nothing else', async () => {
    assert.deepEqual(await ok(null, 'get', '/health'), { ok: true });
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
