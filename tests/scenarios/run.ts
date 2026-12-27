/**
 * Feeds the tables in tests/scenarios/data through the whole platform and writes down what came out:
 *   npm run test:scenarios                         everything, about two minutes
 *   npm run test:scenarios -- children access      only these parts
 *   LIMIT=3 npm run test:scenarios                 only the first rows, to try a change
 *   PUBLIC_DATA=folder npm run test:scenarios      also real people from public studies (see public.py)
 * It uses databases in memory only. The trained models are used if they are in models/, else small made-up ones, and the summary says which.
 */
import './env.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as signedIn from './signed-in.ts';
import { demo } from './demo.ts';
import { models } from './models.ts';
import { publicRows } from './public.ts';
import { rules } from './rules.ts';
import { checks, RESULTS, save } from './tables.ts';
import { world } from './world.ts';

const only = process.argv.slice(2), limit = Number(process.env.LIMIT) || Infinity, w = await world(), took: Record<string, number> = {};
const crashed: string[] = [];
async function part(name: string, run: () => unknown) {
    if (only.length && !only.includes(name)) return;
    const start = Date.now(), before = checks.length;
    try {
        const made = await run();
        if (Array.isArray(made) && made.length) save(RESULTS, name, made);
    } catch (err) { crashed.push(name); console.error(`${name} stopped:`, err); }
    took[name] = (Date.now() - start) / 1000;
    const own = checks.slice(before);
    console.log(`${name}: ${own.filter(c => c.pass).length} of ${own.length} as expected, ${took[name].toFixed(1)} s`);
}
await part('rules', rules);
await part('children', async () => (await signedIn.children(w, limit)).results);
await part('access', () => signedIn.access(w));
await part('calendar', () => signedIn.calendar(w));
await part('plan', () => signedIn.plan(w));
await part('speech', () => signedIn.speech(w));
await part('community', () => signedIn.community(w));
await part('broken', async () => { console.log(`${await signedIn.broken(w)} broken requests sent`); });
await part('models', async () => { await models(w); });
await part('jobs', () => signedIn.jobs(w));
await part('demo', () => demo(limit));
if (process.env.PUBLIC_DATA) {
    // A database of its own, so real reaction times are compared only with one another
    const own = await world();
    await part('public', () => publicRows(own, process.env.PUBLIC_DATA!, limit));
    own.close();
}
w.close();

const areas = [...new Set(checks.map(c => c.area))], failed = checks.filter(c => !c.pass);
save(RESULTS, 'checks', checks);
mkdirSync(RESULTS, { recursive: true });
writeFileSync(join(RESULTS, 'summary.json'), JSON.stringify({
    ran: new Date().toISOString(), models: w.trained ? 'trained' : 'small made-up ones', parts: only.length ? only : 'all', checks: checks.length, asExpected: checks.length - failed.length, crashed,
    areas: areas.map(area => ({ area, checks: checks.filter(c => c.area === area).length, asExpected: checks.filter(c => c.area === area && c.pass).length }))
}, null, 2) + '\n');
for (const f of failed.slice(0, 80)) console.log(`✗ ${f.area} ${f.id}: ${f.scenario}\n    expected ${f.expected}\n    got      ${f.actual}`);
console.log(`\n${checks.length - failed.length} of ${checks.length} as expected${crashed.length ? `, stopped early: ${crashed.join(', ')}` : ''}. Results in ${RESULTS}`);
process.exit(failed.length || crashed.length ? 1 : 0);
