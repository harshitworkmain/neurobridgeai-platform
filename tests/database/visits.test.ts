/** The rule against double booking arrives on databases that already hold visits, some at the same time. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { differences, makeBackup, restoreBackup } from '../../server/database/backup.ts';
import type { Database } from '../../server/database/session.ts';
import { memoryFiles } from '../../server/files.ts';

const NEW = 'server/database/migrations';
/** The migrations as they were before the rule */
const old = mkdtempSync(join(tmpdir(), 'migrations-'));
after(() => rmSync(old, { recursive: true }));
cpSync(NEW, old, { recursive: true });
const journalFile = join(old, 'meta', '_journal.json');
const journal = JSON.parse(readFileSync(journalFile, 'utf8'));
journal.entries = journal.entries.slice(0, journal.entries.findIndex((e: { tag: string }) => e.tag === '0012_no_double_visits'));
writeFileSync(journalFile, JSON.stringify(journal));

/** One professional with three visits, two of them at the same time and one cancelled */
async function before() {
    const db = drizzle(new PGlite());
    await migrate(db, { migrationsFolder: old });
    const [child, account] = [randomUUID(), randomUUID()];
    await db.execute(sql`insert into app.accounts (id, display_name) values (${account}, 'T')`);
    await db.execute(sql`insert into app.children (id, birth_month) values (${child}, '2020-01-01')`);
    const book = (start: string, cancelled: string | null = null) => db.execute(sql`insert into app.appointments (child_id, account_id, starts_at, minutes, place, created_by, cancelled_at) values (${child}, ${account}, ${start}, 30, 'clinic', ${account}, ${cancelled})`);
    await book('2030-01-01T10:00Z');
    await book('2030-01-01T10:15Z');
    await book('2030-01-01T12:00Z', '2029-12-01T00:00Z');
    const visits = async () => (await db.execute(sql`select * from app.appointments order by starts_at`)).rows;
    return { db, book, visits };
}
const taken = (error: { cause?: { code?: string } }) => error.cause?.code === '23P01';

test('visits that already overlap stay as they are, and new ones can no longer', async () => {
    const { db, book, visits } = await before();
    const were = await visits();
    await migrate(db, { migrationsFolder: NEW });
    assert.deepEqual(await visits(), were);
    await assert.rejects(book('2030-01-01T10:40Z'), taken);
    await book('2030-01-01T10:45Z'); // right after the later of the two
    await book('2030-01-01T12:00Z'); // the visit there was cancelled
    // One of the two can still be cancelled
    await db.execute(sql`update app.appointments set cancelled_at = now() where starts_at = '2030-01-01T10:00Z'`);
    await book('2030-01-01T09:45Z');
});

test('a migration that cannot be applied leaves the database as it was', async () => {
    const { db, visits } = await before();
    await db.execute(sql`create function app.one_visit_at_a_time() returns int language sql as 'select 1'`);
    const were = await visits();
    const applied = async () => (await db.execute(sql`select count(*) from drizzle.__drizzle_migrations`)).rows;
    const count = await applied();
    await assert.rejects(migrate(db, { migrationsFolder: NEW }), (error: { cause?: Error }) => /already exists/.test(error.cause?.message ?? ''));
    assert.deepEqual([await visits(), await applied()], [were, count]);
});

test('a backup with overlapping visits can be restored, and the rule still holds afterwards', async () => {
    const { db, visits } = await before();
    await migrate(db, { migrationsFolder: NEW });
    const files = memoryFiles(), backup = await makeBackup(db as unknown as Database, files);
    const empty = drizzle(new PGlite());
    await migrate(empty, { migrationsFolder: NEW });
    await restoreBackup(empty as unknown as Database, files, backup);
    assert.deepEqual(await differences(empty as unknown as Database, backup), []);
    assert.equal((await visits()).length, 3);
    await assert.rejects(empty.execute(sql`insert into app.appointments (child_id, account_id, starts_at, minutes, place, created_by)
        select child_id, account_id, '2030-01-01T10:40Z', 30, 'clinic', created_by from app.appointments limit 1`), taken);
});
