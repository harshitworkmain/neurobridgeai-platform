/**
 * The signed-in API. Every route runs as the caller inside `asCaller`, so the database rules decide
 * what exists for them. A child the caller may not see answers 404, exactly like one that does not exist.
 */
import { and, desc, eq, getTableColumns, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CAMERA_GAMES, SCALE, SETS, SPOKEN, type Spoken } from '../../src/portal/screening.ts';
import { earlier } from '../screening/earlier.ts';
import { score, SCORER, SCORER_VERSION } from '../screening/rules.ts';
import { statements } from '../screening/statements.ts';
import * as s from '../database/schema.ts';
import { DAYS_BEFORE_DELETION } from '../database/cleanup.ts';
import type { FileStore } from '../files.ts';
import { canEmail } from '../email.ts';
import { LONGEST, MOST_EVENTS } from '../../src/portal/games/engine.ts';
import { exchange, leave, relays, signal } from './calls.ts';
import { logRead, type Caller, type Transaction } from '../database/session.ts';
import { summarise, type Note } from '../models/heads.ts';
import { ADVISORY } from '../models/accuracy.ts';
import { HEADS, ownModels, pick, type Head, type Shelf } from '../models/portable.ts';

export class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

/** The model files this server holds, and whether the speech service is switched on */
export type Models = { shelf: Shelf; speech: boolean };
/** The eye model runs in the browser, so the head that reads its looks needs nothing here. */
const ready = (models: Models, head: Head) => head === 'looking' || (head === 'speech' ? models.speech : pick(models.shelf, head).length > 0);
type Context<B> = { tx: Transaction; files: FileStore; caller: Caller; childId: string; id: string; body: B; models: Models };
export type Route = {
    method: 'get' | 'post' | 'patch' | 'delete';
    path: string;
    /** Written to the audit log when someone reads a child's record */
    reads?: string;
    body?: z.ZodType;
    /** Saves something a model can read, so the notes job looks at this child soon after */
    scores?: boolean;
    run: (context: Context<any>) => Promise<unknown>;
};

const get = (path: string, reads: string | undefined, run: Route['run']): Route => ({ method: 'get', path, reads, run });
const send = <B extends z.ZodType>(method: 'post' | 'patch', path: string, body: B, run: (c: Context<z.infer<B>>) => Promise<unknown>, scores = false): Route =>
    ({ method, path, body, run, scores });

/** Measured by the camera while a game runs: body points, and where the child looked. Never a picture. */
const FROM_CAMERA = ['pose', 'gaze', 'look'];
/** The first text about the camera that speaks of following the eyes */
const EYES_TEXT = 4;
const speaksOfEyes = sql<boolean>`${s.consentDocuments.purpose} = 'camera' and ${s.consentDocuments.version} >= ${EYES_TEXT}`;
const cameraConsent = (tx: Transaction, childId: string) => tx.select({ granted: s.consents.granted, eyes: speaksOfEyes }).from(s.consents)
    .innerJoin(s.consentDocuments, eq(s.consentDocuments.id, s.consents.documentId))
    .where(and(eq(s.consents.childId, childId), eq(s.consents.purpose, 'camera'), sql`app.has_consent(${childId}, 'camera')`)).orderBy(desc(s.consents.id)).limit(1);

/** A video visit opens this long before its time, and closes this long after its end. The app shows its button by the same times. */
const CALL_EARLY = 15 * 60_000, CALL_LATE = 60 * 60_000;
const name = z.string().trim().min(1).max(100);
const purpose = z.enum(s.consentPurpose.enumValues);
const code = z.string().trim().min(6).max(20);
const rowsOf = <T>(result: unknown) => (result as { rows: T[] }).rows;
const deleteOn = sql<string | null>`${s.children.deleteRequestedAt} + make_interval(days => ${DAYS_BEFORE_DELETION})`;

const visitBody = z.strictObject({
    id: z.uuid(),
    packKey: z.literal('autism'),
    instrument: z.enum(SETS),
    answers: z.partialRecord(z.string().max(20), z.enum(SCALE)),
    /** The rounds and recordings made for this screening, beside the answers */
    parts: z.strictObject({ rounds: z.array(z.uuid()).max(10), recordings: z.array(z.uuid()).max(40) }),
    appVersion: z.string().max(40)
}).refine(b => Object.keys(b.answers).every(id => statements[b.instrument].questions.some(q => q.id === id)), { path: ['answers'], message: 'not a statement of this set' });

const gameKey = z.enum(['memory', 'day', 'bubbles', 'stars', 'listen', 'story', 'look', 'copy', 'switch', 'rhyme', 'names', 'trace', 'garden', 'mirror', 'letters', 'moves']);
const gameBody = z.strictObject({
    id: z.uuid(),
    gameKey,
    gameVersion: z.int().min(1).max(1000),
    mode: z.enum(s.gameMode.enumValues),
    level: z.int().min(1).max(5),
    levelReason: z.string().max(40),
    // Optional, because a device may still hold rounds from before these were saved
    ruleLevel: z.int().min(1).max(5).nullish(),
    levelByChance: z.boolean().nullish(),
    levelProbability: z.number().gt(0).max(1).nullish(),
    /** The trained model that proposed the level, if one did */
    levelModel: z.string().max(80).nullish(),
    seed: z.int().min(0).max(2 ** 31 - 1),
    startedAt: z.iso.datetime(),
    endReason: z.enum(s.gameEnd.enumValues),
    helped: z.boolean().nullable(),
    device: z.strictObject({
        width: z.number(), height: z.number(), pixelRatio: z.number(), touch: z.boolean(), language: z.string().max(10), frameMs: z.number().nullable(), calm: z.boolean().optional()
    }),
    events: z.array(z.strictObject({
        t: z.int().min(0).max(LONGEST), type: z.string().max(20),
        data: z.record(z.string().max(20), z.union([z.number(), z.string().max(60), z.boolean(), z.null()]))
    })).max(MOST_EVENTS).refine(list => list.every((e, i) => i === 0 || e.t >= list[i - 1].t), 'must be in order')
});

const menuBody = z.strictObject({
    id: z.uuid(),
    shown: z.array(gameKey).max(30),
    moved: z.array(gameKey).max(30),
    calm: z.boolean(),
    openedAt: z.iso.datetime(),
    chosen: gameKey.nullable(),
    chosenMode: z.enum(s.gameMode.enumValues).nullable()
}).refine(m => (m.chosen === null) === (m.chosenMode === null), 'chosen and chosenMode go together')
    .refine(m => m.chosen === null || [...m.shown, ...m.moved].includes(m.chosen), 'chosen must be on the page');

async function accountFor(tx: Transaction, theirCode: string) {
    const [found] = rowsOf<{ id: string | null }>(await tx.execute(sql`select app.account_for_code(${theirCode}) as id`));
    if (!found?.id) throw new ApiError(404, 'No account has this code');
    return found.id;
}

/** Never the author's id: families must not be able to find each other out. */
const post = (caller: Caller) => ({
    id: s.communityPosts.id, parentId: s.communityPosts.parentId, topic: s.communityPosts.topic, title: s.communityPosts.title, body: s.communityPosts.body,
    byProfessional: s.communityPosts.byProfessional, createdAt: s.communityPosts.createdAt, approved: sql<boolean>`${s.communityPosts.approvedAt} is not null`,
    mine: sql<boolean>`${s.communityPosts.authorId} = ${caller.accountId}`
});
async function addPost(tx: Transaction, caller: Caller, values: Pick<typeof s.communityPosts.$inferInsert, 'topic' | 'title' | 'body' | 'parentId'>) {
    const [row] = await tx.insert(s.communityPosts).values({ ...values, authorId: caller.accountId, byProfessional: sql`app.is_professional()` }).returning({ id: s.communityPosts.id });
    return row;
}
async function mustModerate(tx: Transaction) {
    const [found] = rowsOf<{ yes: boolean }>(await tx.execute(sql`select app.is_moderator() as yes`));
    if (!found.yes) throw new ApiError(403, 'You are not allowed to do this');
}

export const routes: Route[] = [
    // ---------- The signed-in person ----------
    get('/me', undefined, async ({ tx, caller }) => {
        const [account] = await tx.select().from(s.accounts).where(eq(s.accounts.id, caller.accountId));
        if (!account) return { account: null, roles: [], moderator: false, needsSecondStep: false, canEmail: false };
        if (account.disabledAt) throw new ApiError(403, 'This account is switched off');
        const roles = await tx.select({ clinicId: s.clinicMembers.clinicId, clinicName: s.clinics.name, role: s.clinicMembers.role }).from(s.clinicMembers)
            .innerJoin(s.clinics, eq(s.clinics.id, s.clinicMembers.clinicId))
            .where(and(eq(s.clinicMembers.accountId, caller.accountId), isNull(s.clinicMembers.endedAt)));
        const moderator = (await tx.select().from(s.moderators).where(and(eq(s.moderators.accountId, caller.accountId), isNull(s.moderators.endedAt)))).length > 0;
        // Clinic staff see no records until they finish the second sign-in step
        return { account, roles, moderator, canEmail: canEmail(), needsSecondStep: (roles.length > 0 || moderator || account.requiresSecondStep) && caller.aal !== 'aal2' };
    }),
    send('post', '/me', z.strictObject({ displayName: name, locale: z.enum(['en', 'hi']).default('en') }), async ({ tx, caller, body }) => {
        await tx.insert(s.accounts).values({ id: caller.accountId, ...body });
        return { id: caller.accountId };
    }),

    send('patch', '/me', z.strictObject({ displayName: name.optional(), locale: z.enum(['en', 'hi']).optional(), requiresSecondStep: z.literal(true).optional(), emailReminders: z.boolean().optional() })
        .refine(b => Object.keys(b).length > 0, 'Nothing to change'), async ({ tx, caller, body }) => {
        if (body.requiresSecondStep && caller.aal !== 'aal2') throw new ApiError(403, 'Finish the second step first');
        await tx.update(s.accounts).set(body).where(eq(s.accounts.id, caller.accountId));
        return { ok: true };
    }),
    /** Shows who a code belongs to, so a parent can check before giving access */
    send('post', '/find-practitioner', z.strictObject({ code }), async ({ tx, body }) =>
        rowsOf<{ account_id: string; name: string; clinic_id: string; clinic_name: string; role: string; registration_number: string | null }>(
            await tx.execute(sql`select * from app.find_practitioner(${body.code})`)
        ).map(r => ({
            accountId: r.account_id, name: r.name, clinicId: r.clinic_id, clinicName: r.clinic_name,
            role: r.role, registrationNumber: r.registration_number
        }))),

    // ---------- Children ----------
    get('/children', undefined, ({ tx }) => tx
        .select({ id: s.children.id, name: s.childIdentities.name, birthMonth: s.children.birthMonth, mine: sql<boolean>`app.is_guardian(${s.children.id})`, deleteOn })
        .from(s.children).innerJoin(s.childIdentities, eq(s.childIdentities.childId, s.children.id))
        .where(isNull(s.children.archivedAt))),
    send('post', '/children', z.strictObject({
        name, // A day ahead, because the family's day can start before the server's. The form has the same first day.
        birthDate: z.iso.date().refine(d => d >= '2000-01-01' && d <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), 'must be a child\'s, and not in the future'),
        homeLanguages: z.array(z.string().regex(/^[a-z]{2,3}$/)).max(10), relationship: z.string().trim().min(1).max(50)
    }), async ({ tx, body }) => {
        const languages = sql.param(body.homeLanguages, { mapToDriverValue: (v: string[]) => `{${v.join(',')}}` });
        const result = await tx.execute(
            sql`select app.create_child(${body.name}, ${body.birthDate}::date, ${languages}::text[], ${body.relationship}) as id`);
        return rowsOf<{ id: string }>(result)[0];
    }),
    get('/children/:childId', 'child profile', async ({ tx, caller, childId }) => {
        const [child] = await tx.select({ id: s.children.id, birthMonth: s.children.birthMonth, homeLanguages: s.children.homeLanguages, deleteOn }).from(s.children).where(eq(s.children.id, childId));
        const [identity] = await tx.select().from(s.childIdentities).where(eq(s.childIdentities.childId, childId));
        const packs = await tx.select({ key: s.conditionPacks.key, name: s.conditionPacks.name }).from(s.childPacks)
            .innerJoin(s.conditionPacks, eq(s.conditionPacks.key, s.childPacks.packKey))
            .where(and(eq(s.childPacks.childId, childId), isNull(s.childPacks.endedAt)));
        const diagnoses = await tx.select().from(s.diagnoses).where(eq(s.diagnoses.childId, childId));
        const guardians = await tx.select({ accountId: s.guardians.accountId, name: s.accounts.displayName, relationship: s.guardians.relationship })
            .from(s.guardians).innerJoin(s.accounts, eq(s.accounts.id, s.guardians.accountId))
            .where(and(eq(s.guardians.childId, childId), isNull(s.guardians.endedAt)));
        const checks = await tx.select({ guardianId: s.guardianChecks.guardianId, at: s.guardianChecks.createdAt, clinicName: s.clinics.name }).from(s.guardianChecks)
            .innerJoin(s.clinics, eq(s.clinics.id, s.guardianChecks.clinicId)).where(eq(s.guardianChecks.childId, childId)).orderBy(desc(s.guardianChecks.createdAt));
        const checked = (accountId: string) => { const c = checks.find(x => x.guardianId === accountId); return c ? { at: c.at, clinicName: c.clinicName } : null; };
        return { ...child, name: identity.name, packs, diagnoses, guardians: guardians.map(g => ({ ...g, checked: checked(g.accountId) })), mine: guardians.some(g => g.accountId === caller.accountId) };
    }),
    send('patch', '/children/:childId', z.strictObject({ name }), async ({ tx, childId, body }) => {
        const rows = await tx.update(s.childIdentities).set({ name: body.name, updatedAt: new Date() })
            .where(eq(s.childIdentities.childId, childId)).returning();
        if (!rows.length) throw new ApiError(403, 'Only a guardian can change this');
        return { ok: true };
    }),
    send('post', '/children/:childId/guardians', z.strictObject({ code, relationship: z.string().trim().min(1).max(50) }),
        async ({ tx, childId, body }) => {
            await tx.insert(s.guardians).values({ childId, accountId: await accountFor(tx, body.code), relationship: body.relationship });
            return { ok: true };
        }),
    /** Clinic staff looked at a guardian's ID in person. Only the kind of document is kept. */
    send('post', '/children/:childId/guardian-checks', z.strictObject({ guardianId: z.uuid(), document: z.enum(s.idDocument.enumValues) }), async ({ tx, caller, childId, body }) => {
        const [link] = await tx.select({ clinicId: s.careLinks.clinicId }).from(s.careLinks)
            .where(and(eq(s.careLinks.childId, childId), eq(s.careLinks.accountId, caller.accountId), isNull(s.careLinks.endedAt)));
        if (!link) throw new ApiError(403, 'Only a linked professional can do this');
        await tx.insert(s.guardianChecks).values({ childId, clinicId: link.clinicId, checkedBy: caller.accountId, ...body });
        return { ok: true };
    }),
    // Nothing is deleted here. A daily job does it once the waiting time is over (server/database/cleanup.ts).
    send('post', '/children/:childId/deletion', z.strictObject({}), async ({ tx, childId }) => {
        const rows = await tx.update(s.children).set({ deleteRequestedAt: sql`now()` }).where(eq(s.children.id, childId)).returning();
        if (!rows.length) throw new ApiError(403, 'Only a guardian can delete this');
        return { ok: true };
    }),
    {
        method: 'delete', path: '/children/:childId/deletion', run: async ({ tx, childId }) => {
            const rows = await tx.update(s.children).set({ deleteRequestedAt: null }).where(eq(s.children.id, childId)).returning();
            if (!rows.length) throw new ApiError(403, 'Only a guardian can change this');
            return { ok: true };
        }
    },
    get('/packs', undefined, ({ tx }) => tx.select().from(s.conditionPacks)),
    send('post', '/children/:childId/packs', z.strictObject({ packKey: z.string().max(40) }), async ({ tx, caller, childId, body }) => {
        await tx.insert(s.childPacks).values({ childId, packKey: body.packKey, addedBy: caller.accountId });
        return { ok: true };
    }),
    send('post', '/children/:childId/diagnoses', z.strictObject({
        codeSystem: z.string().max(40), code: z.string().max(40), label: z.string().max(200), diagnosedOn: z.iso.date().nullable()
    }), async ({ tx, caller, childId, body }) => {
        const [row] = await tx.insert(s.diagnoses).values({ childId, recordedBy: caller.accountId, ...body }).returning({ id: s.diagnoses.id });
        return row;
    }),

    // ---------- Consent and sharing ----------
    get('/consent-documents', undefined, ({ tx }) => tx.select().from(s.consentDocuments)),
    get('/children/:childId/consents', 'consents', ({ tx, childId }) =>
        tx.select({ ...getTableColumns(s.consents), eyes: speaksOfEyes }).from(s.consents).innerJoin(s.consentDocuments, eq(s.consentDocuments.id, s.consents.documentId))
            .where(eq(s.consents.childId, childId)).orderBy(desc(s.consents.id))),
    send('post', '/children/:childId/consents', z.strictObject({ purpose, documentId: z.uuid(), granted: z.boolean() }),
        async ({ tx, caller, childId, body }) => {
            await tx.insert(s.consents).values({ childId, givenBy: caller.accountId, ...body });
            return { ok: true };
        }),
    get('/children/:childId/care-links', 'care team', ({ tx, childId }) => tx
        .select({ id: s.careLinks.id, accountId: s.careLinks.accountId, name: s.accounts.displayName, clinicName: s.clinics.name, since: s.careLinks.createdAt })
        .from(s.careLinks).innerJoin(s.accounts, eq(s.accounts.id, s.careLinks.accountId))
        .innerJoin(s.clinics, eq(s.clinics.id, s.careLinks.clinicId))
        .where(and(eq(s.careLinks.childId, childId), isNull(s.careLinks.endedAt)))),
    send('post', '/children/:childId/care-links', z.strictObject({ clinicId: z.uuid(), accountId: z.uuid() }),
        async ({ tx, caller, childId, body }) => {
            const [row] = await tx.insert(s.careLinks).values({ childId, grantedBy: caller.accountId, ...body }).returning({ id: s.careLinks.id });
            return row;
        }),
    {
        method: 'delete', path: '/children/:childId/care-links/:id', run: async ({ tx, childId, id }) => {
            const rows = await tx.update(s.careLinks).set({ endedAt: new Date() })
                .where(and(eq(s.careLinks.id, id), eq(s.careLinks.childId, childId), isNull(s.careLinks.endedAt))).returning();
            if (!rows.length) throw new ApiError(404, 'Not found');
            return { ok: true };
        }
    },
    // Not logged itself: only guardians get rows, and looking at the log would fill it
    get('/children/:childId/access-log', undefined, ({ tx, caller, childId }) => tx
        .select({ at: s.auditLog.at, action: s.auditLog.action, entity: s.auditLog.entity, by: s.accounts.displayName })
        .from(s.auditLog).leftJoin(s.accounts, eq(s.accounts.id, s.auditLog.actorId))
        // The reader's own page views would bury everyone else's
        .where(and(eq(s.auditLog.childId, childId), or(ne(s.auditLog.action, 'read'), ne(s.auditLog.actorId, caller.accountId)))).orderBy(desc(s.auditLog.id)).limit(200)),

    // ---------- Assessments ----------
    /** Every set of questions a saved result may belong to, by its key. None has been tested. */
    get('/instruments', undefined, async () => ({ validated: false, sets: { ...statements, [earlier.key]: earlier } })),
    get('/children/:childId/assessments', 'assessments', async ({ tx, childId }) => {
        const results = await tx.select({
            id: s.assessments.id, resultId: s.assessmentResults.id, createdAt: s.assessments.createdAt, packKey: s.assessments.packKey,
            instrument: s.assessments.instrument, instrumentVersion: s.assessments.instrumentVersion, answers: s.assessments.answers, parts: s.assessments.parts, answeredBy: s.accounts.displayName,
            scorer: s.assessmentResults.scorer, scorerVersion: s.assessmentResults.scorerVersion, advice: s.assessmentResults.advice, concernShare: s.assessmentResults.concernShare,
            areas: sql<Record<string, { points: number; most: number; answered: number; asked: number; concern: 'much' | 'some' | 'none' }> | null>`${s.assessmentResults.detail} -> 'areas'`
        }).from(s.assessments).innerJoin(s.assessmentResults, eq(s.assessmentResults.assessmentId, s.assessments.id))
            .leftJoin(s.accounts, eq(s.accounts.id, s.assessments.recordedBy))
            .where(eq(s.assessments.childId, childId)).orderBy(desc(s.assessments.createdAt)).limit(200);
        const reviews = await tx.select({ id: s.resultReviews.id, resultId: s.resultReviews.resultId, verdict: s.resultReviews.verdict, note: s.resultReviews.note, at: s.resultReviews.createdAt, by: s.accounts.displayName })
            .from(s.resultReviews).leftJoin(s.accounts, eq(s.accounts.id, s.resultReviews.reviewedBy)).where(eq(s.resultReviews.childId, childId)).orderBy(desc(s.resultReviews.id));
        return results.map(r => ({ ...r, reviews: reviews.filter(v => v.resultId === r.resultId) }));
    }),
    /** A professional signs off a result. The result itself never changes. */
    send('post', '/children/:childId/results/:id/reviews', z.strictObject({ verdict: z.enum(s.reviewVerdict.enumValues), note: z.string().trim().max(2000) }),
        async ({ tx, caller, childId, id, body }) => {
            await tx.insert(s.resultReviews).values({ childId, resultId: id, reviewedBy: caller.accountId, ...body });
            return { ok: true };
        }),

    /** What happened when, newest first. Free text stays on its own page. */
    get('/children/:childId/timeline', 'timeline', async ({ tx, childId }) => rowsOf<{ at: string; kind: string; text: string; n: number | null; total: number | null }>(await tx.execute(sql`
        select at, kind, text, n, total from (
            select created_at as at, 'answers' as kind, advice as text, null::int as n, null::int as total from app.assessment_results where child_id = ${childId}
            union all select created_at, 'review', verdict::text, null, null from app.result_reviews where child_id = ${childId}
            union all select created_at, 'diagnosis', label, null, null from app.diagnoses where child_id = ${childId}
            union all select created_at, 'goal', title, null, null from app.goals where child_id = ${childId}
            union all select ended_at, 'goal_' || end_reason, title, null, null from app.goals where child_id = ${childId} and ended_at is not null
            union all select starts_at, 'visit', place::text, null, null from app.appointments where child_id = ${childId} and cancelled_at is null and starts_at < now()
            union all select max(created_at), 'measure', game_key, count(*)::int, null from app.game_sessions
                where child_id = ${childId} and mode = 'measure' and end_reason = 'finished' group by game_key, created_at::date
            union all select max(m.created_at), 'speech', t.title, count(*) filter (where m.mark = 'right')::int, count(*)::int
                from (select distinct on (recording_id) recording_id, mark, created_at from app.speech_marks where child_id = ${childId} order by recording_id, id desc) m
                join app.speech_recordings r on r.id = m.recording_id join app.speech_targets t on t.id = r.target_id
                where m.mark <> 'unclear' group by t.id, t.title, m.created_at::date
        ) x order by at desc limit 300`)).map(r => ({ ...r, at: new Date(r.at) }))),
    send('post', '/children/:childId/assessments', visitBody, async ({ tx, caller, childId, body }) => {
        const set = statements[body.instrument];
        // Only what this child really has. Recordings can be seen here only while the family agrees to them.
        const { rounds, recordings } = body.parts;
        const parts = {
            rounds: rounds.length ? (await tx.select({ id: s.gameSessions.id }).from(s.gameSessions)
                .where(and(inArray(s.gameSessions.id, rounds), eq(s.gameSessions.childId, childId), eq(s.gameSessions.mode, 'measure'), inArray(s.gameSessions.gameKey, [...CAMERA_GAMES])))).map(r => r.id) : [],
            recordings: recordings.length ? (await tx.select({ id: s.speechRecordings.id }).from(s.speechRecordings).innerJoin(s.speechTargets, eq(s.speechTargets.id, s.speechRecordings.targetId))
                .where(and(inArray(s.speechRecordings.id, recordings), eq(s.speechRecordings.childId, childId), eq(s.speechTargets.screening, true)))).map(r => r.id) : []
        };
        const added = await tx.insert(s.assessments).values({
            id: body.id, childId, packKey: body.packKey, instrument: set.key, instrumentVersion: set.version,
            answers: body.answers, parts, appVersion: body.appVersion, recordedBy: caller.accountId
        }).onConflictDoNothing().returning({ id: s.assessments.id });

        const same = and(eq(s.assessmentResults.assessmentId, body.id), eq(s.assessmentResults.childId, childId));
        if (!added.length) { // sent twice: answer with what was saved the first time
            const [saved] = await tx.select().from(s.assessmentResults).where(same);
            if (!saved) throw new ApiError(409, 'This visit id is already used');
            return saved;
        }
        const [result] = await tx.insert(s.assessmentResults).values({
            assessmentId: body.id, childId, scorer: SCORER, scorerVersion: SCORER_VERSION, ...score(set, body.answers)
        }).returning();
        return result;
    }),

    // ---------- Games ----------
    get('/children/:childId/games', 'games', ({ tx, childId }) => tx.select().from(s.gameSessions)
        .where(eq(s.gameSessions.childId, childId)).orderBy(desc(s.gameSessions.createdAt)).limit(200)),
    get('/children/:childId/games/:id', 'games', async ({ tx, childId, id }) => {
        const [session] = await tx.select().from(s.gameSessions).where(and(eq(s.gameSessions.id, id), eq(s.gameSessions.childId, childId)));
        if (!session) throw new ApiError(404, 'Not found');
        const events = await tx.select({ t: s.gameEvents.t, type: s.gameEvents.type, data: s.gameEvents.data }).from(s.gameEvents)
            .where(eq(s.gameEvents.sessionId, id)).orderBy(s.gameEvents.n);
        return { ...session, events };
    }),
    send('post', '/children/:childId/games', gameBody, async ({ tx, caller, childId, body }) => {
        const { events: all, ...session } = body;
        // Body points and looks from the camera are measurements of the child, so they are kept only with the family's consent to the
        // camera, and looks only if the text they agreed to spoke of the eyes
        const [camera] = all.some(e => FROM_CAMERA.includes(e.type)) ? await cameraConsent(tx, childId) : [];
        const events = all.filter(e => !FROM_CAMERA.includes(e.type) || (e.type === 'pose' ? camera?.granted : camera?.granted && camera.eyes));
        const added = await tx.insert(s.gameSessions).values({ ...session, childId, recordedBy: caller.accountId })
            .onConflictDoNothing().returning({ id: s.gameSessions.id });
        // Sent twice after a lost connection: the first copy is already complete
        if (added.length && events.length) await tx.insert(s.gameEvents).values(events.map((e, n) => ({ ...e, n, sessionId: body.id, childId })));
        return { saved: added.length > 0 };
    }, true),
    // Sent when the page opens and again with the choice. Only the first choice counts.
    send('post', '/children/:childId/game-menus', menuBody, async ({ tx, caller, childId, body }) => {
        const m = s.gameMenus;
        const added = await tx.insert(m).values({ ...body, childId, recordedBy: caller.accountId }).onConflictDoNothing().returning({ id: m.id });
        if (!added.length && body.chosen) await tx.update(m).set({ chosen: body.chosen, chosenMode: body.chosenMode }).where(and(eq(m.id, body.id), eq(m.childId, childId), isNull(m.chosen)));
        return { saved: true };
    }),

    // ---------- Speech ----------
    get('/children/:childId/speech', 'speech therapy', async ({ tx, childId }) => {
        const [history] = await tx.select().from(s.speechHistories).where(eq(s.speechHistories.childId, childId)).orderBy(desc(s.speechHistories.id)).limit(1);
        const targets = await tx.select().from(s.speechTargets).where(eq(s.speechTargets.childId, childId)).orderBy(desc(s.speechTargets.createdAt));
        const recordings = await tx.select().from(s.speechRecordings)
            .where(and(eq(s.speechRecordings.childId, childId), isNull(s.speechRecordings.deletedAt))).orderBy(desc(s.speechRecordings.createdAt)).limit(300);
        const marks = await tx.select().from(s.speechMarks).where(eq(s.speechMarks.childId, childId)).orderBy(s.speechMarks.id);
        const latest = new Map(marks.map(m => [m.recordingId, { mark: m.mark, note: m.note, at: m.createdAt }]));
        // The database shows these notes to linked professionals only, so a family gets none
        const n = s.modelNotes;
        const notes = await tx.select({ sourceId: n.sourceId, output: n.output }).from(n).where(and(eq(n.childId, childId), eq(n.head, 'speech'), eq(n.state, 'done')));
        const hints = new Map(notes.map(x => [x.sourceId, [...(x.output as { flagged: { word: string; sound: string; chance: number }[] }).flagged]
            .sort((a, b) => b.chance - a.chance).map(({ word, sound }) => ({ word, sound }))]));
        return { history: history ?? null, targets, recordings: recordings.map(r => ({ ...r, mark: latest.get(r.id) ?? null, listenFirst: hints.get(r.id) ?? null })) };
    }),
    send('post', '/children/:childId/speech/history', z.strictObject({ hearing: z.enum(s.hearingTest.enumValues), concerns: z.string().trim().max(2000) }),
        async ({ tx, caller, childId, body }) => {
            await tx.insert(s.speechHistories).values({ childId, recordedBy: caller.accountId, ...body });
            return { ok: true };
        }),
    send('post', '/children/:childId/speech/targets', z.strictObject({
        title: name, stage: z.enum(s.speechStage.enumValues), kind: z.enum(s.speechKind.enumValues), language: z.string().regex(/^[a-z]{2,3}$/),
        items: z.array(z.string().trim().min(1).max(300)).min(1).max(40)
    }), async ({ tx, caller, childId, body }) => {
        const [row] = await tx.insert(s.speechTargets).values({ childId, createdBy: caller.accountId, ...body }).returning({ id: s.speechTargets.id });
        return row;
    }),
    /** The pictures a child names in the screening. The family may open this one list itself, and there is one for each language. */
    send('post', '/children/:childId/speech/screening', z.strictObject({ language: z.enum(Object.keys(SPOKEN) as [Spoken, ...Spoken[]]) }), async ({ tx, caller, childId, body }) => {
        const l = s.speechTargets;
        await tx.insert(l).values({ childId, createdBy: caller.accountId, title: 'Screening pictures', stage: 'assess', kind: 'word', screening: true, language: body.language, items: SPOKEN[body.language] }).onConflictDoNothing();
        // The database's clock dates the recordings, so the app counts from this moment and not from its own
        const [list] = await tx.select({ id: l.id, at: sql<string>`now()` }).from(l).where(and(eq(l.childId, childId), eq(l.screening, true), eq(l.language, body.language), isNull(l.endedAt)));
        return { id: list.id, at: new Date(list.at) };
    }),
    {
        method: 'delete', path: '/children/:childId/speech/targets/:id', run: async ({ tx, childId, id }) => {
            const rows = await tx.update(s.speechTargets).set({ endedAt: new Date() })
                .where(and(eq(s.speechTargets.id, id), eq(s.speechTargets.childId, childId), isNull(s.speechTargets.endedAt))).returning();
            if (!rows.length) throw new ApiError(403, 'Only a linked professional can end this');
            return { ok: true };
        }
    },
    send('post', '/children/:childId/speech/recordings', z.strictObject({
        id: z.uuid(), targetId: z.uuid(), item: z.string().max(300), mimeType: z.enum(['audio/webm', 'audio/ogg', 'audio/mp4']),
        durationMs: z.int().min(100).max(120_000), helped: z.boolean(), sound: z.base64().min(100).max(3_500_000)
    }), async ({ tx, files, caller, childId, body }) => {
        const { sound, ...recording } = body;
        const added = await tx.insert(s.speechRecordings).values({ ...recording, childId, recordedBy: caller.accountId })
            .onConflictDoNothing().returning({ id: s.speechRecordings.id });
        // Last, so a failed upload also undoes the row
        if (added.length) await files.put(`${childId}/${body.id}`, Buffer.from(sound, 'base64'), body.mimeType);
        return { saved: added.length > 0 };
    }, true),
    get('/children/:childId/speech/recordings/:id', 'a voice recording', async ({ tx, files, childId, id }) => {
        const [found] = await tx.select().from(s.speechRecordings)
            .where(and(eq(s.speechRecordings.id, id), eq(s.speechRecordings.childId, childId), isNull(s.speechRecordings.deletedAt)));
        const sound = found && await files.get(`${childId}/${id}`);
        if (!sound) throw new ApiError(404, 'Not found');
        return { mimeType: found.mimeType, sound: sound.toString('base64') };
    }),
    {
        method: 'delete', path: '/children/:childId/speech/recordings/:id', run: async ({ tx, files, childId, id }) => {
            const rows = await tx.update(s.speechRecordings).set({ deletedAt: new Date() })
                .where(and(eq(s.speechRecordings.id, id), eq(s.speechRecordings.childId, childId), isNull(s.speechRecordings.deletedAt))).returning();
            if (!rows.length) throw new ApiError(403, 'Only a guardian can delete this');
            await files.remove(`${childId}/${id}`);
            return { ok: true };
        }
    },
    send('post', '/children/:childId/speech/recordings/:id/marks', z.strictObject({ mark: z.enum(s.speechMark.enumValues), note: z.string().trim().max(1000) }),
        async ({ tx, caller, childId, id, body }) => {
            await tx.insert(s.speechMarks).values({ childId, recordingId: id, markedBy: caller.accountId, ...body });
            return { ok: true };
        }),

    // ---------- Stories and model notes ----------
    get('/children/:childId/stories', 'stories', ({ tx, childId }) => tx.select().from(s.storyTexts)
        .where(eq(s.storyTexts.childId, childId)).orderBy(desc(s.storyTexts.createdAt)).limit(100)),
    send('post', '/children/:childId/stories', z.strictObject({
        id: z.uuid(), sessionId: z.uuid().nullable(), recordingId: z.uuid().nullable(), language: z.string().regex(/^[a-z]{2,3}$/), body: z.string().trim().min(1).max(6000)
    }).refine(b => !(b.sessionId && b.recordingId), 'a story comes from a round or from a recording, not both'), async ({ tx, caller, childId, body }) => {
        const added = await tx.insert(s.storyTexts).values({ ...body, childId, typedBy: caller.accountId }).onConflictDoNothing().returning({ id: s.storyTexts.id });
        return { saved: added.length > 0 };
    }, true),
    // For the child's professionals only. The database gives a parent no notes, so the answer says why instead of showing an empty page.
    get('/children/:childId/model-notes', 'model notes', async ({ tx, childId, models }) => {
        const [linked] = rowsOf<{ ok: boolean }>(await tx.execute(sql`select app.is_linked(${childId}) as ok`));
        if (!linked.ok) throw new ApiError(403, 'Only a linked professional can see this');
        const n = s.modelNotes;
        const rows = await tx.select({ id: n.id, head: n.head, sourceId: n.sourceId, model: n.model, state: n.state, output: n.output, happenedAt: n.happenedAt })
            .from(n).where(eq(n.childId, childId)).orderBy(desc(n.happenedAt)).limit(600);
        const { heads, overall } = summarise(rows.map(r => ({ ...r, happenedAt: r.happenedAt.toISOString() })) as Note[]);
        return {
            overall,
            heads: heads.map(h => ({
                ...h,
                ready: ready(models, h.head),
                models: pick(models.shelf, h.head).map(m => ({ variant: m.variant, trainedOn: m.trained_on, scores: m.scores ?? null })),
                notes: rows.filter(r => r.head === h.head).slice(0, 20)
            }))
        };
    }),
    // Which models this server can run. Says nothing about any child.
    get('/models', undefined, async ({ models }) => ({
        heads: HEADS.map(head => ({ head, advisory: ADVISORY.includes(head), ready: ready(models, head) })),
        refused: models.shelf.refused.length,
        // Models that learned from play on this platform. They hold only numbers and are used in the app, where the games' own rules are.
        own: ownModels(models.shelf)
    })),

    // ---------- Therapy plan ----------
    get('/children/:childId/plan', 'therapy plan', async ({ tx, childId }) => ({
        goals: await tx.select({ ...getTableColumns(s.goals), byFamily: sql<boolean>`app.made_by_family(${s.goals.childId}, ${s.goals.createdBy})` }).from(s.goals).where(eq(s.goals.childId, childId)).orderBy(desc(s.goals.createdAt)),
        activities: await tx.select().from(s.activities).where(eq(s.activities.childId, childId)).orderBy(s.activities.createdAt),
        logs: await tx.select().from(s.activityLogs).where(eq(s.activityLogs.childId, childId)).orderBy(desc(s.activityLogs.doneOn), desc(s.activityLogs.createdAt)).limit(500)
    })),
    send('post', '/children/:childId/goals', z.strictObject({ title: z.string().trim().min(1).max(200), detail: z.string().trim().max(2000) }),
        async ({ tx, caller, childId, body }) => {
            const [row] = await tx.insert(s.goals).values({ childId, createdBy: caller.accountId, ...body }).returning({ id: s.goals.id });
            return row;
        }),
    send('post', '/children/:childId/goals/:id/end', z.strictObject({ reason: z.enum(s.goalEnd.enumValues) }), async ({ tx, childId, id, body }) => {
        const endedAt = new Date();
        const rows = await tx.update(s.goals).set({ endedAt, endReason: body.reason })
            .where(and(eq(s.goals.id, id), eq(s.goals.childId, childId), isNull(s.goals.endedAt))).returning();
        if (!rows.length) throw new ApiError(403, 'Only a linked professional can end this, or the family that added it');
        await tx.update(s.activities).set({ endedAt }).where(and(eq(s.activities.goalId, id), isNull(s.activities.endedAt)));
        return { ok: true };
    }),
    send('post', '/children/:childId/activities', z.strictObject({ goalId: z.uuid(), title: z.string().trim().min(1).max(300), timesAWeek: z.int().min(1).max(21) }),
        async ({ tx, caller, childId, body }) => {
            const [row] = await tx.insert(s.activities).values({ childId, createdBy: caller.accountId, ...body }).returning({ id: s.activities.id });
            return row;
        }),
    {
        method: 'delete', path: '/children/:childId/activities/:id', run: async ({ tx, childId, id }) => {
            const rows = await tx.update(s.activities).set({ endedAt: new Date() })
                .where(and(eq(s.activities.id, id), eq(s.activities.childId, childId), isNull(s.activities.endedAt))).returning();
            if (!rows.length) throw new ApiError(403, 'Only a linked professional can end this, or the family that added it');
            return { ok: true };
        }
    },
    send('post', '/children/:childId/activity-logs', z.strictObject({
        id: z.uuid(), activityId: z.uuid(), doneOn: z.iso.date(), feeling: z.enum(s.activityFeeling.enumValues), note: z.string().trim().max(1000)
    }), async ({ tx, caller, childId, body }) => {
        const added = await tx.insert(s.activityLogs).values({ childId, loggedBy: caller.accountId, ...body }).onConflictDoNothing().returning({ id: s.activityLogs.id });
        return { saved: added.length > 0 };
    }),

    // ---------- Appointments ----------
    /** The signed-in person's own coming visits, for the first page */
    get('/appointments', undefined, ({ tx, caller }) => tx
        .select({ id: s.appointments.id, childId: s.appointments.childId, childName: s.childIdentities.name, startsAt: s.appointments.startsAt, minutes: s.appointments.minutes, place: s.appointments.place })
        .from(s.appointments).innerJoin(s.childIdentities, eq(s.childIdentities.childId, s.appointments.childId))
        .where(and(isNull(s.appointments.cancelledAt), sql`${s.appointments.startsAt} > now() - interval '2 hours'`,
            or(eq(s.appointments.accountId, caller.accountId), sql`app.is_guardian(${s.appointments.childId})`)))
        .orderBy(s.appointments.startsAt).limit(50)),
    get('/children/:childId/appointments', 'appointments', async ({ tx, childId }) => {
        const list = await tx.select({
            id: s.appointments.id, startsAt: s.appointments.startsAt, minutes: s.appointments.minutes, place: s.appointments.place,
            cancelledAt: s.appointments.cancelledAt, accountId: s.appointments.accountId, withName: s.accounts.displayName
        }).from(s.appointments).leftJoin(s.accounts, eq(s.accounts.id, s.appointments.accountId))
            .where(eq(s.appointments.childId, childId)).orderBy(desc(s.appointments.startsAt)).limit(200);
        const notes = await tx.select({
            id: s.visitNotes.id, appointmentId: s.visitNotes.appointmentId, body: s.visitNotes.body, forFamily: s.visitNotes.forFamily, createdAt: s.visitNotes.createdAt, by: s.accounts.displayName
        }).from(s.visitNotes).leftJoin(s.accounts, eq(s.accounts.id, s.visitNotes.writtenBy)).where(eq(s.visitNotes.childId, childId)).orderBy(s.visitNotes.id);
        return list.map(a => ({ ...a, notes: notes.filter(n => n.appointmentId === a.id) }));
    }),
    send('post', '/children/:childId/appointments', z.strictObject({
        accountId: z.uuid(), startsAt: z.iso.datetime().refine(d => new Date(d) > new Date(), 'must be in the future'),
        minutes: z.int().min(5).max(240), place: z.enum(s.appointmentPlace.enumValues)
    }), async ({ tx, caller, childId, body }) => {
        const [row] = await tx.insert(s.appointments).values({ childId, createdBy: caller.accountId, ...body, startsAt: new Date(body.startsAt) }).returning({ id: s.appointments.id });
        return row;
    }),
    {
        method: 'delete', path: '/children/:childId/appointments/:id', run: async ({ tx, childId, id }) => {
            const rows = await tx.update(s.appointments).set({ cancelledAt: new Date() })
                .where(and(eq(s.appointments.id, id), eq(s.appointments.childId, childId), isNull(s.appointments.cancelledAt))).returning();
            if (!rows.length) throw new ApiError(404, 'Not found');
            return { ok: true };
        }
    },
    /** Both sides of a video visit call this every second or so. See calls.ts. */
    send('post', '/children/:childId/appointments/:id/call', z.strictObject({
        peer: z.uuid(), received: z.int().min(-1), to: z.uuid().nullable(), signals: z.array(signal).max(50), leave: z.boolean().optional()
    }), async ({ tx, caller, childId, id, body }) => {
        const [visit] = await tx.select().from(s.appointments).where(and(eq(s.appointments.id, id), eq(s.appointments.childId, childId), eq(s.appointments.place, 'video'), isNull(s.appointments.cancelledAt)));
        if (!visit) throw new ApiError(404, 'Not found');
        const [{ family }] = rowsOf<{ family: boolean }>(await tx.execute(sql`select app.is_guardian(${childId}) as family`));
        // Another professional who follows the child may see the visit, but not walk into it
        if (!family && visit.accountId !== caller.accountId) throw new ApiError(403, 'This visit is not yours');
        const side = visit.accountId === caller.accountId ? 'professional' : 'family';
        if (body.leave) { leave(id, side, body.peer); return { left: true }; }
        const start = visit.startsAt.getTime();
        if (Date.now() < start - CALL_EARLY || Date.now() > start + visit.minutes * 60_000 + CALL_LATE) throw new ApiError(409, 'The call is open only around the time of the visit');
        return { side, ...exchange(id, side, body.peer, body.received, body.signals, body.to), ...(body.received < 0 && { relays: relays() }) };
    }),
    send('post', '/children/:childId/appointments/:id/notes', z.strictObject({ body: z.string().trim().min(1).max(5000), forFamily: z.boolean() }),
        async ({ tx, caller, childId, id, body }) => {
            await tx.insert(s.visitNotes).values({ childId, appointmentId: id, writtenBy: caller.accountId, ...body });
            return { ok: true };
        }),
    /**
     * The professional's patients, the ones who need something first. `attention` says something about the answers, so for a child who has it
     * this counts as a visit to the record. The rest is counts and dates. A result that somebody signed off no longer asks for attention.
     */
    get('/worklist', undefined, async ({ tx, caller }) => {
        const rows = rowsOf<{ childId: string; attention: 'urgent' | 'more' | null }>(await tx.execute(sql`
            with last as (
                select r.child_id, r.id, r.advice, r.concern_share as share, row_number() over w as n,
                    -- Another set of questions gives other shares, so only the same set can be compared
                    case when lead(a.instrument || a.instrument_version) over w = a.instrument || a.instrument_version then lead(r.concern_share) over w end as before
                from app.assessment_results r join app.assessments a on a.id = r.assessment_id
                where r.advice <> 'incomplete' window w as (partition by r.child_id order by r.created_at desc)
            )
            select c.id as "childId", i.name,
                (select count(*)::int from app.speech_recordings r where r.child_id = c.id and r.deleted_at is null
                    and not exists (select 1 from app.speech_marks m where m.recording_id = r.id)) as "toReview",
                (select max(a.created_at) from app.assessments a where a.child_id = c.id) as "lastAnswers",
                (select max(l.done_on)::text from app.activity_logs l where l.child_id = c.id) as "lastPractice",
                open.id is not null as "toSign",
                case when open.advice = 'urgent' then 'urgent' when open.share > open.before then 'more' end as attention,
                exists (select 1 from app.activities a where a.child_id = c.id and a.ended_at is null and a.created_at < now() - interval '14 days')
                    and not exists (select 1 from app.activity_logs l where l.child_id = c.id and l.done_on > current_date - 14) as quiet
            from app.children c join app.child_identities i on i.child_id = c.id
                left join last open on open.child_id = c.id and open.n = 1 and not exists (select 1 from app.result_reviews v where v.result_id = open.id)
            where c.archived_at is null and not app.is_guardian(c.id)
            order by case when open.advice = 'urgent' then 0 when open.share > open.before then 1 else 2 end, 3 desc, "toSign" desc, quiet desc, i.name`));
        for (const { childId } of rows.filter(r => r.attention)) await logRead(tx, caller, childId, 'worklist');
        return rows;
    }),
    /** What was done in the last seven days, today included, and in the seven before. Only counts. */
    get('/children/:childId/week', 'the week', async ({ tx, childId }) => {
        const zone = process.env.TIME_ZONE || 'Asia/Kolkata';
        const rows = rowsOf<{ what: string; ago: number }>(await tx.execute(sql`
            select what, (now() at time zone ${zone})::date - day as ago from (
                select 'practice' as what, done_on as day from app.activity_logs where child_id = ${childId}
                union all select 'rounds', (created_at at time zone ${zone})::date from app.game_sessions where child_id = ${childId} and end_reason = 'finished'
                union all select 'recordings', (created_at at time zone ${zone})::date from app.speech_recordings where child_id = ${childId} and deleted_at is null
                union all select 'answers', (created_at at time zone ${zone})::date from app.assessments where child_id = ${childId}
                union all select 'visits', (starts_at at time zone ${zone})::date from app.appointments where child_id = ${childId} and cancelled_at is null and starts_at < now()
            ) x where day > (now() at time zone ${zone})::date - 14`));
        const count = (from: number) => {
            const some = rows.filter(r => Math.max(0, r.ago) >= from && r.ago < from + 7), of = (what: string) => some.filter(r => r.what === what).length;
            // A visit is not the family's own doing, so it does not make a day of practice
            return { days: new Set(some.filter(r => r.what !== 'visits').map(r => r.ago)).size, practice: of('practice'), rounds: of('rounds'), recordings: of('recordings'), answers: of('answers'), visits: of('visits') };
        };
        return { now: count(0), before: count(7) };
    }),

    // ---------- Community ----------
    get('/community', undefined, ({ tx, caller }) => tx.select({
        ...post(caller), replies: sql<number>`(select count(*)::int from app.community_posts r where r.parent_id = ${s.communityPosts}.id and r.approved_at is not null and r.hidden_at is null)`
    }).from(s.communityPosts).where(and(isNull(s.communityPosts.parentId), isNull(s.communityPosts.hiddenAt),
        // A moderator meets the waiting ones on the moderation page
        or(isNotNull(s.communityPosts.approvedAt), eq(s.communityPosts.authorId, caller.accountId)))).orderBy(desc(s.communityPosts.createdAt)).limit(100)),
    get('/community/:id', undefined, async ({ tx, caller, id }) => {
        const [question] = await tx.select(post(caller)).from(s.communityPosts).where(and(eq(s.communityPosts.id, id), isNull(s.communityPosts.parentId), isNull(s.communityPosts.hiddenAt)));
        if (!question) throw new ApiError(404, 'Not found');
        const replies = await tx.select(post(caller)).from(s.communityPosts).where(and(eq(s.communityPosts.parentId, id), isNull(s.communityPosts.hiddenAt),
            or(isNotNull(s.communityPosts.approvedAt), eq(s.communityPosts.authorId, caller.accountId)))).orderBy(s.communityPosts.createdAt).limit(300);
        return { ...question, replies };
    }),
    send('post', '/community', z.strictObject({ topic: z.enum(s.communityTopic.enumValues), title: z.string().trim().min(3).max(200), body: z.string().trim().min(3).max(4000) }),
        ({ tx, caller, body }) => addPost(tx, caller, { ...body, parentId: null })),
    send('post', '/community/:id/replies', z.strictObject({ body: z.string().trim().min(1).max(4000) }), async ({ tx, caller, id, body }) => {
        const [question] = await tx.select({ topic: s.communityPosts.topic }).from(s.communityPosts).where(eq(s.communityPosts.id, id));
        if (!question) throw new ApiError(404, 'Not found');
        return addPost(tx, caller, { ...body, title: '', topic: question.topic, parentId: id });
    }),
    send('post', '/community/:id/flags', z.strictObject({ reason: z.string().trim().min(1).max(500) }), async ({ tx, caller, id, body }) => {
        await tx.insert(s.communityFlags).values({ postId: id, accountId: caller.accountId, reason: body.reason });
        return { ok: true };
    }),
    {
        method: 'delete', path: '/community/:id', run: async ({ tx, id }) => {
            const [done] = rowsOf<{ ok: boolean }>(await tx.execute(sql`select app.hide_post(${id}) as ok`));
            if (!done.ok) throw new ApiError(403, 'You are not allowed to do this');
            return { ok: true };
        }
    },
    get('/moderation', undefined, async ({ tx, caller }) => {
        await mustModerate(tx);
        const flags = await tx.select({ postId: s.communityFlags.postId, reason: s.communityFlags.reason }).from(s.communityFlags)
            .innerJoin(s.communityPosts, eq(s.communityPosts.id, s.communityFlags.postId))
            // Approving again settles the reports made before it
            .where(and(isNull(s.communityPosts.hiddenAt), sql`${s.communityFlags.createdAt} > coalesce(${s.communityPosts.approvedAt}, '-infinity')`));
        const posts = await tx.select(post(caller)).from(s.communityPosts).where(and(isNull(s.communityPosts.hiddenAt),
            or(isNull(s.communityPosts.approvedAt), inArray(s.communityPosts.id, flags.map(f => f.postId))))).orderBy(s.communityPosts.createdAt).limit(200);
        return posts.map(p => ({ ...p, reports: flags.filter(f => f.postId === p.id).map(f => f.reason) }));
    }),
    {
        method: 'post', path: '/moderation/:id/approve', run: async ({ tx, id }) => {
            const [done] = rowsOf<{ ok: boolean }>(await tx.execute(sql`select app.approve_post(${id}) as ok`));
            if (!done.ok) throw new ApiError(403, 'You are not allowed to do this');
            return { ok: true };
        }
    },

    // ---------- Clinic staff ----------
    get('/clinics/:id/staff', undefined, ({ tx, id }) => tx
        .select({ accountId: s.clinicMembers.accountId, name: s.accounts.displayName, role: s.clinicMembers.role })
        .from(s.clinicMembers).innerJoin(s.accounts, eq(s.accounts.id, s.clinicMembers.accountId))
        .where(and(eq(s.clinicMembers.clinicId, id), isNull(s.clinicMembers.endedAt)))),
    send('post', '/clinics/:id/staff', z.strictObject({
        code, role: z.enum(['clinician', 'therapist']), registrationNumber: z.string().max(60).nullable()
    }), async ({ tx, id, body }) => {
        const { code, ...member } = body;
        await tx.insert(s.clinicMembers).values({ clinicId: id, accountId: await accountFor(tx, code), ...member });
        return { ok: true };
    }),
    send('post', '/clinics/:id/staff/end', z.strictObject({ accountId: z.uuid(), role: z.enum(['clinician', 'therapist']) }), async ({ tx, id, body }) => {
        const rows = await tx.update(s.clinicMembers).set({ endedAt: new Date() }).where(and(
            eq(s.clinicMembers.clinicId, id), eq(s.clinicMembers.accountId, body.accountId), eq(s.clinicMembers.role, body.role), isNull(s.clinicMembers.endedAt)
        )).returning();
        if (!rows.length) throw new ApiError(404, 'Not found');
        return { ok: true };
    })
];
