/** Runs the real migrations in an in-memory Postgres and checks who can reach whose records. */
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { eq, getTableName, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as s from '../../server/database/schema.ts';
import { asCaller, logRead, type Caller, type Database, type Transaction } from '../../server/database/session.ts';

const db = drizzle(new PGlite(), { schema: s, casing: 'snake_case' }) as unknown as Database;

const person = (aal: Caller['aal']): Caller => ({ accountId: randomUUID(), aal });
const parentA = person('aal1');
const parentB = person('aal1');
const disabledParent = person('aal1');
const clinician = person('aal2');
const therapist = person('aal2');
const unlinkedClinician = person('aal2');
const endedClinician = person('aal2');
const formerStaff = person('aal2');
const clinicAdmin = person('aal2');
const noAccount = person('aal2');
const everyone = { parentA, parentB, disabledParent, clinician, therapist, unlinkedClinician, endedClinician, formerStaff, clinicAdmin };

/** People who must never see child A. */
const outsiders = {
    parentB, disabledParent, unlinkedClinician, endedClinician, formerStaff, clinicAdmin, noAccount,
    clinicianWithoutMfa: { ...clinician, aal: 'aal1' as const }
};

const childTables = [
    s.childIdentities, s.guardians, s.careLinks, s.consents, s.childPacks, s.diagnoses, s.assessments, s.assessmentResults, s.resultReviews, s.guardianChecks, s.gameSessions, s.gameEvents, s.gameMenus,
    s.speechHistories, s.speechTargets, s.speechRecordings, s.speechMarks, s.storyTexts, s.modelNotes,
    s.goals, s.activities, s.activityLogs, s.appointments, s.visitNotes, s.auditLog
];

const clinicId = randomUUID();
const docs = {} as Record<'care' | 'camera' | 'research' | 'voice', string>;
let childA: string;
let childB: string;

const as = <T>(who: Caller, work: (tx: Transaction) => Promise<T>) => asCaller(db, who, work);
const refused = (work: Promise<unknown>) => assert.rejects(work, (e: Error) =>
    /permission denied|row-level security|sign-in required/.test(`${e.message} ${(e.cause as Error)?.message}`));
/** RLS hides rows from updates instead of raising an error, so count what changed. */
const changed = async (who: Caller, work: (tx: Transaction) => Promise<unknown[]>) => (await as(who, work)).length;

const addChild = async (who: Caller, name: string) => {
    const { rows } = await as(who, tx => tx.execute(
        sql`select app.create_child(${name}, '2022-05-17', array['hi'], 'parent') as id`)) as unknown as { rows: { id: string }[] };
    return rows[0].id;
};
const decide = (who: Caller, childId: string, purpose: keyof typeof docs, granted: boolean) =>
    as(who, tx => tx.insert(s.consents).values({ childId, purpose, granted, documentId: docs[purpose], givenBy: who.accountId }));
const link = (by: Caller, childId: string, to: Caller) =>
    as(by, tx => tx.insert(s.careLinks).values({ childId, clinicId, accountId: to.accountId, grantedBy: by.accountId }));
const visit = (who: Caller, childId: string, extra = {}) => ({
    id: randomUUID(), childId, packKey: 'autism', instrument: 'demo-10', instrumentVersion: '1',
    answers: { q1: 'no' }, appVersion: 'test', recordedBy: who.accountId, ...extra
});

const play = (who: Caller, childId: string, sessionId: string = randomUUID()) => as(who, async tx => {
    await tx.insert(s.gameSessions).values({
        id: sessionId, childId, gameKey: 'memory', gameVersion: 1, mode: 'play', level: 1, levelReason: 'first', seed: 1,
        startedAt: '2026-01-01T00:00:00Z', endReason: 'finished', device: {}, recordedBy: who.accountId
    });
    await tx.insert(s.gameEvents).values({ sessionId, n: 0, childId, t: 0, type: 'tap', data: {} });
    await tx.insert(s.gameMenus).values(menu(who, childId));
});
const menu = (who: Caller, childId: string) => ({ id: randomUUID(), childId, shown: ['memory'], moved: ['bubbles'], calm: true, openedAt: '2026-01-01T00:00:00Z', recordedBy: who.accountId });
const roundA = randomUUID();
const soundA = randomUUID();
const storyOf = (who: Caller, extra = {}) => ({ id: randomUUID(), childId: childA, language: 'en', body: 'Once there was an alien.', typedBy: who.accountId, ...extra });
const noteOf = (head: 'touch' | 'speech' | 'movement' | 'looking', sourceId: string) => ({ childId: childA, head, sourceId, model: 'test', modelId: 'test', state: 'done' as const, output: {}, happenedAt: new Date() });
let targetA: string, resultA: string;
const signOff = (who: Caller) => ({ childId: childA, resultId: resultA, verdict: 'agree' as const, reviewedBy: who.accountId });
const idCheck = (who: Caller) => ({ childId: childA, guardianId: parentA.accountId, clinicId, document: 'passport' as const, checkedBy: who.accountId });
let goalA: string, activityA: string, visitA: string;
const meeting = (by: Caller) => ({ childId: childA, accountId: clinician.accountId, startsAt: new Date(Date.now() + 86_400_000), minutes: 30, place: 'clinic' as const, createdBy: by.accountId });
const practice = (who: Caller, activityId: string) => ({ id: randomUUID(), childId: childA, activityId, doneOn: new Date().toISOString().slice(0, 10), feeling: 'right' as const, loggedBy: who.accountId });
const speechTarget = (who: Caller) => ({ childId: childA, title: 'x', stage: 'practise' as const, kind: 'word' as const, language: 'en', items: ['cat'], createdBy: who.accountId });
const sound = (who: Caller, targetId: string, id: string = soundA) => ({
    id, childId: childA, targetId, item: 'cat', mimeType: 'audio/webm', durationMs: 1, helped: false, recordedBy: who.accountId
});

before(async () => {
    await migrate(db as never, { migrationsFolder: 'server/database/migrations' });

    for (const [displayName, who] of Object.entries(everyone)) {
        await as(who, tx => tx.insert(s.accounts).values({ id: who.accountId, displayName }));
    }
    // Set up by the platform owner, outside the server role
    await db.insert(s.clinics).values({ id: clinicId, name: 'Test clinic' });
    await db.insert(s.clinicMembers).values({ clinicId, accountId: clinicAdmin.accountId, role: 'clinic_admin' });
    for (const purpose of ['care', 'camera', 'research', 'voice'] as const) {
        const [doc] = await db.insert(s.consentDocuments).values({ purpose, version: 99, locale: 'en', body: 'Test text' }).returning();
        docs[purpose] = doc.id;
    }
    for (const who of [clinician, unlinkedClinician, endedClinician, formerStaff]) {
        await as(clinicAdmin, tx => tx.insert(s.clinicMembers).values({ clinicId, accountId: who.accountId, role: 'clinician' }));
    }
    await as(clinicAdmin, tx => tx.insert(s.clinicMembers).values({ clinicId, accountId: therapist.accountId, role: 'therapist' }));

    childA = await addChild(parentA, 'Child A');
    childB = await addChild(parentB, 'Child B');
    await db.insert(s.guardians).values({ childId: childA, accountId: disabledParent.accountId, relationship: 'parent' });
    await db.update(s.accounts).set({ disabledAt: new Date() }).where(eq(s.accounts.id, disabledParent.accountId));

    await decide(parentA, childA, 'care', true);
    for (const who of [clinician, therapist, endedClinician, formerStaff]) await link(parentA, childA, who);
    await as(parentA, tx => tx.update(s.careLinks).set({ endedAt: new Date() }).where(eq(s.careLinks.accountId, endedClinician.accountId)));
    await as(clinicAdmin, tx => tx.update(s.clinicMembers).set({ endedAt: new Date() }).where(eq(s.clinicMembers.accountId, formerStaff.accountId)));

    await as(parentA, tx => tx.insert(s.childPacks).values({ childId: childA, packKey: 'autism', addedBy: parentA.accountId }));
    await as(clinician, tx => tx.insert(s.diagnoses).values({ childId: childA, codeSystem: 'test', code: '1', label: 'Test', recordedBy: clinician.accountId }));
    const v = visit(parentA, childA);
    await as(parentA, async tx => {
        await tx.insert(s.assessments).values(v);
        const [r] = await tx.insert(s.assessmentResults).values({ assessmentId: v.id, childId: childA, scorer: 'rules', scorerVersion: '3', advice: 'urgent', detail: {} }).returning();
        resultA = r.id;
    });
    await as(clinician, async tx => {
        await tx.insert(s.resultReviews).values(signOff(clinician));
        await tx.insert(s.guardianChecks).values(idCheck(clinician));
    });
    await play(parentA, childA, roundA);
    await decide(parentA, childA, 'voice', true);
    const [target] = await as(clinician, async tx => {
        await tx.insert(s.speechHistories).values({ childId: childA, hearing: 'normal', concerns: '', recordedBy: clinician.accountId });
        return tx.insert(s.speechTargets).values(speechTarget(clinician)).returning();
    });
    await as(parentA, tx => tx.insert(s.speechRecordings).values(sound(parentA, target.id)));
    await as(clinician, tx => tx.insert(s.speechMarks).values({ childId: childA, recordingId: soundA, mark: 'right', markedBy: clinician.accountId }));
    targetA = target.id;
    await as(parentA, tx => tx.insert(s.storyTexts).values(storyOf(parentA)));
    // Written by the server's own job, which works outside the server role
    await db.insert(s.modelNotes).values([noteOf('touch', roundA), noteOf('speech', soundA), noteOf('movement', roundA), noteOf('looking', roundA)]);
    await as(clinician, async tx => {
        const [goal] = await tx.insert(s.goals).values({ childId: childA, title: 'x', createdBy: clinician.accountId }).returning();
        const [activity] = await tx.insert(s.activities).values({ childId: childA, goalId: goal.id, title: 'x', timesAWeek: 1, createdBy: clinician.accountId }).returning();
        const [visit] = await tx.insert(s.appointments).values(meeting(clinician)).returning();
        await tx.insert(s.activityLogs).values(practice(clinician, activity.id));
        await tx.insert(s.visitNotes).values({ childId: childA, appointmentId: visit.id, body: 'x', forFamily: true, writtenBy: clinician.accountId });
        [goalA, activityA, visitA] = [goal.id, activity.id, visit.id];
    });
});

test('a saved game round cannot be added to later, even by its owner', async () => {
    for (const who of [parentA, clinician, parentB]) {
        await refused(as(who, tx => tx.insert(s.gameEvents).values({ sessionId: roundA, n: 1, childId: childA, t: 1, type: 'tap', data: {} })));
    }
});

test('every table has access rules switched on', async () => {
    const { rows } = await db.execute(sql`select relname from pg_class where relnamespace = 'app'::regnamespace and relkind = 'r' and not relrowsecurity`) as unknown as { rows: unknown[] };
    assert.deepEqual(rows, []);
});

test('the table list in this test is complete', async () => {
    const { rows } = await db.execute(sql`select table_name from information_schema.columns where table_schema = 'app' and column_name = 'child_id'`) as unknown as { rows: { table_name: string }[] };
    assert.deepEqual(rows.map(r => r.table_name).sort(), childTables.map(getTableName).sort());
});

test('parents and linked professionals can read the record', async () => {
    for (const who of [parentA, clinician, therapist]) {
        await as(who, async tx => {
            assert.equal((await tx.select().from(s.children)).length, 1);
            for (const table of childTables.filter(t => t !== s.auditLog)) {
                // What the models noticed is for the professionals: a family sees none of it
                const none = table === s.modelNotes && who === parentA;
                assert.equal((await tx.select().from(table)).length > 0, !none, getTableName(table));
            }
        });
    }
});

for (const [name, who] of Object.entries(outsiders)) {
    test(`${name} cannot read any part of child A`, async () => {
        await as(who, async tx => {
            assert.equal((await tx.select().from(s.children).where(eq(s.children.id, childA))).length, 0);
            for (const table of childTables) {
                const rows = await tx.select().from(table).where(eq(table.childId, childA));
                // People may still see that a link to themselves existed, but nothing else
                const others = table === s.careLinks ? rows.filter(r => (r as { accountId: string }).accountId !== who.accountId) : rows;
                assert.equal(others.length, 0, getTableName(table));
            }
        });
    });

    test(`${name} cannot add to or change child A`, async () => {
        const me = who.accountId;
        await refused(as(who, tx => tx.insert(s.assessments).values(visit(who, childA))));
        await refused(as(who, tx => tx.insert(s.gameMenus).values(menu(who, childA))));
        await refused(as(who, tx => tx.insert(s.diagnoses).values({ childId: childA, codeSystem: 't', code: '1', label: 'x', recordedBy: me })));
        await refused(as(who, tx => tx.insert(s.childPacks).values({ childId: childA, packKey: 'speech', addedBy: me })));
        await refused(as(who, tx => tx.insert(s.careLinks).values({ childId: childA, clinicId, accountId: unlinkedClinician.accountId, grantedBy: me })));
        await refused(as(who, tx => tx.insert(s.resultReviews).values(signOff(who))));
        await refused(as(who, tx => tx.insert(s.guardianChecks).values(idCheck(who))));
        await refused(as(who, tx => tx.select().from(s.visitReminders)));
        await refused(play(who, childA));
        await refused(as(who, tx => tx.insert(s.speechTargets).values(speechTarget(who))));
        await refused(as(who, tx => tx.insert(s.speechRecordings).values(sound(who, targetA, randomUUID()))));
        await refused(as(who, tx => tx.insert(s.speechMarks).values({ childId: childA, recordingId: soundA, mark: 'right', markedBy: me })));
        await refused(as(who, tx => tx.insert(s.storyTexts).values(storyOf(who))));
        await refused(as(who, tx => tx.insert(s.modelNotes).values(noteOf('touch', randomUUID()))));
        assert.equal(await changed(who, tx => tx.update(s.speechRecordings).set({ deletedAt: new Date() }).where(eq(s.speechRecordings.id, soundA)).returning()), 0);
        await refused(as(who, tx => tx.insert(s.goals).values({ childId: childA, title: 'x', createdBy: me })));
        await refused(as(who, tx => tx.insert(s.activities).values({ childId: childA, goalId: goalA, title: 'x', timesAWeek: 1, createdBy: me })));
        await refused(as(who, tx => tx.insert(s.activityLogs).values(practice(who, activityA))));
        await refused(as(who, tx => tx.insert(s.appointments).values(meeting(who))));
        await refused(as(who, tx => tx.insert(s.visitNotes).values({ childId: childA, appointmentId: visitA, body: 'x', forFamily: true, writtenBy: me })));
        assert.equal(await changed(who, tx => tx.update(s.goals).set({ endedAt: new Date(), endReason: 'stopped' }).where(eq(s.goals.id, goalA)).returning()), 0);
        assert.equal(await changed(who, tx => tx.update(s.appointments).set({ cancelledAt: new Date() }).where(eq(s.appointments.id, visitA)).returning()), 0);
        await refused(decide(who, childA, 'research', true));
        assert.equal(await changed(who, tx => tx.update(s.childIdentities).set({ name: 'x' }).where(eq(s.childIdentities.childId, childA)).returning()), 0);
        assert.equal(await changed(who, tx => tx.update(s.children).set({ archivedAt: new Date() }).where(eq(s.children.id, childA)).returning()), 0);
    });
}

test('parents can neither sign off a result nor confirm their own ID', async () => {
    await refused(as(parentA, tx => tx.insert(s.resultReviews).values(signOff(parentA))));
    await refused(as(parentA, tx => tx.insert(s.guardianChecks).values(idCheck(parentA))));
});

test('an ended link cannot be opened again by the professional', async () => {
    assert.equal(await changed(endedClinician, tx => tx.update(s.careLinks).set({ endedAt: null }).returning()), 0);
    await refused(as(clinician, tx => tx.update(s.careLinks).set({ endedAt: null })));
});

test('nobody can act in another person’s name', async () => {
    await refused(as(parentA, tx => tx.insert(s.assessments).values(visit(parentB, childA))));
    await refused(as(parentA, tx => tx.insert(s.auditLog).values({ actorId: parentB.accountId, action: 'read', entity: 'x' })));
    await refused(as(parentA, tx => tx.insert(s.accounts).values({ id: randomUUID(), displayName: 'Fake' })));
});

test('new rows cannot be back-dated', async () => {
    const old = new Date('2020-01-01');
    await refused(as(parentA, tx => tx.insert(s.consents).values({
        childId: childA, purpose: 'research', granted: true, documentId: docs.research, givenBy: parentA.accountId, givenAt: old })));
    await refused(as(parentA, tx => tx.insert(s.auditLog).values({ actorId: parentA.accountId, action: 'read', entity: 'x', at: old })));
});

test('people cannot give themselves a role or a child', async () => {
    await refused(as(parentA, tx => tx.insert(s.clinicMembers).values({ clinicId, accountId: parentA.accountId, role: 'clinician' })));
    await refused(as(clinicAdmin, tx => tx.insert(s.clinicMembers).values({ clinicId, accountId: parentA.accountId, role: 'clinic_admin' })));
    await refused(as(parentB, tx => tx.insert(s.guardians).values({ childId: childA, accountId: parentB.accountId, relationship: 'x' })));
    await refused(addChild(noAccount, 'Nobody'));
});

test('a disabled account cannot switch itself back on', async () => {
    await refused(as(disabledParent, tx => tx.update(s.accounts).set({ disabledAt: null })));
});

test('families can only link current clinic staff', async () => {
    await refused(link(parentA, childA, parentB));
    await refused(link(parentA, childA, formerStaff));
});

test('answers, results, consents and the audit log cannot be changed or deleted', async () => {
    for (const table of [s.assessments, s.assessmentResults, s.consents, s.auditLog, s.diagnoses]) {
        for (const who of [parentA, clinician]) {
            await refused(as(who, tx => tx.delete(table)));
            await refused(as(who, tx => tx.update(table).set({ childId: childB })));
        }
    }
});

test('no answers are stored without consent to care', async () => {
    await refused(as(parentB, tx => tx.insert(s.assessments).values(visit(parentB, childB))));
});

test('camera measurements need their own consent', async () => {
    await refused(as(parentA, tx => tx.insert(s.assessments).values(visit(parentA, childA, { camera: { frames: 1 } }))));
    await decide(parentA, childA, 'camera', true);
    await as(parentA, tx => tx.insert(s.assessments).values(visit(parentA, childA, { camera: { frames: 1 } })));
});

test('a consent must match the text that was shown', async () => {
    await refused(as(parentA, tx => tx.insert(s.consents).values({
        childId: childA, purpose: 'research', granted: true, documentId: docs.care, givenBy: parentA.accountId })));
});

test('a result cannot be attached to another child’s assessment', async () => {
    const [a] = await as(parentA, tx => tx.select().from(s.assessments).limit(1));
    await refused(as(parentB, tx => tx.insert(s.assessmentResults).values({
        assessmentId: a.id, childId: childB, scorer: 'rules', scorerVersion: '9', advice: 'routine', detail: {} })));
});

test('sending the same visit twice keeps one record', async () => {
    const v = visit(parentA, childA);
    await as(parentA, tx => tx.insert(s.assessments).values(v));
    await as(parentA, tx => tx.insert(s.assessments).values(v).onConflictDoNothing());
    assert.equal((await as(parentA, tx => tx.select().from(s.assessments).where(eq(s.assessments.id, v.id)))).length, 1);
});

test('draft packs cannot be used', async () => {
    await refused(as(parentA, tx => tx.insert(s.childPacks).values({ childId: childA, packKey: 'movement', addedBy: parentA.accountId })));
});

test('only the month of birth is kept', async () => {
    const [child] = await as(parentA, tx => tx.select().from(s.children));
    assert.equal(child.birthMonth, '2022-05-01');
});

test('families can see who opened and changed their child’s record', async () => {
    await as(clinician, tx => logRead(tx, clinician, childA, 'assessments'));
    const log = await as(parentA, tx => tx.select().from(s.auditLog));
    assert.ok(log.some(l => l.action === 'read' && l.actorId === clinician.accountId));
    assert.ok(log.some(l => l.action === 'insert' && l.entity === 'diagnoses' && l.actorId === clinician.accountId));
    assert.ok(log.every(l => l.childId === childA));
});

test('withdrawing consent to care closes the record to professionals at once', async () => {
    await decide(parentA, childA, 'care', false);
    assert.equal((await as(clinician, tx => tx.select().from(s.children))).length, 0);
    assert.equal((await as(parentA, tx => tx.select().from(s.children))).length, 1);
    await decide(parentA, childA, 'care', true);
    assert.equal((await as(clinician, tx => tx.select().from(s.children))).length, 1);
});

test('the wait before a deletion cannot be shortened, and only guardians can ask for one', async () => {
    const ask = (who: Caller, at: Date | ReturnType<typeof sql>) => changed(who, tx => tx.update(s.children).set({ deleteRequestedAt: at }).where(eq(s.children.id, childA)).returning());
    await refused(ask(parentA, new Date('2020-01-01')));
    for (const who of [clinician, ...Object.values(outsiders)]) assert.equal(await ask(who, sql`now()`), 0);
    assert.equal(await ask(parentA, sql`now()`), 1);
    assert.equal((await as(clinician, tx => tx.select().from(s.children))).length, 0);
    await as(parentA, tx => tx.update(s.children).set({ deleteRequestedAt: null }));
    assert.equal((await as(clinician, tx => tx.select().from(s.children))).length, 1);
});

test('without the sign-in step the server role sees nothing', async () => {
    const rows = await db.transaction(async tx => {
        await tx.execute(sql`set local role app_server`);
        return [await tx.select().from(s.children), await tx.select().from(s.accounts), await tx.select().from(s.clinics)].flat();
    });
    assert.equal(rows.length, 0);
});

test('community posts cannot approve themselves, hide their author’s job or be changed directly', async () => {
    const post = (who: Caller, extra = {}) => as(who, tx => tx.insert(s.communityPosts).values({ topic: 'speech', title: 'x', body: 'x', authorId: who.accountId, byProfessional: false, ...extra }));
    await post(parentA);
    await refused(post(parentA, { approvedAt: new Date() }));
    await refused(post(parentA, { byProfessional: true }));
    await refused(post(clinician));
    await refused(post(parentB, { authorId: parentA.accountId }));
    await refused(post(noAccount));
    await refused(as(parentA, tx => tx.update(s.communityPosts).set({ approvedAt: new Date() })));
    await refused(as(parentA, tx => tx.insert(s.moderators).values({ accountId: parentA.accountId })));
    assert.equal((await as(parentB, tx => tx.select().from(s.communityPosts))).length, 0);
});

test('model notes are written only by the server’s own job and read only by linked professionals', async () => {
    for (const who of [parentA, clinician, therapist]) {
        await refused(as(who, tx => tx.insert(s.modelNotes).values(noteOf('touch', randomUUID()))));
        await refused(as(who, tx => tx.update(s.modelNotes).set({ output: { changed: true } })));
        await refused(as(who, tx => tx.delete(s.modelNotes)));
    }
    const heads = async (who: Caller) => (await as(who, tx => tx.select().from(s.modelNotes))).map(n => n.head).sort();
    assert.deepEqual(await heads(parentA), []);
    assert.deepEqual(await heads(clinician), ['looking', 'movement', 'speech', 'touch']);
    // A note about a voice or about body points is closed as soon as the family takes back that consent
    await decide(parentA, childA, 'voice', false);
    assert.deepEqual(await heads(clinician), ['looking', 'movement', 'touch']);
    await decide(parentA, childA, 'camera', false);
    assert.deepEqual(await heads(therapist), ['touch']);
    await decide(parentA, childA, 'voice', true);
    assert.deepEqual(await heads(therapist), ['speech', 'touch']);
});

test('a typed story is in one’s own name, and from one of this child’s own story rounds or recordings', async () => {
    const storyRound = (who: Caller, childId: string) => as(who, async tx => (await tx.insert(s.gameSessions).values({
        id: randomUUID(), childId, gameKey: 'story', gameVersion: 1, mode: 'play', level: 1, levelReason: 'first', seed: 1,
        startedAt: '2026-01-01T00:00:00Z', endReason: 'finished', device: {}, recordedBy: who.accountId
    }).returning())[0].id);
    const mine = await storyRound(parentA, childA);
    await as(parentA, tx => tx.insert(s.storyTexts).values(storyOf(parentA, { sessionId: mine })));
    await as(clinician, tx => tx.insert(s.storyTexts).values(storyOf(clinician, { recordingId: soundA })));
    await refused(as(parentA, tx => tx.insert(s.storyTexts).values(storyOf(clinician))));
    await refused(as(parentA, tx => tx.insert(s.storyTexts).values(storyOf(parentA, { sessionId: roundA }))));
    await assert.rejects(as(parentA, tx => tx.insert(s.storyTexts).values(storyOf(parentA, { sessionId: mine, recordingId: soundA }))), 'one source at most');
    await assert.rejects(as(parentA, tx => tx.insert(s.storyTexts).values(storyOf(parentA, { body: '' }))));

    await decide(parentB, childB, 'care', true);
    const theirs = await storyRound(parentB, childB);
    await refused(as(parentA, tx => tx.insert(s.storyTexts).values(storyOf(parentA, { sessionId: theirs }))));
    // A recording needs the consent to voice for as long as it is used
    await decide(parentA, childA, 'voice', false);
    await refused(as(clinician, tx => tx.insert(s.storyTexts).values(storyOf(clinician, { recordingId: soundA }))));
    await decide(parentA, childA, 'voice', true);

    for (const who of [parentA, clinician]) {
        await refused(as(who, tx => tx.update(s.storyTexts).set({ body: 'Changed' })));
        await refused(as(who, tx => tx.delete(s.storyTexts)));
    }
});
