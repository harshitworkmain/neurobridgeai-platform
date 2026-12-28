/** Looking around without an account, over HTTP. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Server } from 'node:http';
import express from 'express';
import { guestApi } from '../../server/guest.ts';
import { fixtures, shelfOf } from '../support/models.ts';

type Person = { id: string; key: string };
type Guest = { parent: Person; therapist: Person; until: number };
const guests = guestApi({ shelf: shelfOf(fixtures()), speech: false } as never, { startsAnHour: 4 });
let server: Server, base: string, one: Guest, two: Guest;

async function call(key: string | null, method: string, path: string, body?: unknown) {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(key && { Authorization: `Bearer ${key}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, data: await res.json() as any };
}
const get = async (who: Person, path: string) => {
    const { status, data } = await call(who.key, 'GET', `/v2${path}`);
    assert.equal(status, 200, `${path}: ${JSON.stringify(data)}`);
    return data;
};
before(async () => {
    server = express().use(guests).listen(0);
    await new Promise(done => server.once('listening', done));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    [one, two] = (await Promise.all(['en', 'hi'].map(locale => call(null, 'POST', '/start', { locale })))).map(r => r.data);
});
after(async () => { server.close(); await guests.close(); });

test('a guest sees the same made-up child as the parent and as the therapist', async () => {
    const [child] = (await get(one.parent, '/children')), [seen] = (await get(one.therapist, '/children'));
    assert.equal(child.id, seen.id);
    const [plan, visits, results, [row]] = await Promise.all([get(one.parent, `/children/${child.id}/plan`), get(one.parent, `/children/${child.id}/appointments`), get(one.parent, `/children/${child.id}/assessments`), get(one.therapist, '/worklist')]);
    assert.deepEqual([plan.goals.length, visits.length, results.length, row.attention, row.toSign], [1, 2, 2, 'urgent', true]);
});

test('the access rules are the real ones, and one guest cannot reach another', async () => {
    const mine = (await get(one.parent, '/children'))[0].id, theirs = (await get(two.parent, '/children'))[0].id;
    assert.notEqual(mine, theirs);
    for (const person of [one.parent, one.therapist]) assert.equal((await call(person.key, 'GET', `/v2/children/${theirs}`)).status, 404);
    assert.equal((await call(one.parent.key, 'POST', `/v2/children/${mine}/diagnoses`, { codeSystem: 't', code: '1', label: 'x', diagnosedOn: null })).status, 403);
    assert.equal((await call(one.parent.key, 'POST', `/v2/children/${mine}/goals`, { title: 'Our own', detail: '' })).status, 200);
});

test('no key, a made-up key and video calls are refused', async () => {
    const child = (await get(one.parent, '/children'))[0].id, visit = (await get(one.parent, `/children/${child}/appointments`))[0].id;
    for (const key of [null, 'made-up']) assert.equal((await call(key, 'GET', '/v2/me')).status, 401);
    for (const end of ['call', 'call/', 'CALL']) assert.equal((await call(one.parent.key, 'POST', `/v2/children/${child}/appointments/${visit}/${end}`, {})).status, 403);
    assert.equal((await call(one.parent.key, 'GET', '/other')).status, 404);
});

test('a guest can store only so much, and starts are limited', async () => {
    const big = { text: 'x'.repeat(900_000) };
    let last = 0;
    for (let i = 0; i < 25 && last !== 413; i++) last = (await call(two.parent.key, 'POST', '/v2/children', big)).status;
    assert.equal(last, 413);
    assert.equal((await call(two.therapist.key, 'POST', '/v2/children', big)).status, 413, 'both sides share one allowance');
    assert.equal((await call(one.parent.key, 'GET', '/v2/me')).status, 200);
    const starts = [];
    for (let i = 0; i < 3; i++) starts.push((await fetch(`${base}/start`, { method: 'POST' })).status);
    assert.deepEqual(starts, [200, 200, 429]);
});
