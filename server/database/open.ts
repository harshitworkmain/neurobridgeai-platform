/** For the platform owner's commands: the database and files this computer's .env points to. */
import '../config.js';
import { folderFiles, supabaseFiles, type FileStore } from '../files.ts';
import { connect } from './connect.ts';
import { openLocalDatabase } from './local.ts';
import type { Database } from './session.ts';

export async function openFromEnv(): Promise<{ db: Database; files: FileStore; close: () => Promise<void> }> {
    const { DATABASE_URL, LOCAL_DATABASE, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
    if (LOCAL_DATABASE) return { ...await openLocalDatabase(LOCAL_DATABASE), files: folderFiles(`${LOCAL_DATABASE}-files`) };
    if (!DATABASE_URL || !SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('DATABASE_URL, SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env');
    return { ...connect(DATABASE_URL), files: supabaseFiles(SUPABASE_URL, SUPABASE_SECRET_KEY) };
}
