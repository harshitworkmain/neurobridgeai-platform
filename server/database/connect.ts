import { readFileSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

/** Connections to another computer are always encrypted and the server's certificate is checked. */
export function connect(url: string, caFile = process.env.DATABASE_CA_FILE) {
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
    const pool = new pg.Pool({
        connectionString: url,
        ssl: local ? false : { rejectUnauthorized: true, ca: caFile ? readFileSync(caFile, 'utf8') : undefined }
    });
    return { db: drizzle(pool, { schema, casing: 'snake_case' }), close: () => pool.end() };
}
