import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema.ts';

/** Who is asking. Take both values from a verified login token, never from a request body. */
export type Caller = { accountId: string; aal: 'aal1' | 'aal2' };

type Schema = typeof schema;
export type Database = PgDatabase<PgQueryResultHKT, Schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * The only way request code should reach the database. Everything inside runs as the
 * restricted role, so the rules in 0001_access_rules.sql apply even if a route forgets a check.
 */
export function asCaller<T>(db: Database, caller: Caller, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return db.transaction(async tx => {
        await tx.execute(sql`select set_config('app.account_id', ${caller.accountId}, true), set_config('app.aal', ${caller.aal}, true)`);
        await tx.execute(sql`set local role app_server`);
        return work(tx);
    });
}

/** Reading leaves no trace in the tables, so routes that show a child's record call this. */
export const logRead = (tx: Transaction, caller: Caller, childId: string, entity: string) =>
    tx.insert(schema.auditLog).values({ actorId: caller.accountId, action: 'read', entity, childId });
