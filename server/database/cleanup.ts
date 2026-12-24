import { and, isNull, lt, eq, sql } from 'drizzle-orm';
import type { FileStore } from '../files.ts';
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
