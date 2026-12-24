import { readFileSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

/** Supabase signs its database certificates itself, so its public root certificate is kept beside this file. */
const supabaseCertificate = new URL('./supabase-ca.crt', import.meta.url);

/** Connections to another computer are always encrypted and the server's certificate is checked. */
export function connect(url: string, caFile = process.env.DATABASE_CA_FILE) {
    const { hostname } = new URL(url);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
    const certificate = caFile || (/\.supabase\.(com|co)$/.test(hostname) ? supabaseCertificate : undefined);
    const pool = new pg.Pool({
        connectionString: url,
        connectionTimeoutMillis: 15_000,
        ssl: local ? false : { rejectUnauthorized: true, ca: certificate && readFileSync(certificate, 'utf8') }
    });
    // Without this, a dropped idle connection would stop the whole server
    pool.on('error', err => console.error('Database connection lost:', err.message));
    return { db: drizzle(pool, { schema, casing: 'snake_case' }), close: () => pool.end() };
}
