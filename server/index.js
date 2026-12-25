/** Starts everything in one process: the signed-in API at /api/v2 and the older public demo. */
import './config.js'; // first, so .env is loaded before anything reads it
import { createServer } from 'node:http';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { createApi } from './api/index.ts';
import { supabaseTokens } from './api/auth.ts';
import { connect } from './database/connect.ts';
import { addDemo, startDemo } from './demo/index.js';
import { folderFiles, supabaseFiles } from './files.ts';
import { startJobs } from './jobs.ts';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
// One page of the demo asks for up to 10 things, so 100 left quick visitors with empty pages
app.use(rateLimit({ windowMs: 60000, max: 300, skip: req => req.path.startsWith('/api/v2/'), standardHeaders: true, legacyHeaders: false, message: { error: true, message: 'Too many requests, please slow down.' } }));

// The new signed-in API. It needs the Postgres database and its login service; without them
// only the shared demo below runs.
const { DATABASE_URL, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
function startApi(database, files) {
    // Higher than the demo's, because everyone at a clinic can share one internet address
    app.use('/api/v2', rateLimit({ windowMs: 60000, max: 600, standardHeaders: true, legacyHeaders: false }), createApi(database, supabaseTokens(SUPABASE_URL), files));
    startJobs(database, files);
}
if (process.env.LOCAL_DATABASE && SUPABASE_URL) {
    const { openLocalDatabase } = await import('./database/local.ts');
    startApi((await openLocalDatabase(process.env.LOCAL_DATABASE)).db, folderFiles(`${process.env.LOCAL_DATABASE}-files`));
    console.log('The signed-in API uses the local test database in', process.env.LOCAL_DATABASE);
} else if (DATABASE_URL && SUPABASE_URL && SUPABASE_SECRET_KEY) {
    startApi(connect(DATABASE_URL).db, supabaseFiles(SUPABASE_URL, SUPABASE_SECRET_KEY));
} else {
    console.warn('DATABASE_URL, SUPABASE_URL or SUPABASE_SECRET_KEY is not set: the signed-in API (/api/v2) is off.');
}

addDemo(app);

const httpServer = createServer(app);
httpServer.listen(PORT, () => {
    console.log(`Neurobridge runs on http://localhost:${PORT}`);
    startDemo(httpServer);
});
