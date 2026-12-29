/** Starts everything in one process: the signed-in API at /api/v2, and at /api/guest a way to look around without an account. */
import './config.js'; // first, so .env is loaded before anything reads it
import { writeFile } from 'node:fs/promises';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { createApi } from './api/index.ts';
import { supabaseTokens } from './api/auth.ts';
import { connect } from './database/connect.ts';
import { openLocalDatabase } from './database/local.ts';
import { folderFiles, supabaseFiles } from './files.ts';
import { guestApi } from './guest.ts';
import { startJobs } from './jobs.ts';
import { verified } from './models/heads.ts';
import { readModels } from './models/portable.ts';
import { scoreSoon } from './models/score.ts';
import { speechService } from './models/speech.ts';

const app = express();
const PORT = process.env.PORT || 3001;
app.disable('x-powered-by');
// Behind a web server on the same machine every visitor seems to come from this machine, and all would share one limit. This reads the real address.
app.set('trust proxy', 'loopback');
app.use(cors());
// A server that sleeps when nobody uses it reads the time of the last answered request from this empty file (deploy/aws/sleep.sh)
const { LAST_USE_FILE } = process.env;
if (LAST_USE_FILE) app.use('/api', (req, res, next) => {
    if (!req.originalUrl.startsWith('/api/v2/health')) res.on('finish', () => {
        if (res.statusCode < 400) writeFile(LAST_USE_FILE, '').catch(err => console.error('Could not note the last use:', err.message));
    });
    next();
});

// The trained models. A head whose file is missing stays off, and the app says so.
const scorer = { shelf: verified(readModels()), speech: speechService() };
for (const { file, why } of scorer.shelf.refused) console.warn(`The model file ${file} is not used: ${why}`);
console.log(`Models ready: ${[...new Set(scorer.shelf.models.map(m => m.head)), ...(scorer.speech ? ['speech'] : [])].join(', ') || 'none'} (folder ${scorer.shelf.folder})`);

// High, because everyone at a clinic can share one internet address
const limit = () => rateLimit({ windowMs: 60_000, max: 600, standardHeaders: true, legacyHeaders: false });

// The signed-in API needs the Postgres database and its login service
const { DATABASE_URL, SUPABASE_URL, SUPABASE_SECRET_KEY, LOCAL_DATABASE, GUESTS } = process.env;
function startApi(database, files) {
    app.use('/api/v2', limit(), createApi(database, supabaseTokens(SUPABASE_URL), files, { shelf: scorer.shelf, speech: Boolean(scorer.speech) }, scoreSoon(database, files, scorer)));
    startJobs(database, files, scorer);
}
if (LOCAL_DATABASE && SUPABASE_URL) {
    startApi((await openLocalDatabase(LOCAL_DATABASE)).db, folderFiles(`${LOCAL_DATABASE}-files`));
    console.log('The signed-in API uses the local test database in', LOCAL_DATABASE);
} else if (DATABASE_URL && SUPABASE_URL && SUPABASE_SECRET_KEY) {
    startApi(connect(DATABASE_URL).db, supabaseFiles(SUPABASE_URL, SUPABASE_SECRET_KEY));
} else {
    console.warn('DATABASE_URL, SUPABASE_URL or SUPABASE_SECRET_KEY is not set: signing in is off.');
}

if (GUESTS === 'off') console.log('Looking around without an account is off (GUESTS=off).');
else app.use('/api/guest', limit(), guestApi(scorer));

app.listen(PORT, () => console.log(`Neurobridge runs on http://localhost:${PORT}`));
