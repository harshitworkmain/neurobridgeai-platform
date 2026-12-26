import { and, isNull, lt, eq, sql } from 'drizzle-orm';
import type { PgTable, PgColumn } from 'drizzle-orm/pg-core';
import type { FileStore } from '../files.ts';
import * as s from './schema.ts';
import { speechRecordings as r } from './schema.ts';
import type { Database } from './session.ts';

/** Deletes sounds past their date. The row stays, marked as deleted, so the marks still make sense. */
export async function deleteOldRecordings(db: Database, files: FileStore) {
    const old = await db.select({ id: r.id, childId: r.childId }).from(r).where(and(isNull(r.deletedAt), lt(r.keepUntil, sql`current_date`)));
    for (const { id, childId } of old) {
        await files.remove(`${childId}/${id}`);
        await db.update(r).set({ deletedAt: new Date() }).where(eq(r.id, id));
    }
    return old.length;
}

export const DAYS_BEFORE_DELETION = 14;

/** Everything kept about a child, in an order that never leaves a row pointing at nothing. The audit log stays: it holds no name. */
const aboutChild: (PgTable & { childId: PgColumn })[] = [
    s.modelNotes, s.storyTexts, s.gameEvents, s.gameSessions, s.gameMenus, s.speechMarks, s.speechRecordings, s.speechTargets, s.speechHistories, s.activityLogs, s.activities, s.goals,
    s.visitNotes, s.appointments, s.resultReviews, s.assessmentResults, s.assessments, s.diagnoses, s.childPacks, s.consents, s.guardianChecks, s.careLinks, s.guardians, s.childIdentities
];

/** Deletes the records whose waiting time is over. */
export async function deleteRequestedRecords(db: Database, files: FileStore) {
    const isDue = lt(s.children.deleteRequestedAt, sql`now() - make_interval(days => ${DAYS_BEFORE_DELETION})`);
    const due = await db.select({ id: s.children.id }).from(s.children).where(isDue);
    let deleted = 0;
    for (const { id } of due) {
        await db.transaction(async tx => {
            // The lock makes a guardian's late "stop" either win completely or come too late
            const [still] = await tx.select({ id: s.children.id }).from(s.children).where(and(eq(s.children.id, id), isDue)).for('update');
            if (!still) return;
            for (const sound of await tx.select({ id: r.id }).from(r).where(eq(r.childId, id))) await files.remove(`${id}/${sound.id}`);
            for (const table of aboutChild) await tx.delete(table).where(eq(table.childId, id));
            await tx.delete(s.children).where(eq(s.children.id, id));
            await tx.insert(s.auditLog).values({ action: 'delete', entity: 'children', entityId: id, childId: id });
            deleted++;
        });
    }
    return deleted;
}
