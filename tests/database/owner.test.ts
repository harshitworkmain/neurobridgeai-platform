/** Reminders, backups and research exports: work that runs outside the access rules, so it must be careful by itself. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { eq, sql } from 'drizzle-orm';
import * as s from '../../server/database/schema.ts';
import { differences, lock, makeBackup, restoreBackup, unlock } from '../../server/database/backup.ts';
import { openLocalDatabase } from '../../server/database/local.ts';
import type { Database } from '../../server/database/session.ts';
import { memoryFiles } from '../../server/files.ts';
import { sendVisitReminders } from '../../server/jobs.ts';
import { researchFiles, writeExport } from '../../server/research/export.ts';

let db: Database, close: () => Promise<void>, folder: string;
const files = memoryFiles();
const [mother, father, therapist] = [randomUUID(), randomUUID(), randomUUID()];
const clinic = randomUUID();
const docs: Record<string, string> = {};
const KEY = 'k'.repeat(40);
let agreed: string, sibling: string, refused: string;

const inHours = (n: number) => new Date(Date.now() + n * 3_600_000);
async function addChild(name: string, consents: [('care' | 'research' | 'voice'), boolean][]) {
    const [child] = await db.insert(s.children).values({ birthMonth: '2021-03-01', homeLanguages: ['hi'] }).returning();
    await db.insert(s.childIdentities).values({ childId: child.id, name });
    await db.insert(s.guardians).values({ childId: child.id, accountId: mother, relationship: 'mother' });
    for (const [purpose, granted] of consents) await db.insert(s.consents).values({ childId: child.id, purpose, granted, documentId: docs[purpose], givenBy: mother });
    await db.insert(s.careLinks).values({ childId: child.id, clinicId: clinic, accountId: therapist, grantedBy: mother });
    return child.id;
}

before(async () => {
    ({ db, close } = await openLocalDatabase());
    folder = await mkdtemp(join(tmpdir(), 'neurobridge-test-'));
    await db.insert(s.accounts).values([{ id: mother, displayName: 'Secret Mother', emailReminders: true, locale: 'hi' }, { id: father, displayName: 'Secret Father' }, { id: therapist, displayName: 'Secret Therapist', emailReminders: true }]);
    await db.insert(s.clinics).values({ id: clinic, name: 'Secret Clinic' });
    await db.insert(s.clinicMembers).values({ clinicId: clinic, accountId: therapist, role: 'therapist' });
    for (const d of await db.select().from(s.consentDocuments).where(eq(s.consentDocuments.locale, 'en'))) docs[d.purpose] = d.id;
    agreed = await addChild('Secret Child', [['care', true], ['research', true]]);
    sibling = await addChild('Secret Sibling', [['care', true], ['research', true]]);
    refused = await addChild('Secret Refuser', [['care', true], ['research', true], ['research', false]]);
    for (const childId of [agreed, sibling, refused]) {
        const visit = randomUUID(), round = randomUUID(), sound = randomUUID();
        await db.insert(s.assessments).values({ id: visit, childId, packKey: 'autism', instrument: 'demo-10', instrumentVersion: '2', answers: { q1: 'no' }, appVersion: 'x', recordedBy: mother });
        const [r] = await db.insert(s.assessmentResults).values({ assessmentId: visit, childId, scorer: 'rules', scorerVersion: '3', advice: 'monitor', concernShare: 33.333332, detail: {} }).returning();
        await db.insert(s.resultReviews).values({ childId, resultId: r.id, verdict: 'agree', note: 'Secret note', reviewedBy: therapist });
        await db.insert(s.diagnoses).values([{ childId, codeSystem: 'icd-11', code: '6A02', label: 'Autism', recordedBy: therapist }, { childId, codeSystem: 'text', code: 'Secret', label: 'Secret typed words', recordedBy: therapist }]);
        await db.insert(s.gameSessions).values({ id: round, childId, gameKey: 'memory', gameVersion: 1, mode: 'measure', level: 2, levelReason: 'measure', ruleLevel: 3, levelByChance: true, levelProbability: 0.1 / 3, seed: 5, startedAt: new Date().toISOString(), endReason: 'finished', device: { width: 1 }, recordedBy: mother });
        await db.insert(s.gameMenus).values([mother, therapist].map(recordedBy => ({ id: randomUUID(), childId, shown: ['memory', 'day'], moved: ['bubbles'], calm: true, openedAt: new Date().toISOString(), chosen: 'day', chosenMode: 'play' as const, recordedBy })));
        await db.insert(s.gameEvents).values([{ sessionId: round, n: 0, childId, t: 500, type: 'tap', data: { card: 1, px: 0.1234 } }, { sessionId: round, n: 1, childId, t: 900, type: 'tap', data: { card: 2 } }]);
        const [t] = await db.insert(s.speechTargets).values({ childId, title: 'Secret title', stage: 'practise', kind: 'word', language: 'en', items: ['cat'], createdBy: therapist }).returning();
        await db.insert(s.speechRecordings).values({ id: sound, childId, targetId: t.id, item: 'Secret item', mimeType: 'audio/webm', durationMs: 900, helped: false, recordedBy: mother });
        await files.put(`${childId}/${sound}`, Buffer.from(`sound of ${childId}`), 'audio/webm');
        await db.insert(s.speechMarks).values({ childId, recordingId: sound, mark: 'close', note: 'Secret note', markedBy: therapist });
        const [g] = await db.insert(s.goals).values({ childId, title: 'Secret goal', createdBy: therapist }).returning();
        const [a] = await db.insert(s.activities).values({ childId, goalId: g.id, title: 'Secret activity', timesAWeek: 2, createdBy: therapist }).returning();
        await db.insert(s.activityLogs).values({ id: randomUUID(), childId, activityId: a.id, doneOn: new Date().toISOString().slice(0, 10), feeling: 'easy', note: 'Secret note', loggedBy: mother });
    }
});
after(async () => { await close(); await rm(folder, { recursive: true, force: true }); });

test('each person who asked gets one reminder, without a word about the child', async () => {
    const plan = (extra: object) => db.insert(s.appointments).values({ childId: agreed, accountId: therapist, startsAt: inHours(20), minutes: 30, place: 'clinic', createdBy: mother, ...extra });
    await plan({});
    await plan({ startsAt: inHours(30) });
    await plan({ startsAt: inHours(-2) });
    await plan({ cancelledAt: new Date() });
    await db.insert(s.guardians).values({ childId: agreed, accountId: father, relationship: 'father' }); // did not ask for emails
    const sent: string[][] = [];
    const emailOf = async (id: string) => `${id}@example.test`;
    const send = async (...mail: string[]) => { sent.push(mail); };

    const quiet = console.error;
    console.error = () => {};
    assert.equal(await sendVisitReminders(db, emailOf, async () => { throw new Error('mail server down'); }), 0);
    console.error = quiet;
    // Nothing was lost by the failure, and two servers at once still send each only once
    assert.equal((await Promise.all([sendVisitReminders(db, emailOf, send), sendVisitReminders(db, emailOf, send)])).reduce((a, b) => a + b), 2);
    assert.equal(await sendVisitReminders(db, emailOf, send), 0);
    assert.deepEqual(sent.map(m => m[0]).sort(), [mother, therapist].map(id => `${id}@example.test`).sort());
    assert.match(sent.find(m => m[0].startsWith(mother))![2], /मुलाक़ात/);
    assert.ok(!/Secret/.test(JSON.stringify(sent)));
});

test('no reminder after access ended or while a record waits to be deleted', async () => {
    await db.insert(s.appointments).values([refused, sibling].map((childId, i) => ({ childId, accountId: therapist, startsAt: inHours(10 + i), minutes: 30, place: 'clinic' as const, createdBy: mother })));
    await db.update(s.careLinks).set({ endedAt: new Date() }).where(eq(s.careLinks.childId, refused));
    await db.update(s.children).set({ deleteRequestedAt: new Date() }).where(eq(s.children.id, sibling));
    assert.equal(await sendVisitReminders(db, async () => 'x@example.test', async () => assert.fail('must not send')), 0);
    await db.update(s.children).set({ deleteRequestedAt: null }).where(eq(s.children.id, sibling));
});

test('a backup opens only with its key, and a restore brings back every row and sound', async () => {
    const key = randomBytes(32).toString('hex');
    const file = lock(await makeBackup(db, files), key);
    assert.ok(!file.includes('Secret'));
    assert.throws(() => unlock(file, randomBytes(32).toString('hex')));
    const changed = Buffer.from(file);
    changed[changed.length - 1] ^= 1;
    assert.throws(() => unlock(changed, key));

    const backup = unlock(file, key);
    assert.equal(backup.sounds.length, 3);
    const other = await openLocalDatabase();
    const otherFiles = memoryFiles();
    await restoreBackup(other.db, otherFiles, backup);
    assert.deepEqual(await differences(other.db, backup), []);
    assert.deepEqual(otherFiles.all, files.all);
    // The rules still work, and new rows continue the numbering
    await other.db.insert(s.consents).values({ childId: agreed, purpose: 'research', granted: false, documentId: docs.research, givenBy: mother });
    assert.ok((await other.db.select().from(s.auditLog).where(eq(s.auditLog.entity, 'consents'))).length > (await db.select().from(s.auditLog).where(eq(s.auditLog.entity, 'consents'))).length);
    assert.deepEqual((await differences(other.db, backup)).sort(), ['audit_log', 'consents']);
    await assert.rejects(restoreBackup(other.db, otherFiles, backup), /already has accounts/);
    await other.close();
});

test('a research export holds only families who agree now, and nothing that names anyone', async () => {
    const { ids, files: out } = await researchFiles(db, KEY);
    assert.deepEqual(ids, [agreed, sibling].sort());
    const text = JSON.stringify(out);
    assert.ok(!/Secret/.test(text));
    for (const id of [agreed, sibling, refused, mother, therapist, clinic]) assert.ok(!text.includes(id));
    assert.ok(!text.includes(new Date().toISOString().slice(0, 10)), 'no dates');
    const kids = out['children.jsonl'] as { child: string; family: string; set: string; diagnoses: object[] }[];
    assert.equal(new Set(kids.map(k => k.child)).size, 2);
    assert.equal(kids[0].family, kids[1].family);
    assert.equal(kids[0].set, kids[1].set, 'brothers and sisters stay together');
    assert.deepEqual(kids[0].diagnoses, [{ system: 'icd-11', code: '6A02' }, { system: 'other', code: null }]);
    assert.equal((out['rounds.jsonl'][0] as { events: object[] }).events.length, 2);
    const { ruleLevel, levelByChance, levelProbability } = out['rounds.jsonl'][0] as Record<string, unknown>;
    assert.deepEqual([ruleLevel, levelByChance, levelProbability], [3, true, 0.1 / 3]);
    // Minutes since the child's round before, in place of a time of day
    const gaps = (out['rounds.jsonl'] as { child: string; gapMinutes: number | null }[]);
    assert.ok(gaps.every((r, i) => (r.gapMinutes === null) === !gaps.slice(0, i).some(x => x.child === r.child)));
    const menus = out['menus.jsonl'] as { byFamily: boolean; shown: string[]; moved: string[]; chosen: string }[];
    assert.equal(menus.length, 4);
    assert.equal(menus.filter(m => m.byFamily).length, 2);
    assert.deepEqual([menus[0].shown, menus[0].moved, menus[0].chosen], [['memory', 'day'], ['bubbles'], 'day']);
    assert.deepEqual((await researchFiles(db, KEY)).files, out, 'the same data gives the same files');
    assert.notDeepEqual((await researchFiles(db, 'z'.repeat(40))).files['children.jsonl'], out['children.jsonl']);
    await assert.rejects(researchFiles(db, 'short'), /32 characters/);
});

test('an exported version is written once, is listed for the family, and a withdrawal leaves the child out of the next', async () => {
    const at = join(folder, 'v1');
    const made = await writeExport(db, at, 'TEST-1', KEY);
    const manifest = JSON.parse(await readFile(join(at, 'manifest.json'), 'utf8'));
    assert.deepEqual([manifest.version, manifest.children, manifest.approval], [made.version, 2, 'TEST-1']);
    await assert.rejects(writeExport(db, at, 'TEST-1', KEY), /EEXIST/);
    const { rows } = await db.execute(sql`select child_id from app.audit_log where action = 'export'`) as unknown as { rows: { child_id: string }[] };
    assert.deepEqual(rows.map(r => r.child_id).sort(), [agreed, sibling].sort());
    await db.insert(s.consents).values({ childId: sibling, purpose: 'research', granted: false, documentId: docs.research, givenBy: mother });
    assert.deepEqual((await researchFiles(db, KEY)).ids, [agreed]);
});
