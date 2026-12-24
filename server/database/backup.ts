/**
 * Encrypted backups of every table and voice recording. The login list (emails and passwords) belongs to Supabase and is not in here.
 *   npm run backup -- FILE           saves a new backup
 *   npm run backup:check -- FILE     restores it into an empty database in memory and compares every table
 *   npm run backup:restore -- FILE   fills an empty database; refuses if anyone already has an account there
 * BACKUP_KEY must be set. Keep a copy of it away from the backups: without it they cannot be opened.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { sql } from 'drizzle-orm';
import { memoryFiles, type FileStore } from '../files.ts';
import { openLocalDatabase } from './local.ts';
import { openFromEnv } from './open.ts';
import type { Database, Transaction } from './session.ts';

type Table = { name: string; rows: string[] };
export type Backup = { madeAt: string; migrations: number; tables: Table[]; sounds: { path: string; type: string; content: string }[]; missingSounds: number };
const MARK = Buffer.from('NBBACKUP1');
const PAGE = 2000;
const rowsOf = async <T>(db: Database | Transaction, query: ReturnType<typeof sql>) => (await db.execute(query) as unknown as { rows: T[] }).rows;

function keyFrom(text = process.env.BACKUP_KEY) {
    if (!/^[0-9a-f]{64}$/i.test(text ?? '')) throw new Error('BACKUP_KEY must be 64 characters. Make one with: openssl rand -hex 32');
    return Buffer.from(text!, 'hex');
}
export function lock(backup: Backup, key: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', keyFrom(key), iv).setAAD(MARK);
    const body = Buffer.concat([cipher.update(gzipSync(JSON.stringify(backup))), cipher.final()]);
    return Buffer.concat([MARK, iv, cipher.getAuthTag(), body]);
}
export function unlock(file: Buffer, key: string): Backup {
    const n = MARK.length;
    if (!file.subarray(0, n).equals(MARK)) throw new Error('This is not a Neurobridge backup');
    const cipher = createDecipheriv('aes-256-gcm', keyFrom(key), file.subarray(n, n + 12)).setAAD(MARK).setAuthTag(file.subarray(n + 12, n + 28));
    return JSON.parse(gunzipSync(Buffer.concat([cipher.update(file.subarray(n + 28)), cipher.final()])).toString());
}

/** Tables in an order where nothing points at a row that is not there yet. */
async function tableOrder(db: Database | Transaction) {
    const names = (await rowsOf<{ name: string }>(db, sql`select relname as name from pg_class where relnamespace = 'app'::regnamespace and relkind = 'r' order by relname`)).map(t => t.name);
    const links = await rowsOf<{ child: string; parent: string }>(db, sql`
        select c.relname as child, p.relname as parent from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_class p on p.oid = k.confrelid
        where k.contype = 'f' and k.connamespace = 'app'::regnamespace and c.oid <> p.oid`);
    const order: string[] = [];
    while (order.length < names.length) {
        const ready = names.filter(n => !order.includes(n) && links.every(l => l.child !== n || order.includes(l.parent)));
        if (!ready.length) throw new Error('The tables point at each other in a circle');
        order.push(...ready);
    }
    return order;
}
const migrationsIn = async (db: Database | Transaction) => (await rowsOf<{ n: number }>(db, sql`select count(*)::int as n from drizzle.__drizzle_migrations`))[0].n;

/** Rows as text, so no number or time loses a digit on the way. */
async function readTables(tx: Transaction): Promise<Table[]> {
    const tables: Table[] = [];
    for (const name of await tableOrder(tx)) {
        tables.push({ name, rows: (await rowsOf<{ row: string }>(tx, sql`select to_jsonb(whole_row)::text as row from app.${sql.identifier(name)} whole_row`)).map(r => r.row) });
    }
    return tables;
}

export async function makeBackup(db: Database, files: FileStore): Promise<Backup> {
    // One unchanging view of the database, even while people keep working
    const { migrations, tables } = await db.transaction(async tx => ({ migrations: await migrationsIn(tx), tables: await readTables(tx) }), { isolationLevel: 'repeatable read', accessMode: 'read only' });
    const sounds: Backup['sounds'] = [];
    let missingSounds = 0;
    for (const row of tables.find(t => t.name === 'speech_recordings')!.rows) {
        const r = JSON.parse(row) as { id: string; child_id: string; mime_type: string; deleted_at: string | null };
        if (r.deleted_at) continue;
        const path = `${r.child_id}/${r.id}`;
        const content = await files.get(path);
        if (content) sounds.push({ path, type: r.mime_type, content: content.toString('base64') });
        else missingSounds++;
    }
    return { madeAt: new Date().toISOString(), migrations, tables, sounds, missingSounds };
}

export async function restoreBackup(db: Database, files: FileStore, backup: Backup) {
    await db.transaction(async tx => {
        const have = await migrationsIn(tx);
        if (have !== backup.migrations) throw new Error(`The backup was made with ${backup.migrations} migrations and this database has ${have}. Use the code from the time of the backup, then migrate.`);
        const order = await tableOrder(tx);
        if ((await rowsOf<{ n: number }>(tx, sql`select count(*)::int as n from app.accounts`))[0].n) throw new Error('This database already has accounts. Restore only into an empty one.');
        for (const name of order) await tx.execute(sql`alter table app.${sql.identifier(name)} disable trigger user`);
        // An empty database already holds the packs and consent texts, under other ids
        for (const name of [...order].reverse()) await tx.execute(sql`delete from app.${sql.identifier(name)}`);
        for (const name of order) {
            const rows = backup.tables.find(t => t.name === name)?.rows ?? [];
            const table = sql`app.${sql.identifier(name)}`;
            for (let i = 0; i < rows.length; i += PAGE) {
                await tx.execute(sql`insert into ${table} overriding system value select * from jsonb_populate_recordset(null::${table}, ${`[${rows.slice(i, i + PAGE).join(',')}]`}::jsonb)`);
            }
        }
        for (const { name, column } of await rowsOf<{ name: string; column: string }>(tx, sql`select table_name as name, column_name as column from information_schema.columns where table_schema = 'app' and is_identity = 'YES'`)) {
            await tx.execute(sql`select setval(pg_get_serial_sequence(${`app.${name}`}, ${column}), coalesce((select max(${sql.identifier(column)}) from app.${sql.identifier(name)}), 0) + 1, false)`);
        }
        for (const name of order) await tx.execute(sql`alter table app.${sql.identifier(name)} enable trigger user`);
    });
    for (const s of backup.sounds) await files.put(s.path, Buffer.from(s.content, 'base64'), s.type);
}

/** The restored tables must hold exactly the same rows. Returns the names of any that do not. */
export async function differences(db: Database, backup: Backup) {
    const print = (rows: string[]) => createHash('sha256').update([...rows].sort().join('\n')).digest('hex');
    const now = await db.transaction(readTables);
    return backup.tables.filter(t => print(t.rows) !== print(now.find(n => n.name === t.name)?.rows ?? [])).map(t => t.name);
}

async function main([command, file]: string[]) {
    if (!['save', 'check', 'restore'].includes(command) || !file) throw new Error('Give a file name, for example: npm run backup -- backups/monday.nbbackup');
    const key = process.env.BACKUP_KEY ?? (await import('../config.js'), process.env.BACKUP_KEY) ?? '';
    keyFrom(key);
    const count = (b: Backup) => `${b.tables.reduce((sum, t) => sum + t.rows.length, 0)} rows and ${b.sounds.length} recordings`;
    if (command === 'check') {
        const backup = unlock(await readFile(file), key);
        const { db, close } = await openLocalDatabase();
        await restoreBackup(db, memoryFiles(), backup);
        const wrong = await differences(db, backup);
        await close();
        if (wrong.length) throw new Error(`These tables came back different: ${wrong.join(', ')}`);
        return console.log(`Good. The backup of ${backup.madeAt} opened, and all ${count(backup)} came back the same.`);
    }
    const { db, files, close } = await openFromEnv();
    try {
        if (command === 'save') {
            const backup = await makeBackup(db, files);
            await writeFile(file, lock(backup, key), { flag: 'wx' }); // never over an older backup
            console.log(`Saved ${count(backup)} to ${file}.${backup.missingSounds ? ` ${backup.missingSounds} recordings were not in the file storage.` : ''} Now run: npm run backup:check -- ${file}`);
        } else {
            const backup = unlock(await readFile(file), key);
            await restoreBackup(db, files, backup);
            const wrong = await differences(db, backup);
            if (wrong.length) throw new Error(`These tables came back different: ${wrong.join(', ')}`);
            console.log(`Restored ${count(backup)} from ${backup.madeAt}.`);
        }
    } finally {
        await close();
    }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv.slice(2)).catch(err => { console.error(err.message); process.exit(1); });
