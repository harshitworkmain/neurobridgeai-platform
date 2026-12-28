/**
 * Database tables. The access rules live in the hand-written migration
 * `0001_access_rules.sql`, because they are the part a reviewer must read closely.
 *
 * Everything is in the schema `app`, not `public`: Supabase publishes `public` through
 * its web API, and the browser must never reach these tables directly.
 */
import { sql } from 'drizzle-orm';
import {
    bigint, boolean, check, date, doublePrecision, index, integer, jsonb, pgSchema, primaryKey, real,
    text, timestamp, unique, uniqueIndex, uuid
} from 'drizzle-orm/pg-core';

export const app = pgSchema('app');

const id = () => uuid().primaryKey().defaultRandom();
const at = () => timestamp({ withTimezone: true });
const createdAt = () => at().notNull().defaultNow();

export const clinicRole = app.enum('clinic_role', ['clinician', 'therapist', 'clinic_admin']);
export const consentPurpose = app.enum('consent_purpose', ['care', 'research', 'camera', 'voice']);
export const packStatus = app.enum('pack_status', ['draft', 'active', 'retired']);

// ---------- People ----------

/** One row per login. The id is the login provider's user id. */
export const accounts = app.table('accounts', {
    id: uuid().primaryKey(),
    displayName: text().notNull(),
    locale: text().notNull().default('en'),
    /** Once true, a sign-in without the second step reaches nothing */
    requiresSecondStep: boolean().notNull().default(false),
    /** Wants an email the day before a visit */
    emailReminders: boolean().notNull().default(false),
    /** Told to someone in person, so they can add this account to a child or a clinic */
    code: text().notNull().unique().default(sql`upper(left(replace(gen_random_uuid()::text, '-', ''), 10))`),
    createdAt: createdAt(),
    disabledAt: at()
});

export const clinics = app.table('clinics', {
    id: id(),
    name: text().notNull(),
    createdAt: createdAt()
});

/** What a person may do in a clinic. Parents have no row here. */
export const clinicMembers = app.table('clinic_members', {
    clinicId: uuid().notNull().references(() => clinics.id),
    accountId: uuid().notNull().references(() => accounts.id),
    role: clinicRole().notNull(),
    registrationNumber: text(),
    createdAt: createdAt(),
    endedAt: at()
}, t => [primaryKey({ columns: [t.clinicId, t.accountId, t.role] }), index().on(t.accountId)]);

/** Holds no name or contact details, so research exports can leave them out by design. */
export const children = app.table('children', {
    id: id(),
    birthMonth: date().notNull(),
    homeLanguages: text().array().notNull().default(sql`'{}'::text[]`),
    createdAt: createdAt(),
    archivedAt: at(),
    /** A guardian asked to delete the record. Everything goes 14 days later unless a guardian stops it. */
    deleteRequestedAt: at()
}, t => [check('birth_month_is_first_day', sql`extract(day from ${t.birthMonth}) = 1`)]);

export const childIdentities = app.table('child_identities', {
    childId: uuid().primaryKey().references(() => children.id),
    name: text().notNull(),
    updatedAt: createdAt()
});

export const guardians = app.table('guardians', {
    childId: uuid().notNull().references(() => children.id),
    accountId: uuid().notNull().references(() => accounts.id),
    relationship: text().notNull(),
    createdAt: createdAt(),
    endedAt: at()
}, t => [primaryKey({ columns: [t.childId, t.accountId] }), index().on(t.accountId)]);

/** A guardian lets one clinic member see one child. Ending the link ends the access. */
export const careLinks = app.table('care_links', {
    id: id(),
    childId: uuid().notNull().references(() => children.id),
    clinicId: uuid().notNull().references(() => clinics.id),
    accountId: uuid().notNull().references(() => accounts.id),
    grantedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt(),
    endedAt: at()
}, t => [
    uniqueIndex('one_open_link').on(t.childId, t.clinicId, t.accountId).where(sql`${t.endedAt} is null`),
    index().on(t.accountId)
]);

export const idDocument = app.enum('id_document', ['aadhaar', 'passport', 'voter_id', 'driving_licence', 'other']);

/** Clinic staff saw a guardian's ID in person. Never holds a number or a copy. */
export const guardianChecks = app.table('guardian_checks', {
    id: id(),
    childId: uuid().notNull().references(() => children.id),
    guardianId: uuid().notNull().references(() => accounts.id),
    clinicId: uuid().notNull().references(() => clinics.id),
    document: idDocument().notNull(),
    checkedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId)]);

// ---------- Consent ----------

export const consentDocuments = app.table('consent_documents', {
    id: id(),
    purpose: consentPurpose().notNull(),
    version: integer().notNull(),
    locale: text().notNull(),
    body: text().notNull(),
    publishedAt: createdAt()
}, t => [unique().on(t.purpose, t.version, t.locale)]);

/** Every yes and every withdrawal is a new row. The latest row per purpose counts. */
export const consents = app.table('consents', {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    childId: uuid().notNull().references(() => children.id),
    documentId: uuid().notNull().references(() => consentDocuments.id),
    purpose: consentPurpose().notNull(),
    granted: boolean().notNull(),
    givenBy: uuid().notNull().references(() => accounts.id),
    givenAt: createdAt()
}, t => [index().on(t.childId, t.purpose, t.id)]);

// ---------- Condition packs ----------

/** A pack adds one area (autism, speech, ...) to the shared child profile. */
export const conditionPacks = app.table('condition_packs', {
    key: text().primaryKey(),
    name: text().notNull(),
    status: packStatus().notNull().default('draft')
});

export const childPacks = app.table('child_packs', {
    childId: uuid().notNull().references(() => children.id),
    packKey: text().notNull().references(() => conditionPacks.key),
    addedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt(),
    endedAt: at()
}, t => [primaryKey({ columns: [t.childId, t.packKey] })]);

/** A list, because a child can have several. Only linked professionals add to it. */
export const diagnoses = app.table('diagnoses', {
    id: id(),
    childId: uuid().notNull().references(() => children.id),
    codeSystem: text().notNull(),
    code: text().notNull(),
    label: text().notNull(),
    diagnosedOn: date(),
    recordedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId)]);

// ---------- Assessments ----------

/** The browser makes the id, so sending the same visit twice cannot create two records. */
export const assessments = app.table('assessments', {
    id: uuid().primaryKey(),
    childId: uuid().notNull().references(() => children.id),
    packKey: text().notNull().references(() => conditionPacks.key),
    instrument: text().notNull(),
    instrumentVersion: text().notNull(),
    answers: jsonb().notNull(),
    /** Only in results from before December 2026 */
    camera: jsonb(),
    /** Which game rounds and recordings belong to this screening: { rounds, recordings }, both lists of ids */
    parts: jsonb(),
    appVersion: text().notNull(),
    recordedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId, t.createdAt)]);

/** Never overwritten: a new scorer version adds a row beside the old one. */
export const assessmentResults = app.table('assessment_results', {
    id: id(),
    assessmentId: uuid().notNull().references(() => assessments.id),
    childId: uuid().notNull().references(() => children.id),
    scorer: text().notNull(),
    scorerVersion: text().notNull(),
    advice: text().notNull(),
    concernShare: real(),
    detail: jsonb().notNull(),
    createdAt: createdAt()
}, t => [unique().on(t.assessmentId, t.scorer, t.scorerVersion), index().on(t.childId)]);

export const reviewVerdict = app.enum('review_verdict', ['agree', 'disagree', 'cannot_tell']);

/** A professional's sign-off on a result. The latest one counts; earlier ones stay. */
export const resultReviews = app.table('result_reviews', {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    childId: uuid().notNull().references(() => children.id),
    resultId: uuid().notNull().references(() => assessmentResults.id),
    verdict: reviewVerdict().notNull(),
    note: text().notNull().default(''),
    reviewedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId), index().on(t.resultId, t.id)]);

// ---------- Games ----------

export const gameMode = app.enum('game_mode', ['play', 'measure']);
export const gameEnd = app.enum('game_end', ['finished', 'stopped', 'idle', 'closed']);

/** One round. With its events, the seed and the level, the round can be replayed exactly. */
export const gameSessions = app.table('game_sessions', {
    id: uuid().primaryKey(),
    childId: uuid().notNull().references(() => children.id),
    gameKey: text().notNull(),
    gameVersion: integer().notNull(),
    mode: gameMode().notNull(),
    level: integer().notNull(),
    levelReason: text().notNull(),
    /** Play mode only: the level the rule asked for, whether chance picked instead, and how likely the level used was. Empty for older rounds. */
    ruleLevel: integer(),
    levelByChance: boolean(),
    levelProbability: doublePrecision(),
    /** Play mode only: the trained model that proposed the level. Empty while the rule chooses. */
    levelModel: text(),
    seed: integer().notNull(),
    /** By the device's clock. createdAt is when the server received it. */
    startedAt: text().notNull(),
    endReason: gameEnd().notNull(),
    helped: boolean(),
    device: jsonb().notNull(),
    recordedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId, t.createdAt)]);

/** Which games someone saw when the games page opened, and the one they chose. No row in the audit log, or the family's list would fill up with them. */
export const gameMenus = app.table('game_menus', {
    id: uuid().primaryKey(),
    childId: uuid().notNull().references(() => children.id),
    /** In the order on the screen */
    shown: text().array().notNull(),
    /** Folded away by Calm Mode */
    moved: text().array().notNull(),
    calm: boolean().notNull(),
    /** By the device's clock */
    openedAt: text().notNull(),
    chosen: text(),
    chosenMode: gameMode(),
    recordedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId, t.createdAt)]);

/** Every touch and every change on the screen, in order. */
export const gameEvents = app.table('game_events', {
    sessionId: uuid().notNull().references(() => gameSessions.id),
    n: integer().notNull(),
    childId: uuid().notNull().references(() => children.id),
    /** Milliseconds since the round started */
    t: integer().notNull(),
    type: text().notNull(),
    data: jsonb().notNull()
}, t => [primaryKey({ columns: [t.sessionId, t.n] })]);

// ---------- Speech ----------

export const speechKind = app.enum('speech_kind', ['word', 'sentence', 'story']);
export const speechStage = app.enum('speech_stage', ['assess', 'practise']);
export const speechMark = app.enum('speech_mark', ['right', 'close', 'not_yet', 'unclear']);
export const hearingTest = app.enum('hearing_test', ['normal', 'problem', 'not_done', 'unsure']);

/** What the parent tells the therapist first. A new answer is a new row. */
export const speechHistories = app.table('speech_histories', {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    childId: uuid().notNull().references(() => children.id),
    hearing: hearingTest().notNull(),
    concerns: text().notNull(),
    recordedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId)]);

/** A list of words, sentences or a story that a therapist asks the child to say. */
export const speechTargets = app.table('speech_targets', {
    id: id(),
    childId: uuid().notNull().references(() => children.id),
    title: text().notNull(),
    stage: speechStage().notNull(),
    kind: speechKind().notNull(),
    language: text().notNull(),
    items: text().array().notNull(),
    /** The pictures of the screening, the one list a family may open itself */
    screening: boolean().notNull().default(false),
    createdBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt(),
    endedAt: at()
}, t => [index().on(t.childId), uniqueIndex('one_screening_list').on(t.childId, t.language).where(sql`${t.screening} and ${t.endedAt} is null`)]);

/** Only facts about the recording. The sound itself is in private file storage under the same id. */
export const speechRecordings = app.table('speech_recordings', {
    id: uuid().primaryKey(),
    childId: uuid().notNull().references(() => children.id),
    targetId: uuid().notNull().references(() => speechTargets.id),
    item: text().notNull(),
    mimeType: text().notNull(),
    durationMs: integer().notNull(),
    helped: boolean().notNull(),
    recordedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt(),
    /** The sound is deleted after this day */
    keepUntil: date().notNull().default(sql`(now() + interval '180 days')::date`),
    deletedAt: at()
}, t => [index().on(t.childId, t.createdAt)]);

/** The therapist's judgement. The latest one counts; earlier ones stay. */
export const speechMarks = app.table('speech_marks', {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    recordingId: uuid().notNull().references(() => speechRecordings.id),
    childId: uuid().notNull().references(() => children.id),
    mark: speechMark().notNull(),
    note: text().notNull().default(''),
    markedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.recordingId, t.id), index().on(t.childId)]);

// ---------- Model notes ----------

export const modelHead = app.enum('model_head', ['speech', 'movement', 'touch', 'story', 'attention', 'dyslexia', 'looking']);
export const modelState = app.enum('model_state', ['done', 'waiting', 'no_answer']);

/** A story as the child told it, typed by a grown-up from a Story Time round or a voice recording. A newer text for the same round counts. */
export const storyTexts = app.table('story_texts', {
    /** Made by the browser, so sending twice adds nothing */
    id: uuid().primaryKey(),
    childId: uuid().notNull().references(() => children.id),
    sessionId: uuid().references(() => gameSessions.id),
    recordingId: uuid().references(() => speechRecordings.id),
    language: text().notNull(),
    body: text().notNull(),
    typedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId, t.createdAt), check('one_source', sql`num_nonnulls(${t.sessionId}, ${t.recordingId}) <= 1`), check('story_length', sql`char_length(${t.body}) between 1 and 6000`)]);

/**
 * What a model said about one game round, voice recording or story. Only the server's own job writes here, and only
 * linked professionals read it. A note is a hint for a person to check, never a diagnosis.
 */
export const modelNotes = app.table('model_notes', {
    id: id(),
    childId: uuid().notNull().references(() => children.id),
    head: modelHead().notNull(),
    /** The round, recording or story that was read */
    sourceId: uuid().notNull(),
    /** Which model file answered, and the fingerprint of the head's files and code at that time */
    model: text().notNull(),
    modelId: text().notNull(),
    /** waiting: measured, but the model cannot answer yet. no_answer: too little to go on. */
    state: modelState().notNull(),
    output: jsonb().notNull(),
    /** When the round, recording or story was saved */
    happenedAt: at().notNull(),
    createdAt: createdAt(),
    updatedAt: at().notNull().defaultNow()
}, t => [unique().on(t.head, t.sourceId), index().on(t.childId, t.head, t.happenedAt)]);

// ---------- Therapy plan ----------

export const goalEnd = app.enum('goal_end', ['reached', 'changed', 'stopped']);
export const activityFeeling = app.enum('activity_feeling', ['easy', 'right', 'hard']);

export const goals = app.table('goals', {
    id: id(),
    childId: uuid().notNull().references(() => children.id),
    title: text().notNull(),
    detail: text().notNull().default(''),
    createdBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt(),
    endedAt: at(),
    endReason: goalEnd()
}, t => [index().on(t.childId)]);

/** Something the family does at home towards a goal. */
export const activities = app.table('activities', {
    id: id(),
    childId: uuid().notNull().references(() => children.id),
    goalId: uuid().notNull().references(() => goals.id),
    title: text().notNull(),
    timesAWeek: integer().notNull(),
    createdBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt(),
    endedAt: at()
}, t => [index().on(t.childId), check('times_a_week', sql`${t.timesAWeek} between 1 and 21`)]);

export const activityLogs = app.table('activity_logs', {
    /** Made by the browser, so sending twice adds nothing */
    id: uuid().primaryKey(),
    childId: uuid().notNull().references(() => children.id),
    activityId: uuid().notNull().references(() => activities.id),
    doneOn: date().notNull(),
    feeling: activityFeeling().notNull(),
    note: text().notNull().default(''),
    loggedBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId, t.doneOn)]);

// ---------- Appointments ----------

export const appointmentPlace = app.enum('appointment_place', ['clinic', 'home', 'phone', 'video']);

export const appointments = app.table('appointments', {
    id: id(),
    childId: uuid().notNull().references(() => children.id),
    /** The professional the family will meet */
    accountId: uuid().notNull().references(() => accounts.id),
    startsAt: at().notNull(),
    minutes: integer().notNull(),
    place: appointmentPlace().notNull(),
    createdBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt(),
    cancelledAt: at()
}, t => [index().on(t.childId, t.startsAt), index().on(t.accountId, t.startsAt), check('minutes', sql`${t.minutes} between 5 and 240`)]);

/** One row for each reminder sent, so nobody gets the same one twice. Only the background jobs use it. */
export const visitReminders = app.table('visit_reminders', {
    appointmentId: uuid().notNull().references(() => appointments.id, { onDelete: 'cascade' }),
    accountId: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [primaryKey({ columns: [t.appointmentId, t.accountId] })]);

export const visitNotes = app.table('visit_notes', {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    childId: uuid().notNull().references(() => children.id),
    appointmentId: uuid().notNull().references(() => appointments.id),
    body: text().notNull(),
    /** False keeps the note between the linked professionals */
    forFamily: boolean().notNull(),
    writtenBy: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt()
}, t => [index().on(t.childId), index().on(t.appointmentId)]);

// ---------- Community ----------

export const communityTopic = app.enum('community_topic', ['daily_life', 'speech', 'school', 'services', 'parents']);

/** Chosen by the platform owner with `npm run moderator:add`. */
export const moderators = app.table('moderators', {
    accountId: uuid().primaryKey().references(() => accounts.id),
    createdAt: createdAt(),
    endedAt: at()
});

/** Questions and replies. Nobody else sees one until a moderator approves it, and nobody ever sees who wrote it. */
export const communityPosts = app.table('community_posts', {
    id: id(),
    parentId: uuid(),
    topic: communityTopic().notNull(),
    title: text().notNull().default(''),
    body: text().notNull(),
    byProfessional: boolean().notNull(),
    authorId: uuid().notNull().references(() => accounts.id),
    createdAt: createdAt(),
    approvedAt: at(),
    hiddenAt: at()
}, t => [index().on(t.parentId), index().on(t.authorId, t.createdAt)]);

export const communityFlags = app.table('community_flags', {
    postId: uuid().notNull().references(() => communityPosts.id),
    accountId: uuid().notNull().references(() => accounts.id),
    reason: text().notNull(),
    createdAt: createdAt()
}, t => [primaryKey({ columns: [t.postId, t.accountId] })]);

// ---------- Audit ----------

/** Append-only. The server's database role has no right to change or delete rows. */
export const auditLog = app.table('audit_log', {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    at: createdAt(),
    actorId: uuid(),
    action: text().notNull(),
    entity: text().notNull(),
    entityId: text(),
    childId: uuid()
}, t => [index().on(t.childId, t.at)]);
