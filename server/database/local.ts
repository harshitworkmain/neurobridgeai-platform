/** A small Postgres kept in a folder on this computer, for building and trying things without the internet. */
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as schema from './schema.ts';
import type { Database } from './session.ts';

export async function openLocalDatabase(folder?: string) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    if (folder) mkdirSync(folder, { recursive: true });
    const client = new PGlite(folder);
    const db = drizzle(client, { schema, casing: 'snake_case' });
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)) });
    return { db: db as unknown as Database, close: () => client.close() };
}
