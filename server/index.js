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
import { verified } from './models/heads.ts';
import { readModels } from './models/portable.ts';
import { scoreSoon } from './models/score.ts';
import { speechService } from './models/speech.ts';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
// The signed-in API reads its own requests, with its own limit, and never writes a request it cannot read to the log
const demoJson = express.json({ limit: '10mb' });
app.use((req, res, next) => req.path.startsWith('/api/v2/') ? next() : demoJson(req, res, next));
// One page of the demo asks for up to 10 things, so 100 left quick visitors with empty pages
app.use(rateLimit({ windowMs: 60000, max: 300, skip: req => req.path.startsWith('/api/v2/'), standardHeaders: true, legacyHeaders: false, message: { error: true, message: 'Too many requests, please slow down.' } }));

// The new signed-in API. It needs the Postgres database and its login service; without them
// only the shared demo below runs.
const { DATABASE_URL, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
function startApi(database, files) {
    // Higher than the demo's, because everyone at a clinic can share one internet address
    // The trained models. A head whose file is missing stays off, and the app says so.
    const scorer = { shelf: verified(readModels()), speech: speechService() };
    for (const { file, why } of scorer.shelf.refused) console.warn(`The model file ${file} is not used: ${why}`);
    console.log(`Models ready: ${[...new Set(scorer.shelf.models.map(m => m.head)), ...(scorer.speech ? ['speech'] : [])].join(', ') || 'none'} (folder ${scorer.shelf.folder})`);
    app.use('/api/v2', rateLimit({ windowMs: 60000, max: 600, standardHeaders: true, legacyHeaders: false }),
        createApi(database, supabaseTokens(SUPABASE_URL), files, { shelf: scorer.shelf, speech: Boolean(scorer.speech) }, scoreSoon(database, files, scorer)));
    startJobs(database, files, scorer);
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
