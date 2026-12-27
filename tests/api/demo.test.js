/** Starts the public demo over HTTP on a database in memory and checks who may do what, and that its numbers are right. */
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import express from 'express';

Object.assign(process.env, { DEMO_DATABASE: ':memory:', CLINICIAN_ACCESS_CODE: 'open sesame', JWT_SECRET: 'test' });
const { default: db } = await import('../../server/demo/db.js');
const { addDemo } = await import('../../server/demo/index.js');
const { weeklyReport } = await import('../../server/demo/engines/emailEngine.js');
const { runDailyReminders, runWeeklyDigest, resetOldStreaks } = await import('../../server/demo/scheduler.js');

let server, base;
const people = {};
async function call(who, method, path, body) {
    const res = await fetch(base + path, {
        method, headers: { 'Content-Type': 'application/json', ...(people[who] && { Authorization: `Bearer ${people[who].token}` }) },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await res.text();
    return { status: res.status, data: text.startsWith('{') ? JSON.parse(text) : text };
}
const ok = async (...args) => {
    const res = await call(...args);
    assert.equal(res.status, 200, `${args[1]} ${args[2]}: ${JSON.stringify(res.data)}`);
    return res.data;
};
const ago = days => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
const ahead = days => new Date(Date.now() + days * 86_400_000).toISOString();
const answers = concerns => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`q${i + 1}`, i < concerns ? 'no' : 'yes']));
const screening = concerns => ({ attention_series: [], session_duration: 0, questionnaire_responses: answers(concerns) });

before(async () => {
    const app = express();
    app.use(express.json());
    addDemo(app);
    await new Promise(done => { server = app.listen(0, '127.0.0.1', done); });
    base = `http://127.0.0.1:${server.address().port}`;
    people.clinician = { token: (await ok(null, 'POST', '/api/auth/clinician', { code: 'open sesame' })).token };
});
after(() => server.close());
let count = 0;
beforeEach(async () => {
    for (const name of ['anu', 'bilal']) {
        const { token, user } = await ok(null, 'POST', '/api/auth/register', { name, email: `${name}${count++}@example.org`, password: 'long enough' });
        people[name] = { token, id: user.id };
    }
});

test('a family cannot write into another family\'s record', async () => {
    const { anu, bilal } = people;
    const visit = await ok('anu', 'POST', '/appointments', { patient_id: anu.id, clinician_id: anu.id, scheduled_at: ahead(3) });
    const refused = {
        goal: ['POST', '/goals', { user_id: anu.id, title: 'Not mine' }],
        consent: ['POST', '/api/consent', { user_id: anu.id, consent_type: 'screening', consent_given: true }],
        visit: ['POST', '/appointments', { patient_id: anu.id, clinician_id: bilal.id, scheduled_at: ahead(1) }],
        'visit in their calendar': ['POST', '/appointments', { patient_id: bilal.id, clinician_id: anu.id, scheduled_at: ahead(1) }],
        status: ['PATCH', `/appointments/${visit.id}/status`, { status: 'cancelled' }],
        notes: ['POST', '/session-notes', { appointment_id: visit.id, clinician_id: bilal.id, patient_id: anu.id, content: 'Not mine' }],
        'check for missed visits': ['POST', '/teleconsult/check-missed', {}]
    };
    for (const [what, [method, path, body]] of Object.entries(refused)) {
        for (const prefix of ['', ...(path.startsWith('/api') ? [] : ['/api/v1'])]) {
            for (const who of ['bilal', null]) assert.ok([401, 403, 404].includes((await call(who, method, prefix + path, body)).status), `${who} ${what} ${prefix}`);
        }
    }
    assert.equal((await ok('anu', 'GET', `/goals/${anu.id}`)).goals.length, 0);
    assert.equal((await ok('anu', 'GET', `/consent/status/${anu.id}`)).consents.screening.given, false);
    const { appointments } = await ok('anu', 'GET', `/appointments/user/${anu.id}`);
    assert.deepEqual(appointments.map(a => [a.id, a.status]), [[visit.id, 'scheduled']]);
    assert.equal((await ok('anu', 'GET', `/session-notes/patient/${anu.id}`)).notes.length, 0);
});

test('a family writes in its own record, and a clinician in any but never gives consent for a family', async () => {
    const { anu } = people;
    await ok('anu', 'POST', '/goals', { title: 'Mine' });
    await ok('clinician', 'POST', '/goals', { user_id: anu.id, title: 'From the clinician' });
    assert.equal((await ok('anu', 'GET', `/goals/${anu.id}`)).goals.length, 2);
    assert.equal((await call('clinician', 'POST', '/goals', { user_id: 99_999, title: 'Nobody' })).status, 404);
    await ok('anu', 'POST', '/api/consent', { consent_type: 'screening', consent_given: true });
    assert.equal((await call('clinician', 'POST', '/api/consent', { user_id: anu.id, consent_type: 'screening', consent_given: true })).status, 403);
    const visit = await ok('anu', 'POST', '/appointments', { patient_id: anu.id, clinician_id: anu.id, scheduled_at: ahead(3) });
    await ok('clinician', 'POST', '/session-notes', { appointment_id: visit.id, clinician_id: anu.id, patient_id: anu.id, content: 'Went well' });
    await ok('clinician', 'PATCH', `/appointments/${visit.id}/status`, { status: 'completed' });
    // Notes belong to the visit's own child
    assert.notEqual((await call('clinician', 'POST', '/session-notes', { appointment_id: visit.id, clinician_id: anu.id, patient_id: people.bilal.id, content: 'x' })).status, 200);
});

test('a visit needs a real date to come and a real person', async () => {
    const { anu } = people;
    const book = extra => call('anu', 'POST', '/appointments', { patient_id: anu.id, clinician_id: anu.id, scheduled_at: ahead(2), ...extra });
    for (const extra of [{ scheduled_at: 'tomorrow-ish' }, { scheduled_at: ago(2) }, { scheduled_at: '2026-02-31T25:00' }, { duration_minutes: -30 }, { duration_minutes: 'long' }]) {
        assert.equal((await book(extra)).status, 400, JSON.stringify(extra));
    }
    assert.equal((await book()).status, 200);
    assert.equal((await call('clinician', 'POST', '/appointments', { patient_id: 99_999, clinician_id: anu.id, scheduled_at: ahead(2) })).status, 400);
});

test('a visit nobody came to raises one alert, which stays away once a clinician has dealt with it', async () => {
    const { anu } = people;
    const { lastInsertRowid } = db.prepare("INSERT INTO appointments (patient_id, clinician_id, scheduled_at) VALUES (?, ?, ?)").run(anu.id, anu.id, ago(1).replace(' ', 'T') + '.000Z');
    const alerts = async () => (await ok('anu', 'GET', `/alerts/${anu.id}`)).alerts.filter(a => a.type === 'missed_appointment').length;
    for (let i = 0; i < 2; i++) await ok('clinician', 'POST', '/teleconsult/check-missed');
    assert.equal(await alerts(), 1);
    await ok('clinician', 'POST', `/alerts/user/${anu.id}/resolve-all`);
    await ok('clinician', 'POST', '/teleconsult/check-missed');
    assert.equal(await alerts(), 0);
    assert.equal(db.prepare('SELECT status FROM appointments WHERE id = ?').get(lastInsertRowid).status, 'missed');
});

test('the latest consent counts, also within one second', async () => {
    const { anu } = people;
    for (const given of [true, false, true, false]) {
        await ok('anu', 'POST', `/consent/${given ? 'grant' : 'revoke'}`, { consent_type: 'games_camera' });
        assert.equal((await ok('anu', 'GET', `/consent/status/${anu.id}`)).consents.games_camera.given, given);
    }
});

test('reminders list the families with no screening for a week', async () => {
    const { anu, bilal } = people;
    await ok('anu', 'POST', '/api/screenings', screening(0));
    await ok('bilal', 'POST', '/api/screenings', screening(0));
    db.prepare('UPDATE screenings SET timestamp = ? WHERE user_id = ?').run(ago(9), bilal.id);
    const waiting = async () => (await ok('clinician', 'GET', '/reminders/pending')).reminders.map(r => r.user_id);
    assert.ok((await waiting()).includes(bilal.id));
    assert.ok(!(await waiting()).includes(anu.id));
    // Dismissed means dismissed: the same gap does not come back at the next look
    await ok('clinician', 'POST', `/reminders/${bilal.id}/dismiss`);
    assert.ok(!(await waiting()).includes(bilal.id));
});

test('the week in the digest is seven full days', async () => {
    const { anu } = people;
    const add = days => db.prepare("INSERT INTO game_sessions (user_id, game_id, duration_seconds, accuracy_score, started_at) VALUES (?, 'memory_match', 60, 0.5, ?)").run(anu.id, ago(days));
    [0.1, 6.98, 7.02, 13.98, 14.02].forEach(add);
    const { digest } = await ok('anu', 'GET', `/digest/weekly/${anu.id}`);
    assert.equal(digest.games.total_sessions, 2);
    assert.equal(digest.games.accuracy_change, 0);
});

test('the jobs that run by the clock do their work', async () => {
    const { anu, bilal } = people;
    await ok('anu', 'POST', '/api/screenings', screening(4));
    await ok('bilal', 'POST', '/games/session', { game_id: 'memory_match', accuracy_score: 0.9 });
    const notes = (id, type) => db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND type = ?').get(id, type).n;
    runDailyReminders();
    assert.equal(notes(anu.id, 'therapy_reminder'), 1);
    assert.equal(notes(bilal.id, 'therapy_reminder'), 0);
    runWeeklyDigest();
    assert.equal(notes(bilal.id, 'weekly_digest'), 1);
    assert.equal(notes(anu.id, 'weekly_digest'), 0);
    const streak = () => db.prepare('SELECT streak_days FROM game_progress WHERE user_id = ?').get(bilal.id).streak_days;
    resetOldStreaks();
    assert.equal(streak(), 1);
    db.prepare('UPDATE game_progress SET last_played_at = ?, streak_days = 6 WHERE user_id = ?').run(ago(2), bilal.id);
    resetOldStreaks();
    assert.equal(streak(), 0);
});

test('levels follow the last rounds, also when they are saved within one second', async () => {
    const play = accuracy_score => ok('anu', 'POST', '/games/session', { game_id: 'memory_match', accuracy_score }).then(r => r.difficulty_adjustment);
    assert.deepEqual([await play(0.9), await play(0.9), await play(0.9)], ['hold', 'hold', 'up']);
    assert.deepEqual([await play(0.3), await play(0.3), await play(0.9)], ['hold', 'down', 'hold']);
});

test('a family that has not played for three days gets a game suggested', async () => {
    const { anu } = people;
    const suggested = async () => (await ok('anu', 'GET', `/games/recommendations/${anu.id}`)).recommendations.length;
    await ok('anu', 'POST', '/games/session', { game_id: 'memory_match', accuracy_score: 0.6 });
    assert.equal(await suggested(), 0);
    db.prepare('UPDATE game_sessions SET started_at = ? WHERE user_id = ?').run(ago(4), anu.id);
    assert.equal(await suggested(), 1);
    // Reading twice does not add the suggestion twice
    assert.equal(await suggested(), 1);
});

test('only checked posts are public, and an edit is checked like a new post', async () => {
    const post = body => call('anu', 'POST', '/community/posts', { category_id: 'parenting_tips', title: 'Mornings', content: 'We use pictures.', ...body });
    const { id, status } = (await post()).data;
    assert.equal(status, 'under_review');
    assert.equal((await call('bilal', 'GET', `/community/posts/${id}`)).status, 404);
    await ok('anu', 'GET', `/community/posts/${id}`);
    await ok('clinician', 'GET', `/community/posts/${id}`);
    await ok('clinician', 'POST', `/community/moderation/posts/${id}/approve`);
    await ok('bilal', 'GET', `/community/posts/${id}`);
    assert.equal((await call('anu', 'PATCH', `/community/posts/${id}`, { content: 'kill yourself' })).status, 400);
    await ok('anu', 'PATCH', `/community/posts/${id}`, { content: 'This miracle cure works, no doctor needed' });
    assert.equal((await call('bilal', 'GET', `/community/posts/${id}`)).status, 404);
    await ok('clinician', 'POST', `/community/moderation/posts/${id}/approve`);
    await ok('clinician', 'POST', `/community/posts/${id}/verify`);
    assert.equal((await ok('bilal', 'GET', `/community/posts/${id}`)).post.is_verified, 1);
    // An approval was for the old words
    await ok('anu', 'PATCH', `/community/posts/${id}`, { content: 'New words' });
    assert.equal((await ok('anu', 'GET', `/community/posts/${id}`)).post.is_verified, 0);
});

test('a banned family can no longer comment or edit, and ordinary words are not taken for insults', async () => {
    const { anu, bilal } = people;
    const { id } = await ok('anu', 'POST', '/community/posts', { category_id: 'parenting_tips', title: 'Sleep', content: 'Any ideas?' });
    await ok('clinician', 'POST', `/community/moderation/posts/${id}/approve`);
    const comment = content => call('bilal', 'POST', `/community/posts/${id}/comments`, { content });
    for (const kind of ['We are getting closer every day', 'He sleeps snugly now', 'Two small dumbbells helped']) assert.equal((await comment(kind)).data.status, 'active', kind);
    assert.equal((await comment('You are a loser')).data.status, 'hidden');
    db.prepare("UPDATE users SET account_status = 'banned' WHERE id IN (?, ?)").run(anu.id, bilal.id);
    assert.equal((await comment('Hello')).status, 400);
    assert.equal((await call('anu', 'PATCH', `/community/posts/${id}`, { content: 'Hello' })).status, 400);
});

test('words of crisis are noticed in a title and in a comment too', async () => {
    const { id } = await ok('anu', 'POST', '/community/posts', { category_id: 'daily_challenges', title: 'I feel hopeless', content: 'Long week.' });
    const read = async () => (await ok('anu', 'GET', `/community/posts/${id}`)).post;
    assert.equal((await read()).has_crisis_content, true);
    await ok('clinician', 'POST', `/community/moderation/posts/${id}/approve`);
    await ok('bilal', 'POST', `/community/posts/${id}/comments`, { content: 'I can\u2019t cope either' });
    assert.equal((await read()).comments[0].has_crisis_content, true);
});

test('odd input gets a clear refusal and never a broken number', async () => {
    const refused = [
        ['POST', '/api/auth/register', { name: 'x', email: 'x@example.org', password: 12345678 }], ['POST', '/api/auth/register', {}], ['POST', '/api/auth/login', {}],
        ['POST', '/api/therapy-progress', { completedTasks: 1, totalTasks: 0 }], ['POST', '/api/therapy-progress', { completedTasks: 5, totalTasks: 2 }],
        ['POST', '/games/session', { game_id: 'memory_match', accuracy_score: 7 }], ['POST', '/games/session', { game_id: 'memory_match', duration_seconds: -5 }], ['POST', '/games/session', { game_id: 'nope' }],
        ['POST', '/goals', { title: 'x', target_value: 'many' }], ['POST', '/goals', { title: { a: 1 } }], ['POST', '/goals', {}]
    ];
    for (const [method, path, body] of refused) {
        const res = await call('anu', method, path, body);
        assert.ok([400, 401, 404].includes(res.status), `${path} ${JSON.stringify(body)}: ${res.status} ${JSON.stringify(res.data)}`);
    }
    const same = { name: 'twin', email: 'twin@example.org', password: 'long enough' };
    await ok(null, 'POST', '/api/auth/register', same);
    assert.equal((await call(null, 'POST', '/api/auth/register', same)).status, 409);
});

test('the clinician pages show which way the answers are going', async () => {
    const { anu } = people;
    for (const concerns of [1, 3, 6, 9]) await ok('anu', 'POST', '/api/screenings', screening(concerns));
    const { summary } = await ok('clinician', 'GET', `/patient360/${anu.id}`);
    assert.equal(summary.risk_trend, 'worsening');
    const pdf = await call('anu', 'GET', `/reports/patient/${anu.id}`);
    assert.ok(pdf.data.startsWith('%PDF'));
});

test('a table of families may hold a name with a comma', async () => {
    const { success_count, created } = await ok('clinician', 'POST', '/clinic/bulk-upload', { csv: `name,age,email\n"Khan, Aisha",5,comma${count}@example.org\n"Ravi ""Bunty"" Rao", 6 ,\nMia,7,mia${count}@example.org` });
    assert.equal(success_count, 3);
    assert.deepEqual(created.map(u => [u.name, u.age]), [['Khan, Aisha', '5'], ['Ravi "Bunty" Rao', '6'], ['Mia', '7']]);
});

test('the weekly email goes to the family\'s address and counts only this week', async () => {
    const { anu } = people;
    await ok('anu', 'POST', '/api/screenings', screening(4));
    await ok('anu', 'POST', '/games/session', { game_id: 'memory_match', accuracy_score: 0.75 });
    const { tasks } = await ok('anu', 'GET', `/therapy/today/${anu.id}`);
    await ok('anu', 'POST', '/therapy/complete', { task_id: tasks[0].id ?? tasks[0].task_id, duration_minutes: 5 });
    db.prepare("INSERT INTO screenings (user_id, timestamp) VALUES (?, ?)").run(anu.id, ago(8));
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run('<b>Anu</b>', anu.id);
    const { to, text, html } = weeklyReport(anu.id);
    assert.equal(to, db.prepare('SELECT parent_email FROM users WHERE id = ?').get(anu.id).parent_email);
    assert.match(text, /: 1 screenings, 1 game sessions, 1\/\d+ therapy tasks/);
    assert.match(html, />75%</);
    assert.ok(!html.includes('<b>Anu'));
    // Without mail settings nothing leaves the server, and a visitor without a sign-in cannot ask for anybody's email
    assert.deepEqual(await ok('anu', 'POST', '/api/v1/email/weekly-report', {}), { success: true, sent: false, reason: 'not_initialized' });
    assert.equal((await call(null, 'POST', '/api/v1/email/weekly-report', {})).status, 401);
});
