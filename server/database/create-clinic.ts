/**
 * Platform owner only: makes a clinic and its first admin, who then adds the other staff in the app.
 * npm run clinic:create -- "Clinic name" ADMINCODE   (the admin finds their code on their Account page)
 */
import { eq } from 'drizzle-orm';
import '../config.js';
import { connect } from './connect.ts';
import { openLocalDatabase } from './local.ts';
import * as s from './schema.ts';

const [name, code] = process.argv.slice(2);
const { DATABASE_URL, LOCAL_DATABASE } = process.env;
if (!name || !code || !(DATABASE_URL || LOCAL_DATABASE)) {
    console.error('Use: npm run clinic:create -- "Clinic name" ADMINCODE. DATABASE_URL must be set.');
    process.exit(1);
}
const { db, close } = LOCAL_DATABASE ? await openLocalDatabase(LOCAL_DATABASE) : connect(DATABASE_URL!);
try {
    const [admin] = await db.select().from(s.accounts).where(eq(s.accounts.code, code.trim().toUpperCase()));
    if (!admin) throw new Error('No account has this code');
    await db.transaction(async tx => {
        const [clinic] = await tx.insert(s.clinics).values({ name }).returning();
        await tx.insert(s.clinicMembers).values({ clinicId: clinic.id, accountId: admin.id, role: 'clinic_admin' });
    });
    console.log(`Made "${name}" with ${admin.displayName} as its admin.`);
} finally {
    await close();
}
