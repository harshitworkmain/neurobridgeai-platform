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
import { ADVISORY } from '../../server/models/accuracy.ts';
import { scoreNew, scoreSoon, type Scorer } from '../../server/models/score.ts';
import { said } from '../support/answers.ts';
import { fixtures, LONG_STORY, shelfOf, yesNo } from '../support/models.ts';
import { bubbleRound, lettersRound, movesRound, steadyStars, traceRound } from '../support/rounds.ts';

const SUPABASE = 'https://test.supabase.co';
const db = drizzle(new PGlite(), { schema: s, casing: 'snake_case' }) as unknown as Database;
const files = memoryFiles();
/** Made-up models, and a stand-in for the speech service that cannot score the word "key" */
const heard: string[] = [];
const scorer: Scorer = {
    shelf: shelfOf(fixtures()),
    speech: async (_sound, _mimeType, text) => {
        heard.push(text);
        return text === 'key' ? null : { model: 'made up', modelId: 'speech-1', cut: 0.5, words: [{ word: text, sounds: [{ sound: 'k', start: 0, end: 0.1, chance: 0.9 }, { sound: 't', start: 0.2, end: 0.3, chance: 0.1 }] }] };
    }
};
const savedFor: string[] = [];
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

const visit = (concerns = 10, extra = {}) => ({ id: randomUUID(), packKey: 'autism', instrument: 'screen-4', answers: said(concerns), parts: { rounds: [], recordings: [] }, appVersion: 'test', ...extra });

const round = (extra = {}) => ({
    id: randomUUID(), gameKey: 'memory', gameVersion: 1, mode: 'play', level: 1, levelReason: 'first', seed: 7, startedAt: new Date().toISOString(),
    endReason: 'finished', helped: null, device: { width: 1, height: 1, pixelRatio: 1, touch: true, language: 'en', frameMs: 16.7 },
    events: [{ t: 0, type: 'start', data: {} }, { t: 3000, type: 'hide', data: {} }, { t: 3500, type: 'tap', data: { card: 2, x: 0.5, y: 0.4 } }], ...extra
});

const story = (extra = {}) => ({ id: randomUUID(), sessionId: null, recordingId: null, language: 'en', body: LONG_STORY, ...extra });
const phone = { width: 380, height: 800, pixelRatio: 2, touch: true, language: 'en', frameMs: 16.7 }, tablet = { ...phone, width: 820, height: 1100 };
const menu = (extra = {}) => ({ id: randomUUID(), shown: ['memory', 'day'], moved: ['bubbles'], calm: true, openedAt: new Date().toISOString(), chosen: null, chosenMode: null, ...extra });

const SOUND = Buffer.alloc(200, 7).toString('base64');
const target = () => ({ title: 'K at the start', stage: 'practise', kind: 'word', language: 'en', items: ['cat', 'key'] });
const recording = (targetId: string, extra = {}) => ({ id: randomUUID(), targetId, item: 'cat', mimeType: 'audio/webm', durationMs: 900, helped: false, sound: SOUND, ...extra });

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
/** In a few days, at an hour of its own, as a professional can be booked for one visit at a time */
let hour = 72;
const soon = () => new Date(Date.now() + hour++ * 3_600_000).toISOString();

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
    'post /children/:childId/speech/screening': () => ({ language: 'en' }),
    'post /children/:childId/games': () => round(),
    'post /children/:childId/game-menus': () => menu(),
    'post /children/:childId/stories': () => story(),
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
    app.use('/api/v2', createApi(db, supabaseTokens(SUPABASE, keys), files, { shelf: scorer.shelf, speech: true }, id => savedFor.push(id)));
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

test('many concerning answers always advise seeing a clinician, and nothing is scored without consent', async () => {
    const result = await ok(people.parentA, 'post', `/children/${childA}/assessments`, visit(10));
    assert.deepEqual([result.advice, result.detail.areas.social.concern, result.concernShare], ['urgent', 'much', 40]);
    assert.equal((await call(people.parentB, 'post', `/children/${childB}/assessments`, visit(10))).status, 403);
});

test('unanswered statements give no reassurance', async () => {
    const result = await ok(people.parentA, 'post', `/children/${childA}/assessments`, visit(0, { answers: { social1: 'agree' } }));
    assert.equal(result.advice, 'incomplete');
    assert.equal(result.concernShare, null);
});

test('sending the same visit twice returns the first result', async () => {
    const v = visit(4);
    const first = await ok(people.parentA, 'post', `/children/${childA}/assessments`, v);
    const again = await ok(people.parentA, 'post', `/children/${childA}/assessments`, { ...v, answers: said(0) });
    assert.deepEqual(again, first);
    assert.equal((await ok(people.parentA, 'get', `/children/${childA}/assessments`)).filter((a: { id: string }) => a.id === v.id).length, 1);
});

test('answers to statements of another set, and old yes or no answers, are refused', async () => {
    for (const extra of [{ answers: { social9: 'agree' } }, { answers: { q1: 'no' } }, { answers: { social1: 'no' } }, { instrument: 'demo-10' }]) {
        assert.equal((await call(people.parentA, 'post', `/children/${childA}/assessments`, visit(0, extra))).status, 400, JSON.stringify(extra));
    }
});

test('a screening keeps the rounds and recordings that belong to it, and they never change the advice', async () => {
    const { parentA, clinician } = people, child = await sharedChild(), other = await sharedChild(), at = `/children/${child}`;
    // The family opens the list of pictures itself, once for each language, and only after it agreed to recordings
    const open = (who = parentA, language = 'en') => call(who, 'post', `${at}/speech/screening`, { language });
    assert.equal((await open()).status, 403);
    await ok(parentA, 'post', `${at}/consents`, { purpose: 'voice', documentId: docs.voice, granted: true });
    const { data: list } = await open(), again = (await open()).data, byClinician = (await open(clinician)).data;
    assert.deepEqual([again.id, byClinician.id], [list.id, list.id]);
    assert.notEqual((await open(parentA, 'hi')).data.id, list.id);
    assert.equal((await open(parentA, 'fr')).status, 400);
    assert.equal((await call(parentA, 'post', `${at}/speech/targets`, target())).status, 403);

    const said1 = recording(list.id, { item: 'sun' }), moves = round({ gameKey: 'moves', mode: 'measure' }), played = round({ gameKey: 'moves' }), elsewhere = round({ gameKey: 'moves', mode: 'measure' });
    await ok(parentA, 'post', `${at}/speech/recordings`, said1);
    for (const r of [moves, played]) await ok(parentA, 'post', `${at}/games`, r);
    await ok(parentA, 'post', `/children/${other}/games`, elsewhere);
    const [saved] = (await ok(parentA, 'get', `${at}/speech`)).recordings;
    assert.ok(Date.parse(saved.createdAt) >= Date.parse(list.at));
    const parts = { rounds: [moves.id, played.id, elsewhere.id], recordings: [said1.id, randomUUID()] };
    assert.equal((await ok(parentA, 'post', `${at}/assessments`, visit(0, { parts }))).advice, 'routine');
    // A round of another child or in Play, and a recording that does not exist, are left out
    for (const who of [parentA, clinician]) assert.deepEqual((await ok(who, 'get', `${at}/assessments`))[0].parts, { rounds: [moves.id], recordings: [said1.id] });
    files.all.clear();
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

test('a family may plan for itself, but not change what a professional planned', async () => {
    const { parentA, parentB, clinician } = people, at = `/children/${await sharedChild()}`, activity = { title: 'Play face to face', timesAWeek: 3 };
    const { id: theirs } = await ok(clinician, 'post', `${at}/goals`, { title: 'Two words', detail: '' }), { id: own } = await ok(parentA, 'post', `${at}/goals`, { title: 'Play more', detail: '' });
    const { id: given } = await ok(clinician, 'post', `${at}/activities`, { ...activity, goalId: theirs }), { id: mine } = await ok(parentA, 'post', `${at}/activities`, { ...activity, goalId: own });
    const { goals } = await ok(clinician, 'get', `${at}/plan`);
    assert.deepEqual(Object.fromEntries(goals.map((g: { title: string; byFamily: boolean }) => [g.title, g.byFamily])), { 'Two words': false, 'Play more': true });
    assert.equal((await call(parentA, 'post', `${at}/activities`, { ...activity, goalId: theirs })).status, 403);
    assert.equal((await call(parentA, 'delete', `${at}/activities/${given}`)).status, 403);
    assert.equal((await call(parentA, 'post', `${at}/goals/${theirs}/end`, { reason: 'stopped' })).status, 403);
    assert.equal((await call(parentB, 'post', `${at}/goals`, { title: 'x', detail: '' })).status, 404);
    await ok(parentA, 'delete', `${at}/activities/${mine}`);
    await ok(parentA, 'post', `${at}/activities`, { ...activity, goalId: own });
    await ok(parentA, 'post', `${at}/goals/${own}/end`, { reason: 'reached' });
    // A professional looks after the whole plan
    const { id: another } = await ok(parentA, 'post', `${at}/goals`, { title: 'Read together', detail: '' });
    await ok(clinician, 'post', `${at}/goals/${another}/end`, { reason: 'changed' });
    await ok(parentA, 'post', `${at}/consents`, { purpose: 'care', documentId: docs.care, granted: false });
    assert.equal((await call(parentA, 'post', `${at}/goals`, { title: 'x', detail: '' })).status, 403, 'nothing is stored without consent');
});

test('the week counts what was done, and only for the people of the child', async () => {
    const { parentA, parentB, clinician } = people, at = `/children/${await sharedChild()}`;
    const none = { days: 0, practice: 0, rounds: 0, recordings: 0, answers: 0, visits: 0 };
    assert.deepEqual(await ok(parentA, 'get', `${at}/week`), { now: none, before: none });
    const { id: goalId } = await ok(parentA, 'post', `${at}/goals`, { title: 'Play more', detail: '' }), { id: activityId } = await ok(parentA, 'post', `${at}/activities`, { goalId, title: 'x', timesAWeek: 3 });
    await ok(parentA, 'post', `${at}/activity-logs`, { id: randomUUID(), activityId, doneOn: day(-2), feeling: 'right', note: '' });
    await ok(parentA, 'post', `${at}/games`, round());
    await ok(parentA, 'post', `${at}/assessments`, visit(1));
    assert.deepEqual(await ok(clinician, 'get', `${at}/week`), { now: { ...none, days: 2, practice: 1, rounds: 1, answers: 1 }, before: none });
    assert.equal((await call(parentB, 'get', `${at}/week`)).status, 404);
});

test('a therapy plan: a professional sets it, and the family logs practice', async () => {
    const { parentA, clinician } = people;
    const at = `/children/${await sharedChild()}`;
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

test('a professional cannot be booked twice for the same time, also by another family', async () => {
    const { parentA, clinician, unlinked } = people;
    const [one, two] = [await sharedChild(), await sharedChild()].map(id => `/children/${id}/appointments`);
    const start = Date.now() + 900 * 3_600_000;
    const book = (at: string, minutes: number) => call(parentA, 'post', at, { accountId: clinician.id, startsAt: new Date(start + minutes * 60_000).toISOString(), minutes: 30, place: 'clinic' });
    const first = await book(one, 0);
    assert.equal(first.status, 200);
    for (const minutes of [0, 15, -15]) assert.equal((await book(two, minutes)).status, 409, `${minutes} minutes`);
    for (const minutes of [30, -30]) assert.equal((await book(two, minutes)).status, 200, `${minutes} minutes`);
    await ok(parentA, 'delete', `${one}/${first.data.id}`);
    // Two families at the same moment: one of them gets it
    assert.deepEqual((await Promise.all([book(one, 0), book(two, 0)])).map(r => r.status).sort(), [200, 409]);
    assert.equal((await call(unlinked, 'get', one)).status, 404);
    // A family the professional does not work with learns nothing about their calendar: a taken time and a free one get the same answer
    const stranger = (await ok(people.parentB, 'post', '/children', bodies['post /children']())).id;
    const probe = (minutes: number) => call(people.parentB, 'post', `/children/${stranger}/appointments`, { accountId: clinician.id, startsAt: new Date(start + minutes * 60_000).toISOString(), minutes: 30, place: 'clinic' });
    assert.deepEqual([(await probe(0)).status, (await probe(6000)).status], [403, 403]);
});

test('what cannot be read or kept gets a plain answer, never a page or error 500', async () => {
    const send = async (body: string) => {
        const res = await fetch(`${base}/children`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${people.parentA.token}` }, body });
        return [res.status, await res.json()];
    };
    assert.deepEqual(await send('{"name": "An'), [400, { error: 'This request could not be read' }]);
    assert.deepEqual(await send(`"${'x'.repeat(5_000_000)}"`), [413, { error: 'This is too large' }]);
    const child = bodies['post /children']() as object;
    assert.equal((await call(people.parentA, 'post', '/children', { ...child, name: 'An\u0000u' })).status, 400);
    for (const birthDate of ['1890-01-01', '1999-12-31', day(3)]) assert.equal((await call(people.parentA, 'post', '/children', { ...child, birthDate })).status, 400, birthDate);
});

test('the worklist lists only linked children', async () => {
    const child = await sharedChild();
    const listed = (await ok(people.clinician, 'get', '/worklist')).map((r: { childId: string }) => r.childId);
    assert.deepEqual([listed.includes(child), listed.includes(childB)], [true, false]);
    for (const who of [people.parentA, people.parentB, people.clinicianNoMfa]) assert.deepEqual(await ok(who, 'get', '/worklist'), []);
});

test('the worklist puts whoever needs something first, and says so in the log of the family', async () => {
    const { parentA, clinician } = people, calm = await sharedChild(), worse = await sharedChild(), pressing = await sharedChild();
    await ok(parentA, 'post', `/children/${calm}/assessments`, visit(0));
    for (const n of [0, 1]) await ok(parentA, 'post', `/children/${worse}/assessments`, visit(n));
    const { id } = await ok(parentA, 'post', `/children/${pressing}/assessments`, visit(4));
    const listed = async () => (await ok(clinician, 'get', '/worklist') as { childId: string; attention: string | null; toSign: boolean; quiet: boolean }[]).filter(r => [calm, worse, pressing].includes(r.childId));
    const rows = await listed();
    assert.deepEqual(rows.slice(0, 2).map(r => [r.childId, r.attention]), [[pressing, 'urgent'], [worse, 'more']]);
    const last = rows.find(r => r.childId === calm)!;
    assert.deepEqual([last.attention, last.toSign, last.quiet], [null, true, false]);
    const log = async (child: string) => (await ok(parentA, 'get', `/children/${child}/access-log`)).some((l: { entity: string }) => l.entity === 'worklist');
    assert.deepEqual([await log(pressing), await log(calm)], [true, false]);
    const [checkIn] = await ok(clinician, 'get', `/children/${pressing}/assessments`);
    await ok(clinician, 'post', `/children/${pressing}/results/${checkIn.resultId ?? id}/reviews`, { verdict: 'agree', note: '' });
    const signed = (await listed()).find(r => r.childId === pressing)!;
    assert.deepEqual([signed.attention, signed.toSign], [null, false]);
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

/** Lets the models read what is new, as the background job does. */
const notesOf = async (who: Person, child: string) => {
    const { heads, overall } = await ok(who, 'get', `/children/${child}/model-notes`);
    return { overall, ...Object.fromEntries(heads.map((h: any) => [h.head, h])) } as Record<string, any>;
};

test('each model reads its own source and writes a note, which only a linked professional can read', async () => {
    const { parentA, parentB, clinician } = people;
    const child = await sharedChild(), at = `/children/${child}`;
    const play = (gameKey: string, level: number, events: unknown[], extra = {}) =>
        ok(parentA, 'post', `${at}/games`, round({ gameKey, level, seed: 5, mode: 'measure', levelReason: 'measure', device: phone, events, ...extra }));
    savedFor.length = 0;
    // The reading model learned from children of 7 to 17, so this child is nine for as long as this test runs
    const nine = new Date(Date.now() - 9.5 * 365.25 * 86_400_000).toISOString().slice(0, 8) + '01';
    await db.update(s.children).set({ birthMonth: nine }).where(eq(s.children.id, child));
    await play('bubbles', 2, bubbleRound(5, 2, 0.05));
    await play('trace', 3, traceRound(5, 0, 3), { gameVersion: 2 });
    await play('stars', 2, steadyStars(5, 2));
    await play('letters', 3, lettersRound(5, 3, 2), { device: tablet });
    await play('memory', 1, round().events);
    await ok(parentA, 'post', `${at}/stories`, story());
    await ok(parentA, 'post', `${at}/stories`, story({ language: 'hi', body: 'एक था राजा' }));
    assert.deepEqual(savedFor, Array(7).fill(child), 'the job is told at once which child has something new');

    // Two touch rounds, one attention round that waits, one reading round and two stories. Memory Match feeds no model.
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 6);
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 0, 'nothing is read twice');
    assert.equal((await call(parentA, 'get', `${at}/model-notes`)).status, 403);
    assert.equal((await call(parentB, 'get', `${at}/model-notes`)).status, 404);

    const n = await notesOf(clinician, child);
    assert.deepEqual(n.touch.notes.map((x: any) => [x.state, x.model, x.output.flagged]).sort(), [['done', 'phone drags', true], ['done', 'phone taps', true]]);
    assert.deepEqual([n.touch.signal, n.touch.advisory, n.touch.ready], ['some', false, true]);
    assert.deepEqual(n.attention.notes.map((x: any) => x.state), ['waiting'], 'too few children have played this level');
    assert.deepEqual([n.attention.signal, n.attention.advisory], ['unknown', true]);
    assert.deepEqual([n.dyslexia.notes[0].output.flagged, n.dyslexia.notes[0].model, n.dyslexia.signal, n.dyslexia.advisory], [true, 'tablet games and age', 'some', true]);
    assert.deepEqual(n.story.notes.map((x: any) => [x.state, x.output.reason ?? x.output.words]).sort(), [['done', LONG_STORY.match(/[A-Za-z']+/g)!.length], ['no_answer', 'language']]);
    assert.deepEqual(n.story.models.length, 7);
    assert.deepEqual([n.movement.notes, n.speech.notes, n.speech.ready], [[], [], true]);
    // Touch alone sets the level. Reading only adds its remark, to the heads it speaks to and to the overall line.
    assert.deepEqual(n.overall, { level: 'watch', first: ['touch'], advisory: ['dyslexia'] });
    assert.deepEqual([n.speech.remarks, n.story.remarks, n.touch.remarks], [['dyslexia'], ['dyslexia'], []]);
    assert.ok((await ok(parentA, 'get', `${at}/access-log`)).some((l: any) => l.entity === 'model notes' && l.action === 'read'), 'the family sees that the notes were opened');

    // Someone helped: the advisory heads say nothing about that round. Play mode is not the same for every child.
    await play('stars', 2, steadyStars(6, 2), { seed: 6, helped: true });
    await play('letters', 3, lettersRound(5, 3), { mode: 'play', levelReason: 'first' });
    await play('letters', 3, lettersRound(5, 3, 0, 10), { endReason: 'stopped' });
    await play('letters', 3, lettersRound(5, 3)); // on a phone
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 4);
    const after = await notesOf(clinician, child);
    assert.deepEqual(after.attention.notes.map((x: any) => x.output.reason ?? x.state).sort(), ['helped', 'waiting']);
    assert.deepEqual(after.dyslexia.notes.map((x: any) => x.output.reason ?? x.state).sort(), ['done', 'not_finished', 'not_finished', 'phone']);

    // Other model files: the notes of that head are made again, one for each round as before
    const changed = { ...scorer, shelf: shelfOf([...fixtures(), yesNo('touch', 'phone both', { tap_miss_w: 1, drag_wobble: 1 })]) };
    assert.equal(await scoreNew(db, files, changed, { childId: child }), 2);
    assert.equal((await notesOf(clinician, child)).touch.notes.length, 2);
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 2);

    // No model file, no note. And nothing is read after the family stops agreeing to care.
    await play('bubbles', 2, bubbleRound(7, 2, 0.9), { seed: 7 });
    assert.equal(await scoreNew(db, files, { shelf: shelfOf([]), speech: null }, { childId: child }), 0);
    await ok(parentA, 'post', `${at}/consents`, { purpose: 'care', documentId: docs.care, granted: false });
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 0);
    await ok(parentA, 'post', `${at}/consents`, { purpose: 'care', documentId: docs.care, granted: true });
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 1);
    assert.deepEqual((await notesOf(clinician, child)).touch.facts, { notes: 1, flagged: 1 });

    // At four, the child's real age, the reading model says nothing
    await db.update(s.children).set({ birthMonth: '2022-05-01' }).where(eq(s.children.id, child));
    await play('letters', 3, lettersRound(8, 3, 2), { seed: 8 });
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 1);
    assert.equal((await notesOf(clinician, child)).dyslexia.notes[0].output.reason, 'age');
});

test('body points and voices reach a model only with the family’s consent to the camera and to recording', async () => {
    const { parentA, clinician } = people;
    const child = await sharedChild(), at = `/children/${child}`;
    const consent = (purpose: string, granted: boolean) => ok(parentA, 'post', `${at}/consents`, { purpose, documentId: docs[purpose], granted });
    const moves = () => round({ gameKey: 'moves', gameVersion: 2, level: 3, seed: 5, mode: 'measure', levelReason: 'measure', device: phone, events: movesRound(5, 3, ['copied', 'not', 'partly', 'copied'], [0, 2]).events });
    const types = async (id: string) => new Set((await ok(parentA, 'get', `${at}/games/${id}`)).events.map((e: any) => e.type));

    // Without consent to the camera the body points are not even stored
    const before = moves();
    await ok(parentA, 'post', `${at}/games`, before);
    assert.deepEqual([...await types(before.id)].sort(), ['camera', 'mark', 'shown']);
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 0);
    await consent('camera', true);
    const withCamera = moves();
    await ok(parentA, 'post', `${at}/games`, withCamera);
    assert.ok((await types(withCamera.id)).has('pose'));
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 2);
    const { movement } = await notesOf(clinician, child);
    assert.deepEqual(movement.notes.map((x: any) => x.output.reason ?? x.output.followed).sort(), [2, 'no_camera']);
    assert.deepEqual(movement.notes.find((x: any) => x.state === 'done').output.moves.map((m: any) => [m.mark, m.seen]), [['copied', 'squat'], ['not', null], ['partly', 'squat'], ['copied', null]]);
    await consent('camera', false);
    assert.deepEqual((await notesOf(clinician, child)).movement.notes, [], 'withdrawn: the notes about the body are closed at once');
    await ok(parentA, 'post', `${at}/games`, moves());
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 0);

    // Speech: English words only, and only while the family agrees to recording
    heard.length = 0;
    await consent('voice', true);
    const { id: targetId } = await ok(clinician, 'post', `${at}/speech/targets`, target());
    const { id: hindi } = await ok(clinician, 'post', `${at}/speech/targets`, { ...target(), language: 'hi', items: ['कमल'] });
    await ok(parentA, 'post', `${at}/speech/recordings`, recording(targetId));
    await ok(parentA, 'post', `${at}/speech/recordings`, recording(targetId, { item: 'key' }));
    await ok(parentA, 'post', `${at}/speech/recordings`, recording(hindi, { item: 'कमल' }));
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 2);
    assert.deepEqual(heard.sort(), ['cat', 'key']);
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 0, 'a recording is sent to the model once');
    const { speech, overall } = await notesOf(clinician, child);
    // The therapist sees the hint beside the recording. The family does not.
    const hints = async (who: Person) => Object.fromEntries((await ok(who, 'get', `${at}/speech`)).recordings.map((r: any) => [r.item, r.listenFirst]));
    assert.deepEqual(await hints(clinician), { cat: [{ word: 'cat', sound: 'k' }], key: null, 'कमल': null });
    assert.deepEqual(await hints(parentA), { cat: null, key: null, 'कमल': null });
    assert.deepEqual(speech.notes.map((x: any) => x.output.reason ?? x.output.flagged).sort(), [[{ word: 'cat', sound: 'k', chance: 0.9 }], 'too_few'].sort());
    assert.deepEqual([speech.signal, speech.facts.sounds], ['some', [{ sound: 'k', times: 1 }]]);
    // One table says whether the speech model is good enough to set the level
    assert.deepEqual(ADVISORY.includes('speech') ? overall.advisory : overall.first, ['speech']);
    await consent('voice', false);
    assert.deepEqual((await notesOf(clinician, child)).speech.notes, []);
    // The speech service is switched off or cannot be reached: nothing is written, and the job does not fail for the other heads
    await consent('voice', true);
    await ok(parentA, 'post', `${at}/speech/recordings`, recording(targetId));
    assert.equal(await scoreNew(db, files, { ...scorer, speech: null }, { childId: child }), 0);
    await assert.rejects(scoreNew(db, files, { ...scorer, speech: () => Promise.reject(new Error('no answer')) }, { childId: child }));
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 1, 'tried again later');
});

test('where the child looked is kept and read only with the family’s consent to a text that speaks of the eyes', async () => {
    const { parentA, clinician } = people;
    const child = await sharedChild(), at = `/children/${child}`;
    const looks = [{ t: 0, type: 'gaze', data: { model: 'Webcam eyes test', error: 2, right: 9 } }, ...Array.from({ length: 30 }, (_, i) => ({ t: 1000 * (i + 1), type: 'look', data: { x: 0.5, y: 0.5, out: i < 12 ? 9 : 0 } }))];
    const stars = (seed: number) => round({ gameKey: 'stars', level: 2, seed, mode: 'measure', levelReason: 'measure', events: [...looks, { t: 31_000, type: 'tap', data: {} }] });
    const types = async (id: string) => [...new Set((await ok(parentA, 'get', `${at}/games/${id}`)).events.map((e: any) => e.type))].sort();
    const saved = async (seed: number) => { const r = stars(seed); await ok(parentA, 'post', `${at}/games`, r); return types(r.id); };
    const eyes = async () => (await ok(parentA, 'get', `${at}/consents`)).find((c: any) => c.purpose === 'camera')?.eyes;
    const agree = (documentId: string, granted = true) => ok(parentA, 'post', `${at}/consents`, { purpose: 'camera', documentId, granted });

    assert.deepEqual(await saved(1), ['tap'], 'no consent to the camera');
    const texts = (await db.select().from(s.consentDocuments)).filter(d => d.purpose === 'camera' && d.locale === 'en');
    // The earlier text spoke of body points only
    await agree(texts.find(d => d.version === 3)!.id);
    assert.equal(await eyes(), false);
    assert.deepEqual(await saved(2), ['tap']);
    await agree(texts.find(d => d.version === 4)!.id);
    assert.equal(await eyes(), true);
    for (const seed of [3, 4, 5]) assert.deepEqual(await saved(seed), ['gaze', 'look', 'tap']);

    await scoreNew(db, files, scorer, { childId: child });
    const { looking, attention, overall } = await notesOf(clinician, child);
    assert.deepEqual([looking.notes.length, looking.notes[0].model, looking.advisory, looking.ready], [3, 'Webcam eyes test', true, true], 'rounds without looks get no note');
    assert.deepEqual([looking.signal, looking.facts, looking.notes[0].output], ['some', { notes: 3, away: 3 }, { game: 'stars', seconds: 30, on: 18, elsewhere: 12, unseen: 0, error: 2 }]);
    assert.ok(attention.remarks.includes('looking'));
    assert.deepEqual([overall.level, overall.advisory], ['unknown', ['looking']]);
    await agree(texts.find(d => d.version === 4)!.id, false);
    assert.deepEqual((await notesOf(clinician, child)).looking.notes, [], 'withdrawn: the notes are closed at once');
    assert.deepEqual(await saved(6), ['tap']);
});

test('attention speaks only once thirty rounds of ten children are there, and even then it cannot set the overall line', async () => {
    const { parentA, clinician } = people;
    const stars = (seed: number, wobble: number) => round({ gameKey: 'stars', level: 4, seed, mode: 'measure', levelReason: 'measure', device: phone, events: steadyStars(seed, 4, 380, wobble) });
    const watched = await sharedChild();
    for (let i = 0; i < 3; i++) await ok(parentA, 'post', `/children/${watched}/games`, stars(20 + i, 150));
    for (let child = 0; child < 9; child++) {
        const { id } = await ok(parentA, 'post', '/children', bodies['post /children']());
        await ok(parentA, 'post', `/children/${id}/consents`, { purpose: 'care', documentId: docs.care, granted: true });
        for (let i = 0; i < 3; i++) await ok(parentA, 'post', `/children/${id}/games`, stars(child * 3 + i, 20));
        if (child === 7) {
            await scoreNew(db, files, scorer);
            assert.deepEqual((await notesOf(clinician, watched)).attention.notes.map((x: any) => x.state), ['waiting', 'waiting', 'waiting'], '27 rounds of nine children');
        }
    }
    await scoreNew(db, files, scorer);
    const n = await notesOf(clinician, watched);
    assert.deepEqual(n.attention.notes.map((x: any) => [x.state, x.output.above, x.output.reference]), Array(3).fill(['done', true, { rounds: 30, children: 10 }]));
    assert.deepEqual([n.attention.signal, n.attention.facts], ['some', { notes: 3, above: 3 }]);
    assert.deepEqual(n.overall, { level: 'unknown', first: [], advisory: ['attention'] });
    assert.deepEqual([n.touch.remarks, n.movement.remarks, n.dyslexia.remarks, n.speech.remarks], [['attention'], ['attention'], ['attention'], []]);
    const counts = (await db.execute(sql`select state, count(*)::int as n from app.model_notes m join app.game_sessions g on g.id = m.source_id where m.head = 'attention' and g.level = 4 group by state`) as unknown as { rows: unknown[] }).rows;
    assert.deepEqual(counts, [{ state: 'done', n: 30 }]);
});

test('a typed story: from a Story Time round of the same child or from a visit, saved once', async () => {
    const { parentA, clinician } = people;
    const child = await sharedChild(), at = `/children/${child}`;
    const told = round({ gameKey: 'story' }), other = round();
    await ok(parentA, 'post', `${at}/games`, told);
    await ok(parentA, 'post', `${at}/games`, other);
    const first = story({ sessionId: told.id });
    assert.deepEqual(await ok(parentA, 'post', `${at}/stories`, first), { saved: true });
    assert.deepEqual(await ok(parentA, 'post', `${at}/stories`, { ...first, body: 'Changed' }), { saved: false });
    await ok(clinician, 'post', `${at}/stories`, story());
    assert.equal((await call(parentA, 'post', `${at}/stories`, story({ sessionId: other.id }))).status, 403, 'not a Story Time round');
    const elsewhere = round({ gameKey: 'story' });
    await ok(parentA, 'post', `/children/${await sharedChild()}/games`, elsewhere);
    assert.equal((await call(parentA, 'post', `${at}/stories`, story({ sessionId: elsewhere.id }))).status, 403, 'another child’s round');
    assert.equal((await call(parentA, 'post', `${at}/stories`, story({ sessionId: told.id, recordingId: randomUUID() }))).status, 400);
    assert.equal((await call(parentA, 'post', `${at}/stories`, story({ body: '   ' }))).status, 400);
    assert.equal((await call(parentA, 'post', `${at}/stories`, story({ body: 'x'.repeat(6001) }))).status, 400);
    const list = await ok(parentA, 'get', `${at}/stories`);
    assert.deepEqual(list.map((x: any) => [x.sessionId, x.body, x.typedBy]).sort(), [[null, LONG_STORY, clinician.id], [told.id, LONG_STORY, parentA.id]].sort());
});

test('the list of models says which run on this server, and nothing about a child', async () => {
    const { heads, refused, own } = await ok(people.parentB, 'get', '/models');
    // No model has learned from play on this platform yet, so the app keeps to its hand-written rules
    assert.deepEqual(own, { level: [], pause: null, checker: null, tables: null });
    assert.deepEqual(heads.map((h: any) => [h.head, h.advisory, h.ready]),
        [['speech', ADVISORY.includes('speech'), true], ['movement', false, true], ['touch', false, true], ['story', true, true], ['attention', true, true], ['looking', true, true], ['dyslexia', true, true]]);
    assert.equal(refused, 0);
});

test('a round keeps which model proposed its level, and such a round must also keep the rule’s level', async () => {
    const r = round({ level: 2, ruleLevel: 3, levelByChance: false, levelProbability: 0.8, levelModel: 'level-chooser-3' });
    await ok(people.parentA, 'post', `/children/${childA}/games`, r);
    assert.equal((await ok(people.parentA, 'get', `/children/${childA}/games/${r.id}`)).levelModel, 'level-chooser-3');
    assert.notEqual((await call(people.parentA, 'post', `/children/${childA}/games`, round({ levelModel: 'level-chooser-3' }))).status, 200);
});

test('a note is written a moment after something is saved, one run at a time', async () => {
    const child = await sharedChild();
    const soon = scoreSoon(db, files, scorer);
    await ok(people.parentA, 'post', `/children/${child}/stories`, story());
    soon(child);
    soon(child);
    await new Promise(done => setTimeout(done, 600));
    assert.equal((await notesOf(people.clinician, child)).story.notes.length, 1);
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
        await ok(parentA, 'post', `${to}/stories`, story());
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
    assert.ok(await scoreNew(db, files, scorer) >= 2, 'the models wrote a note about each story');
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
    // The models leave a record alone while it waits to be deleted
    await db.delete(s.modelNotes).where(eq(s.modelNotes.childId, child));
    assert.equal(await scoreNew(db, files, scorer, { childId: child }), 0);

    // The other parent stops it, and everything works as before
    await ok(parentB, 'delete', `${at}/deletion`);
    assert.equal((await ok(clinician, 'get', at)).deleteOn, null);
    assert.ok(await scoreNew(db, files, scorer, { childId: child }) >= 1);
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
    assert.equal(saved.answers.social1, 'disagree');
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
    await ok(parentA, 'delete', soonVisit.replace('/call', ''));
    assert.equal((await call(clinician, 'post', soonVisit, say(c, { received: 0 }))).status, 404, 'a cancelled visit ends the call');
    assert.equal((await call(parentA, 'post', `${at}/appointments/${await plan(new Date(Date.now() + 5 * 60_000), 'phone')}/call`, say(p))).status, 404);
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

test('every set of questions can be read, the earlier one too', async () => {
    const { validated, sets } = await ok(people.parentB, 'get', '/instruments');
    assert.equal(validated, false);
    assert.deepEqual(Object.entries(sets).map(([key, x]: [string, any]) => [key, x.questions.length]), [['screen-2', 25], ['screen-4', 25], ['screen-6', 25], ['demo-10', 10]]);
});
