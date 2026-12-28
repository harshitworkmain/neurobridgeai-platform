/** Small pieces that need no database or browser. */
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { exchange, leave, relays } from '../../server/api/calls.ts';
import { describe, file } from '../../server/api/describe.ts';
import { families } from '../../server/research/export.ts';
import { repeatTest, steadiness, type RoundRow } from '../../server/research/repeat.ts';
import { healthRecord } from '../../src/portal/fhir.ts';
import { judge } from '../../src/portal/loudness.ts';

test('a call: messages reach the other side once, a reload takes over, silence means gone', () => {
    const [visit, a, a2, b] = [randomUUID(), 'a', 'a2', 'b'];
    const offer = { type: 'offer' as const, sdp: 'x' };
    assert.equal(exchange(visit, 'family', a, -1, [], null, 0).other, null);
    assert.equal(exchange(visit, 'professional', b, -1, [offer], a, 1000).other, a);
    const got = exchange(visit, 'family', a, 0, [], b, 2000);
    assert.equal(got.inbox!.length, 1);
    assert.equal(exchange(visit, 'family', a, 0, [], b, 2100).inbox!.length, 1, 'sent again until it is confirmed');
    assert.equal(exchange(visit, 'family', a, got.inbox![0].n, [], b, 2200).inbox!.length, 0);

    assert.equal(exchange(visit, 'family', a2, -1, [], null, 3000).other, b);
    assert.deepEqual(exchange(visit, 'family', a, 0, [], b, 3100), { replaced: true });
    exchange(visit, 'professional', b, 0, [offer], a, 3200);
    assert.equal(exchange(visit, 'family', a2, 0, [], b, 3300).inbox!.length, 0, 'a message for the closed page is dropped');
    leave(visit, 'family', a);
    assert.equal(exchange(visit, 'professional', b, 0, [], a2, 3400).other, a2, 'the old page cannot end the new one');
    assert.equal(exchange(visit, 'professional', b, 0, [], a2, 30_000).other, null);
    // After a server restart both simply carry on
    assert.equal(exchange(randomUUID(), 'family', a, 5, [], b).replaced, false);
});

test('the relay password is made fresh, ends after 6 hours, and never shows the secret', () => {
    const [relay] = relays({ TURN_URLS: 'turn:a.example, turns:b.example', TURN_SECRET: 'top' }, 1_000_000) as { urls: string[]; username: string; credential: string }[];
    assert.deepEqual(relay.urls, ['turn:a.example', 'turns:b.example']);
    assert.equal(relay.username.split(':')[0], String(1000 + 6 * 3600));
    assert.equal(relay.credential, createHmac('sha1', 'top').update(relay.username).digest('base64'));
    assert.ok(!JSON.stringify(relay).includes('top'));
    assert.deepEqual(relays({}), [{ urls: ['stun:stun.l.google.com:19302'] }]);
});

test('the API description matches the routes (run npm run docs:api after a change)', () => {
    assert.equal(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), describe());
});

test('families joined through any shared guardian stay one, whatever the order', () => {
    const link = (child: string, person: string, made: number) => ({ child, person, made: new Date(made) });
    const links = [link('c1', 'p1', 3), link('c2', 'p2', 1), link('c2', 'p1', 1), link('c3', 'p2', 2), link('c4', 'p9', 0)];
    for (const list of [links, [...links].reverse()]) {
        const family = families(list);
        assert.deepEqual(['c1', 'c2', 'c3', 'c4', 'c5'].map(family), ['c2', 'c2', 'c2', 'c4', 'c5']);
    }
});

test('steadiness: known answers, and only fair pairs of rounds', () => {
    assert.equal(steadiness([[1, 1], [2, 2], [3, 3]]).icc, 1);
    // Worked by hand: between = 2, within = 1, so (2 - 1) / (2 + 1)
    const { icc, error } = steadiness([[0, Math.SQRT2], [Math.SQRT2, 2 * Math.SQRT2]]);
    assert.ok(Math.abs(icc! - 1 / 3) < 1e-9 && Math.abs(error! - 1) < 1e-9);
    assert.equal(steadiness([[1, 2]]).icc, null);
    const r = (child: string, day: number, value: number, extra = {}): RoundRow => ({ child, day, game: 'memory', gameVersion: 1, mode: 'measure', level: value, seed: 1, endReason: 'finished', helped: false, events: [], ...extra });
    const rounds = [r('a', 0, 1), r('a', 0, 9), r('a', 5, 1), r('b', 1, 2), r('b', 3, 9, { helped: true }), r('b', 9, 2), r('c', 0, 3), r('c', 60, 3), r('d', 0, 1, { mode: 'play' }), r('d', 2, 1)];
    assert.deepEqual(repeatTest(rounds, x => ({ level: x.level, empty: null })), [{ number: 'memory v1: level', pairs: 2, icc: 1, error: 0 }]);
});

test('the sound check: clear speech passes, and quiet, broken and noisy ones do not', () => {
    const rate = 16_000;
    const sound = (level: (t: number) => number) => Float32Array.from({ length: rate * 2 }, (_, i) => Math.max(-1, Math.min(1, level(i / rate) * Math.sin(i / 5))));
    assert.equal(judge(sound(t => t > 0.5 && t < 1.2 ? 0.4 : 0.002), rate), null);
    assert.equal(judge(sound(() => 0.003), rate), 'quiet');
    assert.equal(judge(sound(t => t > 0.5 && t < 1.2 ? 3 : 0), rate), 'loud');
    assert.equal(judge(sound(t => t > 0.5 && t < 1.2 ? 0.4 : 0.25), rate), 'noisy');
    assert.equal(judge(new Float32Array(0), rate), 'quiet');
});

test('the FHIR file: every reference leads somewhere, and an unreviewed result stays preliminary', () => {
    const id = () => randomUUID();
    const result = { id: id(), resultId: id(), createdAt: '2026-01-02T03:04:05.000Z', advice: 'urgent' as const, instrument: 'demo-10', instrumentVersion: '2', scorer: 'rules', scorerVersion: '3.0', answers: { q1: 'no' as const }, areas: null, parts: null, answeredBy: 'P', reviews: [] };
    const bundle = healthRecord({
        child: { id: id(), name: 'Test', birthMonth: '2022-05-01', mine: true, deleteOn: null, homeLanguages: ['hi'], packs: [], guardians: [], diagnoses: [{ id: id(), codeSystem: 'icd-11', code: '6A02', label: 'Autism', diagnosedOn: null }] },
        results: [result, { ...result, id: id(), resultId: id(), instrument: 'new', answers: { s1: 'slightly_agree' }, reviews: [{ id: 1, verdict: 'agree', note: '', at: result.createdAt, by: 'Dr' }] }],
        instruments: {
            'demo-10': { questions: ['q1', 'q2'].map(id => ({ id, domain: null, idea: null, concernIf: 'no', text: { en: 'A?', hi: 'अ?' } })) },
            new: { questions: [{ id: 's1', domain: 'social', idea: null, concernIf: 'agree', text: { en: 'C.', hi: 'स' } }] }
        },
        measured: [{ id: id(), key: 'memory', at: result.createdAt, numbers: [['pairs', 3], ['firstTapMs', null]] }], marks: [{ id: id(), item: 'cat', createdAt: result.createdAt, mark: 'not_yet' }],
        consents: [{ id: 2, purpose: 'care', granted: false, givenAt: result.createdAt, eyes: false }, { id: 1, purpose: 'care', granted: true, givenAt: result.createdAt, eyes: false }]
    });
    const urls = bundle.entry!.map(e => e.fullUrl!);
    assert.equal(new Set(urls).size, urls.length);
    assert.ok(urls.every(u => /^urn:uuid:[0-9a-f-]{36}$/.test(u)));
    for (const [, reference] of JSON.stringify(bundle).matchAll(/"reference":"([^"]+)"/g)) assert.ok(urls.includes(reference));
    const of = (type: string) => bundle.entry!.map(e => e.resource as any).filter(r => r.resourceType === type);
    assert.deepEqual(of('RiskAssessment').map(r => r.status), ['preliminary', 'final']);
    assert.deepEqual(of('Consent').map(r => [r.status, r.provision.type]), [['active', 'deny'], ['inactive', 'permit']]);
    assert.equal(of('QuestionnaireResponse')[0].item[1].answer, undefined);
    assert.deepEqual(of('QuestionnaireResponse').map(r => r.item[0].answer), [[{ valueBoolean: false }], [{ valueString: 'slightly agree' }]]);
    assert.equal(of('Patient')[0].birthDate, '2022-05');
});
