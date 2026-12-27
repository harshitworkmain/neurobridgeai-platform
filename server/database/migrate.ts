/** Applies new migrations to the database in DATABASE_URL: npm run db:migrate */
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import '../config.js';
import { makePrivateBucket } from '../files.ts';
import { connect } from './connect.ts';

const url = process.env.DATABASE_URL;
if (!url) {
    console.error('DATABASE_URL is empty. Fill it in .env first.');
    process.exit(1);
}
const { db, close } = connect(url);
let migrated = false;
try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)) });
    migrated = true;
    console.log('The database is up to date.');
    const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
    if (SUPABASE_URL && SUPABASE_SECRET_KEY) {
        await makePrivateBucket(SUPABASE_URL, SUPABASE_SECRET_KEY);
        console.log('The private file storage is ready.');
    }
} catch (error) {
    // All new migrations run in one transaction, so a failed one leaves nothing half done
    console.error(migrated ? 'The private file storage could not be made ready:' : 'The database was not changed:', ((error as Error).cause as Error | undefined)?.message ?? (error as Error).message);
    process.exitCode = 1;
} finally {
    await close();
}
