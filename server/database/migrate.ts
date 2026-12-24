/** Applies new migrations to the database in DATABASE_URL: npm run db:migrate */
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import '../config.js';
import { connect } from './connect.ts';

const url = process.env.DATABASE_URL;
if (!url) {
    console.error('DATABASE_URL is empty. Fill it in .env first.');
    process.exit(1);
}
const { db, close } = connect(url);
try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)) });
    console.log('The database is up to date.');
} finally {
    await close();
}
