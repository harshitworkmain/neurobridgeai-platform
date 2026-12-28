/**
 * Checks every model on this computer, without an account and without the app's own server:
 *   node tests/model-check/start.ts          prints the samples, then opens a door for the page with the camera and the games
 *   node tests/model-check/start.ts --once   prints the samples and stops
 * Nothing is saved, and nothing leaves this computer.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { verified } from '../../server/models/heads.ts';
import { ACCURACY, counts } from '../../server/models/accuracy.ts';
import { readModels } from '../../server/models/portable.ts';
import { speechService } from '../../server/models/speech.ts';
import { speechAnswer } from '../../server/models/heads.ts';
import { answerMoves, answerRound, answerStory, samples, sureness, type Named } from './answers.ts';

const PORT = Number(process.env.PORT) || 5190, SPEECH = process.env.SPEECH_MODEL_URL || 'http://127.0.0.1:8000';
const shelf = verified(readModels());
if (!shelf.models.length) {
    console.error('No model files in the folder "models". Start this from the main folder of the project. models/README.md says where the files come from.');
    process.exit(1);
}
for (const { file, why } of shelf.refused) console.error(`Refused: ${file}: ${why}`);
const speechReady = () => fetch(new URL('/health', SPEECH), { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false);

const names: Record<string, string> = { speech: 'Speech', movement: 'Movement', touch: 'Touch', story: 'Story', attention: 'Attention', looking: 'Looking', dyslexia: 'Reading' };
const results = samples(shelf);
console.log(`\n${shelf.models.length} model files loaded, and each one gives the same answers here as after its training.\n`);
for (const s of results) console.log(`${s.ok ? 'as expected ' : 'DIFFERENT   '} ${names[s.head].padEnd(10)} ${s.what.padEnd(48)} ${s.got}${sureness(s.named) && ` (${sureness(s.named)})`}${s.ok ? '' : `, expected: ${s.expect}`}`);
const right = results.filter(s => s.ok).length;
console.log(`\n${right} of ${results.length} samples came out as expected. Movement uses body points of real children from the study. All other samples are made up,`);
console.log('so this shows that the models work, not how often they are right about real children.');
console.log('Looking: only the sums on its looks are checked here. The eye model itself runs in the browser, on the page.');
console.log(await speechReady() ? 'Speech: the speech service is running.' : 'Speech: not checked, because the speech service is not running. Start it in another window: python ml/speech_service/start.py');
if (process.argv.includes('--once')) process.exit(right === results.length && !shelf.refused.length ? 0 : 1);

// ---------- The page ----------

const MOST = 20_000_000;
async function bodyOf(req: IncomingMessage) {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of req) {
        size += part.length;
        if (size > MOST) throw new Error('too large');
        parts.push(part);
    }
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
async function answer(path: string, req: IncomingMessage): Promise<unknown> {
    if (path === '/check/about') {
        const right = Object.fromEntries(Object.entries(ACCURACY).map(([head, { right, on }]) => [head, { right, on, counts: counts(head as never) }]));
        return { samples: results, speech: await speechReady(), right };
    }
    const body = await bodyOf(req);
    let named: Named[];
    if (path === '/check/round') named = answerRound(shelf, body);
    else if (path === '/check/story') named = answerStory(shelf, String(body.text));
    else if (path === '/check/moves') named = answerMoves(shelf, body.turns);
    else if (path === '/check/speech') {
        const reply = await speechService(SPEECH)!(Buffer.from(body.audio, 'base64'), body.mimeType, body.text);
        named = [{ head: 'speech', answer: reply ? speechAnswer(reply) : { state: 'no_answer', model: '', output: { reason: 'too_few' } } }];
    } else return null;
    return named.map(n => ({ ...n, sure: sureness(n) }));
}

const [{ createServer }, { default: react }] = await Promise.all([import('vite'), import('@vitejs/plugin-react')]);
const site = await createServer({
    configFile: false, appType: 'mpa', logLevel: 'warn', cacheDir: 'node_modules/.vite-model-check',
    // The camera is allowed only on this computer's own address
    server: { host: '127.0.0.1', port: PORT, strictPort: true, watch: null, hmr: false },
    optimizeDeps: { entries: ['tests/model-check/page.tsx'] },
    plugins: [react(), {
        name: 'model-check',
        configureServer(server) {
            server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
                const [path] = (req.url ?? '/').split('?');
                if (path === '/') req.url = '/tests/model-check/index.html';
                if (!path.startsWith('/check/')) return next();
                const say = (status: number, body: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
                answer(path, req).then(found => say(found ? 200 : 404, found), err => say(400, { error: (err as Error).message }));
            });
        }
    }]
});
try {
    await site.listen();
} catch (err) {
    console.error(`\nThe page could not start: ${(err as Error).message}. Is it running already in another window?`);
    process.exit(1);
}
console.log(`\nNow try them yourself: open http://127.0.0.1:${PORT} in Chrome or Edge. Nothing is saved. Press Ctrl+C here to stop.\n`);
