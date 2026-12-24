/**
 * Platform owner only: lets someone approve community posts. They must turn on two-step sign-in.
 * npm run moderator:add -- THEIRCODE   (they find the code on their Account page)
 */
import { eq } from 'drizzle-orm';
import '../config.js';
import { connect } from './connect.ts';
import { openLocalDatabase } from './local.ts';
import * as s from './schema.ts';

const [code] = process.argv.slice(2);
const { DATABASE_URL, LOCAL_DATABASE } = process.env;
if (!code || !(DATABASE_URL || LOCAL_DATABASE)) {
    console.error('Use: npm run moderator:add -- THEIRCODE. DATABASE_URL must be set.');
    process.exit(1);
}
const { db, close } = LOCAL_DATABASE ? await openLocalDatabase(LOCAL_DATABASE) : connect(DATABASE_URL!);
try {
    const [person] = await db.select().from(s.accounts).where(eq(s.accounts.code, code.trim().toUpperCase()));
    if (!person) throw new Error('No account has this code');
    await db.insert(s.moderators).values({ accountId: person.id }).onConflictDoUpdate({ target: s.moderators.accountId, set: { endedAt: null } });
    console.log(`${person.displayName} can now approve community posts.`);
} finally {
    await close();
}
