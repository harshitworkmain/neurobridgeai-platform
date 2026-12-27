/** The older public demo, over HTTP on a database in memory: every child of the table from the questionnaire to the PDF. */
import type { Server } from 'node:http';
import express from 'express';
import { check, table, toCsv } from './tables.ts';

const MODULE_OF: Record<string, string[]> = { High: ['High'], Medium: ['High', 'Medium'] };

export async function demo(only = Infinity) {
    const { addDemo } = await import('../../server/demo/index.js');
    const app = express();
    app.use(express.json({ limit: '10mb' }));
    addDemo(app);
    const server = await new Promise<Server>(done => { const it = app.listen(0, '127.0.0.1', () => done(it)); }), base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    async function call(token: string | null, method: string, path: string, body?: unknown) {
        const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
        const bytes = Buffer.from(await res.arrayBuffer());
        let data: any = bytes;
        try { data = JSON.parse(bytes.toString()); } catch { /* a PDF */ }
        return { status: res.status, data };
    }
    const c = (area: string, id: string, what: string, expected: unknown, actual: unknown) => check(`Older demo: ${area}`, id, what, expected, actual);
    const clinician = (await call(null, 'POST', '/api/auth/clinician', { code: 'open sesame' })).data.token as string;
    const results: Record<string, unknown>[] = [], rows = table('children').slice(0, only);
    for (const r of rows) {
        const { data: { token, user } } = await call(null, 'POST', '/api/auth/register', { name: r.name, email: `${r.id}@example.org`, password: 'long enough', age_string: `${r.years} years` });
        const answers = Object.fromEntries(Array.from({ length: 10 - Number(r.unanswered) }, (_, i) => [`q${i + 1}`, i < Number(r.concerns) ? 'no' : 'yes']));
        const { data: saved } = await call(token, 'POST', '/api/screenings', { attention_series: Array.from({ length: 60 }, (_, i) => 50 + 40 * Math.sin(i)), session_duration: 60, questionnaire_responses: answers });
        c('screening', r.id, `${r.condition}: advice`, r.expect_advice, saved.triage?.level);
        const { data: { plan } } = await call(token, 'GET', '/api/therapy-plan');
        const high = plan?.domains.filter((d: any) => d.priority === 'High').length;
        // Three or more concerns in the first questions always reach one area fully only with q3, so just the direction is checked here. rules.ts checks every pattern.
        c('activity plan', r.id, `${r.condition}: a concern leads to at least one area above "Low"`, Number(r.concerns) > 0, plan?.domains.some((d: any) => MODULE_OF.Medium.includes(d.priority)));
        const accuracy = Number(r.right);
        const levels = [];
        for (let i = 0; i < 3; i++) levels.push((await call(token, 'POST', '/games/session', { game_id: 'memory_match', accuracy_score: accuracy, duration_seconds: 60, level: 1 })).data.difficulty_adjustment);
        c('games', r.id, `${r.condition}: the level after three rounds at ${Math.round(accuracy * 100)}%`, accuracy >= 0.8 ? 'up' : accuracy <= 0.4 ? 'down' : 'hold', levels.at(-1));
        const { data: today } = await call(token, 'GET', `/therapy/today/${user.id}`);
        const task = today.tasks?.[0];
        await call(token, 'POST', '/therapy/complete', { task_id: task?.id ?? task?.task_id, duration_minutes: 10 });
        c('activity plan', r.id, `${r.condition}: one activity ticked off today`, 1, (await call(token, 'GET', `/therapy/today/${user.id}`)).data.completionSummary?.completed);
        const pdf = await call(token, 'GET', `/reports/patient/${user.id}`);
        // Without a result there is nothing to report, and the page says to answer the questions first
        c('report', r.id, `${r.condition}: the PDF`, r.expect_advice === 'incomplete' ? [404, 'no file'] : [200, '%PDF'], [pdf.status, Buffer.isBuffer(pdf.data) ? pdf.data.subarray(0, 4).toString() : 'no file']);
        c('report', r.id, `${r.condition}: a stranger cannot open it`, true, [401, 403].includes((await call(null, 'GET', `/reports/patient/${user.id}`)).status));
        results.push({ id: r.id, condition: r.condition, advice: saved.triage?.level, areas_high: high, minutes_a_day: plan?.total_daily_minutes, level_change: levels.at(-1), pdf_bytes: Buffer.isBuffer(pdf.data) ? pdf.data.length : 0 });
    }
    // The clinician sends a whole table of families at once
    const families = rows.map(r => ({ name: r.name, age: r.years, email: `bulk-${r.id}@example.org` })).concat([{ name: 'Khan, Aisha', age: '5', email: 'comma@example.org' }, { name: 'Again', age: '5', email: 'comma@example.org' }, { name: '', age: '5', email: 'none@example.org' }]);
    const { status: bulkStatus, data: bulk } = await call(clinician, 'POST', '/clinic/bulk-upload', { csv: toCsv(families) });
    c('bulk upload', 'U0', 'the clinician may upload', 200, bulkStatus === 200 ? 200 : [bulkStatus, bulk]);
    c('bulk upload', 'U1', 'every family of the file, without the one that came twice and the one with no name', [families.length - 2, 2], [bulk.success_count, bulk.error_count]);
    c('bulk upload', 'U2', 'a name with a comma stays whole', 'Khan, Aisha', bulk.created?.find((u: any) => u.email === 'comma@example.org')?.name ?? 'not found');
    c('bulk upload', 'U3', 'a family cannot upload', true, [401, 403].includes((await call(null, 'POST', '/clinic/bulk-upload', { csv: 'name\nX' })).status));
    const list = (await call(clinician, 'GET', '/clinician/worklist')).data;
    c('worklist', 'L1', 'the clinician\'s list holds the families with urgent advice', true, JSON.stringify(list).includes('Rohan'));
    server.closeAllConnections(); server.close();
    return results;
}
