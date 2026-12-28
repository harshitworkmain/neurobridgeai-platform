/** The signed-in app: every child of the table through every feature, then access, calendar, plan, broken input and the daily jobs. */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { PGlite } from '@electric-sql/pglite';
import { routes } from '../../server/api/routes.ts';
import { differences, makeBackup, restoreBackup } from '../../server/database/backup.ts';
import { deleteOldRecordings, deleteRequestedRecords } from '../../server/database/cleanup.ts';
import * as schema from '../../server/database/schema.ts';
import type { Database } from '../../server/database/session.ts';
import { memoryFiles } from '../../server/files.ts';
import { sendVisitReminders } from '../../server/jobs.ts';
import { scoreNew } from '../../server/models/score.ts';
import { researchFiles } from '../../server/research/export.ts';
import { healthRecord } from '../../src/portal/fhir.ts';
import { nextLevel, stateAt, type Game } from '../../src/portal/games/engine.ts';
import { said as answered } from '../support/answers.ts';
import { all as games } from '../support/games.ts';
import { play, type Played, type Skill } from './player.ts';
import { check, table, type Row } from './tables.ts';
import type { Person, World } from './world.ts';

const DAY = 86_400_000;
export const day = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
/** An hour of its own for every visit, because the one therapist of these tables can be in one place at a time */
let hour = 5000;
const slot = () => inHours(hour++);
const inHours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const SOUND = Buffer.alloc(200, 7).toString('base64');
const rowsOf = async (w: World, query: ReturnType<typeof sql>) => (await w.db.execute(query) as unknown as { rows: any[] }).rows;

export const visit = (answers: object) => ({ id: randomUUID(), packKey: 'autism', instrument: 'screen-4', answers, parts: { rounds: [], recordings: [] }, appVersion: 'scenario' });
export const round = (gameKey: string, level: number, seed: number, events: unknown[], extra: object = {}) => ({
    id: randomUUID(), gameKey, gameVersion: games[gameKey as keyof typeof games].version, mode: 'measure', level, levelReason: 'measure', seed, startedAt: new Date().toISOString(),
    endReason: 'finished', helped: false, device: { width: 820, height: 1100, pixelRatio: 2, touch: true, language: 'en', frameMs: 16.7 }, events, ...extra
});
const target = (extra = {}) => ({ title: 'K at the start', stage: 'practise', kind: 'word', language: 'en', items: ['cat', 'key'], ...extra });
const recording = (targetId: string, extra = {}) => ({ id: randomUUID(), targetId, item: 'cat', mimeType: 'audio/webm', durationMs: 900, helped: false, sound: SOUND, ...extra });

export async function newChild(w: World, who: Person, name = 'Test child', birthDate = '2020-01-15', languages = ['en']) {
    return (await w.ok(who, 'post', '/children', { name, birthDate, homeLanguages: languages, relationship: 'parent' })).id as string;
}
const skillOf = (r: Row): Skill => ({
    ...Object.fromEntries(['right', 'pace', 'uneven', 'missed', 'hasty', 'off', 'wobble', 'letsGo'].map(k => [k, Number(r[k])])), followed: r.camera !== 'no'
}) as Skill;

/** Rounds where the player's own count must equal what the game says about the round. */
const COUNTED = ['bubbles', 'listen', 'look', 'switch', 'rhyme', 'story', 'names'];

export type ChildResult = Record<string, unknown>;
/** One child from the first sign-in to the report. */
async function oneChild(w: World, r: Row, index: number): Promise<{ childId: string; parent: Person; result: ChildResult; rounds: Map<string, Played>; storyId: string | null }> {
    const area = 'Children', c = (what: string, expected: unknown, actual: unknown, pass?: boolean) => check(area, r.id, `${r.condition}: ${what}`, expected, actual, 'made-up', pass);
    const parent = await w.person(`Parent of ${r.name}`.slice(0, 100));
    const born = new Date(Date.now() - Number(r.years) * 365.25 * DAY).toISOString().slice(0, 10);
    const childId = await newChild(w, parent, r.name, born, r.languages.split(' ').filter(Boolean));
    c('the name comes back letter for letter', r.name, (await w.ok(parent, 'get', `/children/${childId}`)).name);

    // Without consent nothing can be written
    c('answers are refused before the family agrees to care', 403, (await w.call(parent, 'post', `/children/${childId}/assessments`, visit(answered(0)))).status);
    for (const purpose of ['care', 'voice', 'research']) await w.consent(parent, childId, purpose);
    if (r.camera !== 'no') await w.consent(parent, childId, 'camera');
    await w.share(parent, childId);
    if (r.diagnosis) {
        const [label, code] = r.diagnosis.split('|');
        await w.ok(w.clinician, 'post', `/children/${childId}/diagnoses`, { codeSystem: 'icd-11', code, label, diagnosedOn: Number(r.years) > 1 ? day(-100) : null });
    }

    const saved = await w.ok(parent, 'post', `/children/${childId}/assessments`, visit(answered(Number(r.concerns), Number(r.unanswered))));
    c('advice from the questionnaire', r.expect_advice, saved.advice);

    // Every game: one Measure round, then three Play rounds that follow the app's own rule for the next level
    const skill = skillOf(r), rounds = new Map<string, Played>(), device = { width: Number(r.width), height: Number(r.height), pixelRatio: 2, touch: r.touch === 'true', language: 'en', frameMs: 16.7 };
    const extra = { device, helped: r.helped === 'yes' };
    let unfinished = 0, wrongCount = 0, sent = 0;
    for (const game of Object.values(games) as Game<any>[]) {
        const own = game.key === 'letters' ? { ...skill, right: Number(r.letters) } : skill;
        const one = (mode: string, level: number, seed: number) => {
            const p = play(game, seed, level, own, device), state = stateAt(game, seed, level, p.events);
            if (!p.finished || !game.done(state)) unfinished++;
            const total = p.counted.right + p.counted.wrong;
            // What the player did, as the share the game should report. Naming counts only the pictures marked as not known.
            const share = game.key === 'names' ? 1 - p.counted.wrong / state.list.length : p.counted.right / (game.key === 'bubbles' ? state.bubbles.length : game.key === 'story' ? state.parts : total || 1);
            if (COUNTED.includes(game.key) && Math.abs(game.success(state) - share) > 1e-9) wrongCount++;
            if (Object.values(game.measures(state)).some(v => v !== null && !Number.isFinite(v))) wrongCount++;
            return { p, state, body: round(game.key, level, seed, p.events, { ...extra, mode, levelReason: mode === 'measure' ? 'measure' : 'right' }) };
        };
        const first = one('measure', game.measureLevel, 1000 + index);
        await w.ok(parent, 'post', `/children/${childId}/games`, first.body); sent++;
        rounds.set(game.key, first.p);
        if (game.measureOnly) continue;
        let level = nextLevel().level;
        const levels = [level];
        for (let i = 0; i < 3; i++) {
            const { state, body } = one('play', level, 5000 + index * 10 + i);
            await w.ok(parent, 'post', `/children/${childId}/games`, body); sent++;
            level = nextLevel({ level, success: game.success(state), finished: true, unscored: game.unscored }).level;
            levels.push(level);
        }
        if (r.condition === 'perfect and fast') c(`${game.key}: the level climbs`, [1, 2, 3, 4], levels);
        // Pairs can also be found by luck
        if (r.condition === 'answers nothing right' && !game.unscored && game.key !== 'memory') c(`${game.key}: the level never climbs`, [1, 1, 1, 1], levels);
    }
    c('every round of the 16 games comes to its end', 0, unfinished);
    c('right and wrong answers are counted as they were played', 0, wrongCount);
    c('every round is on the record', sent, (await w.ok(parent, 'get', `/children/${childId}/games`)).length);
    const last = await w.ok(w.clinician, 'get', `/children/${childId}/games`), look = last.find((g: any) => g.gameKey === 'look' && g.mode === 'measure');
    const replay = await w.ok(w.clinician, 'get', `/children/${childId}/games/${look.id}`);
    c('the therapist replays the same round, touch by touch', rounds.get('look')!.events.length, replay.events.length);
    const moves = last.find((g: any) => g.gameKey === 'moves' && g.mode === 'measure');
    const poses = (await w.ok(parent, 'get', `/children/${childId}/games/${moves.id}`)).events.filter((e: any) => e.type === 'pose').length;
    c('body points are kept only with the camera consent', r.camera !== 'no', poses > 0);
    if (r.camera === 'withdrawn') await w.consent(parent, childId, 'camera', false);

    let storyId: string | null = null;
    if (r.story) { storyId = randomUUID(); await w.ok(parent, 'post', `/children/${childId}/stories`, { id: storyId, sessionId: null, recordingId: null, language: r.story_language, body: r.story }); }

    // Plan, calendar, practice, notes, report
    const goal = await w.ok(w.clinician, 'post', `/children/${childId}/goals`, { title: `Goal for ${r.condition}`, detail: '' });
    const activity = await w.ok(w.clinician, 'post', `/children/${childId}/activities`, { goalId: goal.id, title: 'Take turns with a ball', timesAWeek: 3 });
    for (const feeling of ['easy', 'right', 'hard']) await w.ok(parent, 'post', `/children/${childId}/activity-logs`, { id: randomUUID(), activityId: activity.id, doneOn: day(0), feeling, note: '' });
    const plan = await w.ok(parent, 'get', `/children/${childId}/plan`);
    c('the family sees the goal, the activity and the three times it was done', [1, 1, 3], [plan.goals.length, plan.activities.length, plan.logs.length]);
    const { id: visitId } = await w.ok(parent, 'post', `/children/${childId}/appointments`, { accountId: w.clinician.id, startsAt: slot(), minutes: 30, place: 'clinic' });
    await w.ok(w.clinician, 'post', `/children/${childId}/appointments/${visitId}/notes`, { body: 'For the team only', forFamily: false });
    await w.ok(w.clinician, 'post', `/children/${childId}/appointments/${visitId}/notes`, { body: 'For the family', forFamily: true });
    const seenNotes = async (who: Person) => (await w.ok(who, 'get', `/children/${childId}/appointments`))[0].notes.length;
    c('of two visit notes the family sees one and the therapist both', [1, 2], [await seenNotes(parent), await seenNotes(w.clinician)]);
    const coming = (await w.ok(parent, 'get', '/appointments')) as { id: string; childName: string }[];
    c('the visit is on the family\'s first page', r.name, coming.find(a => a.id === visitId)?.childName);

    const [child, results, consents, { sets }, timeline] = await Promise.all([`/children/${childId}`, `/children/${childId}/assessments`, `/children/${childId}/consents`, '/instruments', `/children/${childId}/timeline`].map(p => w.ok(parent, 'get', p)));
    const measured = Object.values(games).map((g: Game<any>) => ({ id: randomUUID(), key: g.key, at: new Date().toISOString(), numbers: Object.entries(g.measures(stateAt(g, 1000 + index, g.measureLevel, rounds.get(g.key)!.events))) }));
    const bundle = healthRecord({ child, results, instruments: sets, measured, marks: [], consents });
    const known = new Set(bundle.entry!.map(e => e.fullUrl)), links = JSON.stringify(bundle).match(/"reference":"([^"]+)"/g) ?? [];
    c('the hospital file (FHIR) has no reference that leads nowhere', 0, links.filter(l => !known.has(l.slice(13, -1))).length);
    c('the hospital file holds the diagnoses on record', r.diagnosis ? 1 : 0, bundle.entry!.filter(e => e.resource!.resourceType === 'Condition').length);
    c('the timeline tells of the answers', true, timeline.some((t: any) => t.kind === 'answers' && t.text === r.expect_advice));
    return { childId, parent, rounds, storyId, result: { id: r.id, name: r.name.slice(0, 40), age: r.years, condition: r.condition, screen: r.screen, advice: saved.advice } };
}

/** What a head must say: 'done', or the reason why it says nothing. */
const said = (note: any) => !note ? 'no note' : note.state === 'done' ? 'done' : note.state === 'waiting' ? 'waiting' : note.output.reason;
const short = (note: any, text: (o: any) => string) => said(note) === 'done' ? text(note.output) : said(note);

export async function children(w: World, only = Infinity) {
    const rows = table('children').slice(0, only), saved: Awaited<ReturnType<typeof oneChild>>[] = [];
    for (const [i, r] of rows.entries()) saved.push(await oneChild(w, r, i));
    // The night job reads everything until nothing is left
    for (let i = 0; i < 40 && await scoreNew(w.db, w.files, w.scorer); i++);

    const ready = new Map<string, boolean>((await w.ok(w.clinician, 'get', '/models')).heads.map((h: any) => [h.head, h.ready]));
    const results: ChildResult[] = [];
    for (const [i, r] of rows.entries()) {
        const { childId, parent, result, rounds, storyId } = saved[i];
        const c = (what: string, expected: unknown, actual: unknown, pass?: boolean) => check('Models', r.id, `${r.condition}: ${what}`, expected, actual, 'made-up', pass);
        const answer = await w.ok(w.clinician, 'get', `/children/${childId}/model-notes`);
        c('a parent does not see model notes', 403, (await w.call(parent, 'get', `/children/${childId}/model-notes`)).status);
        const list = await w.ok(parent, 'get', `/children/${childId}/games`);
        const noteOf = (head: string, game?: string) => {
            const source = game ? list.find((g: any) => g.gameKey === game && g.mode === 'measure').id : storyId;
            return answer.heads.find((h: any) => h.head === head).notes.find((n: any) => n.sourceId === source);
        };
        const touch = noteOf('touch', 'bubbles'), attention = noteOf('attention', 'stars'), reading = noteOf('dyslexia', 'letters'), movement = noteOf('movement', 'moves'), story = r.story ? noteOf('story') : null;
        const hits = rounds.get('bubbles')!.counted.right;
        if (ready.get('touch')) {
            c('touch', r.expect_touch === 'not_touch' ? 'not_touch' : hits >= 8 ? 'done' : 'too_few', said(touch));
            if (said(touch) === 'done') c('touch: the kind of device', r.expect_hand, touch.output.device);
        }
        if (ready.get('attention')) c('attention', r.expect_attention, said(attention));
        if (ready.get('dyslexia')) {
            c('reading', r.expect_reading, said(reading));
            if (said(reading) === 'done') c('reading: the model for this device', r.expect_hand === 'not_touch' ? 'desktop' : 'tablet', reading.output.version);
        }
        if (ready.get('story')) c('story', r.expect_story, said(story));
        if (ready.get('movement')) {
            c('movement', r.expect_movement, said(movement));
            // Four rounds of four moves. A clap is shown as a fifth turn and never counted.
            if (r.expect_movement === 'done') c('movement: the moves that count', 16, answer.heads.find((h: any) => h.head === 'movement').facts.moves);
        }
        const advisory = answer.heads.filter((h: any) => h.advisory);
        c('advice-only models never set the overall level', true, !answer.overall.first.some((h: string) => advisory.some((a: any) => a.head === h)));
        results.push({
            ...result,
            touch: short(touch, o => `${o.flagged ? 'like an adult' : 'like a child'} (${o.chance.toFixed(2)})`), attention: short(attention, o => `${o.above ? 'less steady than most' : 'as steady as most'} (${o.score.toFixed(2)})`),
            reading: short(reading, o => `${o.flagged ? 'worth a check' : 'nothing noted'} (${o.chance.toFixed(2)})`), story: short(story, o => `${Object.values(o.parts).filter((p: any) => p.there).length} of 7 parts there`),
            movement: short(movement, o => `${o.matched} of ${o.followed} moves matched`), overall: answer.overall.level, first: answer.overall.first.join(' '), remarks: answer.overall.advisory.join(' ')
        });
    }
    return { results, saved };
}

/** A child with one of everything, for the access table. */
async function fullChild(w: World, parent: Person) {
    const child = await newChild(w, parent), c = `/children/${child}`;
    for (const purpose of ['care', 'voice', 'camera']) await w.consent(parent, child, purpose);
    const link = (await w.share(parent, child)).id, result = (await w.ok(parent, 'post', `${c}/assessments`, visit(answered(1)))).id;
    const game = round('look', 1, 1, []); await w.ok(parent, 'post', `${c}/games`, game);
    const targetId = (await w.ok(w.clinician, 'post', `${c}/speech/targets`, target())).id, sound = recording(targetId); await w.ok(parent, 'post', `${c}/speech/recordings`, sound);
    const goal = (await w.ok(w.clinician, 'post', `${c}/goals`, { title: 'Goal', detail: '' })).id, activity = (await w.ok(w.clinician, 'post', `${c}/activities`, { goalId: goal, title: 'Activity', timesAWeek: 3 })).id;
    const booked = (await w.ok(parent, 'post', `${c}/appointments`, { accountId: w.clinician.id, startsAt: slot(), minutes: 30, place: 'video' })).id;
    // Its time is moved to now, so that the video room is open
    await rowsOf(w, sql`update app.appointments set starts_at = now() + interval '6 minutes' where id = ${booked}`);
    return { ':childId': child, ':link': link, ':result': result, ':round': game.id, ':target': targetId, ':recording': sound.id, ':goal': goal, ':activity': activity, ':visit': booked } as Record<string, string>;
}
/** A good body for every route, so only the access rules can refuse. Paths as in access.csv. */
const bodies = (w: World, ids: Record<string, string>, parent: Person): Record<string, unknown> => ({
    'patch ': { name: 'Renamed' }, 'post /guardians': { code: w.unlinked.code, relationship: 'aunt' }, 'post /guardian-checks': { guardianId: parent.id, document: 'passport' }, 'post /packs': { packKey: 'speech' },
    'post /diagnoses': { codeSystem: 't', code: '1', label: 'x', diagnosedOn: null }, 'post /consents': { purpose: 'research', documentId: w.newest('research'), granted: true }, 'post /care-links': { clinicId: w.clinicId, accountId: w.unlinked.id },
    'post /speech/screening': { language: 'en' }, 'post /assessments': visit(answered(0)), 'post /results/:result/reviews': { verdict: 'agree', note: '' }, 'post /games': round('look', 1, 1, []),
    'post /game-menus': { id: randomUUID(), shown: ['look'], moved: [], calm: false, openedAt: new Date().toISOString(), chosen: null, chosenMode: null }, 'post /speech/history': { hearing: 'normal', concerns: '' }, 'post /speech/targets': target(),
    'post /speech/recordings': recording(ids[':target']), 'post /speech/recordings/:recording/marks': { mark: 'right', note: '' }, 'post /stories': { id: randomUUID(), sessionId: null, recordingId: null, language: 'en', body: 'A story' },
    'post /goals': { title: 'Goal', detail: '' }, 'post /activities': { goalId: ids[':goal'], title: 'Activity', timesAWeek: 1 }, 'post /activity-logs': { id: randomUUID(), activityId: ids[':activity'], doneOn: day(0), feeling: 'right', note: '' },
    'post /goals/:goal/end': { reason: 'reached' }, 'post /appointments': { accountId: w.clinician.id, startsAt: slot(), minutes: 30, place: 'clinic' }, 'post /appointments/:visit/call': { peer: randomUUID(), received: -1, to: null, signals: [] },
    'post /appointments/:visit/notes': { body: 'x', forFamily: true }, 'post /deletion': {}
});
const fill = (path: string, ids: Record<string, string>) => path.replace(/:\w+/g, k => ids[k] ?? k);

export async function access(w: World) {
    const parent = await w.person('Access parent'), other = await w.person('Another family');
    const people: Record<string, { token: string } | null> = {
        guardian: parent, 'linked professional': w.clinician, 'another family': other, 'professional who is not linked': w.unlinked, 'linked professional without the second step': w.oneStep,
        'clinic admin': w.admin, moderator: w.moderator, 'signed in without an account': w.noAccount, 'nobody signed in': null
    };
    const rows = table('access'), covered = new Set(rows.map(r => `${r.method} ${r.path.replace(/(?!:childId):\w+/g, ':id')}`));
    check('Access', 'A000', 'the table covers every route about a child', [], routes.filter(r => r.path.includes(':childId')).map(r => `${r.method} ${r.path}`).filter(r => !covered.has(r)), 'rule');
    const shared = await fullChild(w, parent);
    for (const r of rows) {
        const allowed = r.expect === 'allowed', ids = allowed && r.method !== 'get' ? await fullChild(w, parent) : shared;
        const body = bodies(w, ids, parent)[`${r.method} ${r.path.replace('/children/:childId', '')}`];
        const { status, data } = await w.call(people[r.person], r.method, fill(r.path, ids), body);
        const wanted: Record<string, number[]> = { allowed: [200], refused: [403, 404], 'not found': [404], 'sign in first': [401] };
        check('Access', r.id, `${r.person}: ${r.method} ${r.path}`, r.expect, status === 200 ? 'allowed' : `${status} ${data.error ?? ''}`, 'rule', wanted[r.expect].includes(status));
    }
    // An outsider gets the same answer about a child who exists and one who does not, or the answer itself would tell
    const nobody = randomUUID();
    for (const person of ['another family', 'professional who is not linked', 'clinic admin', 'moderator', 'linked professional without the second step']) {
        const apart: string[] = [];
        for (const r of rows.filter(r => r.person === person)) {
            const body = bodies(w, shared, parent)[`${r.method} ${r.path.replace('/children/:childId', '')}`];
            const [real, invented] = await Promise.all([shared, { ...shared, ':childId': nobody }].map(ids => w.call(people[person], r.method, fill(r.path, ids), body)));
            if (JSON.stringify([real.status, real.data]) !== JSON.stringify([invented.status, invented.data])) apart.push(`${r.method} ${r.path}: ${real.status} ${JSON.stringify(real.data).slice(0, 80)}, invented ${invented.status} ${JSON.stringify(invented.data).slice(0, 80)}`);
        }
        check('Access', `L-${person}`, `${person}: a real child and an invented one get the same answer on every route`, [], apart, 'rule');
    }
    const ghost = (await fullChild(w, other))[':childId'], codes = [w.clinician.code, parent.code, 'ZZZZZZZZZZ'];
    const found = await Promise.all(codes.slice(1).map(code => w.call(other, 'post', '/find-practitioner', { code })));
    check('Access', 'L-code', "another parent's code and a made-up code get the same answer", JSON.stringify(found[1].data), JSON.stringify(found[0].data), 'rule');
    const taken = (await rowsOf(w, sql`select starts_at from app.appointments where account_id = ${w.clinician.id} and cancelled_at is null limit 1`))[0].starts_at;
    await w.ok(other, 'delete', `/children/${ghost}/care-links/${(await rowsOf(w, sql`select id from app.care_links where child_id = ${ghost} and ended_at is null limit 1`))[0].id}`);
    const probe = async (startsAt: string) => (await w.call(other, 'post', `/children/${ghost}/appointments`, { accountId: w.clinician.id, startsAt, minutes: 30, place: 'clinic' })).status;
    check('Access', 'L-calendar', 'a family the therapist does not work with cannot tell a taken time from a free one', [403, 403], [await probe(new Date(taken).toISOString()), await probe(slot())], 'rule');
    // An own child in the address and another family's things in the body or the rest of the address
    const mine = await fullChild(w, other), c = `/children/${mine[':childId']}`;
    const swaps: [string, string, string, unknown][] = [
        ['a visit', 'delete', `${c}/appointments/${shared[':visit']}`, undefined], ['a recording', 'get', `${c}/speech/recordings/${shared[':recording']}`, undefined], ['a round', 'get', `${c}/games/${shared[':round']}`, undefined],
        ['a care link', 'delete', `${c}/care-links/${shared[':link']}`, undefined], ['an activity in a log', 'post', `${c}/activity-logs`, { id: randomUUID(), activityId: shared[':activity'], doneOn: day(0), feeling: 'right', note: '' }],
        ['a speech target in a recording', 'post', `${c}/speech/recordings`, recording(shared[':target'])], ['a round in a story', 'post', `${c}/stories`, { id: randomUUID(), sessionId: shared[':round'], recordingId: null, language: 'en', body: 'A story' }],
        ['a consent text for another purpose', 'post', `${c}/consents`, { purpose: 'camera', documentId: w.newest('care'), granted: true }]
    ];
    for (const [i, [what, method, path, body]] of swaps.entries()) {
        const { status } = await w.call(other, method, path, body);
        check('Access', `B${i + 1}`, `own child, but another family's things: ${what}`, 'refused', status < 300 ? 'allowed' : status >= 500 ? `error ${status}` : 'refused', 'rule');
    }
    // Care ends: the therapist loses the record, and a family that takes back its consent can write nothing new
    const gone = await fullChild(w, parent), g = `/children/${gone[':childId']}`;
    await w.consent(parent, gone[':childId'], 'care', false);
    for (const [what, who, path, body] of [['answers', parent, '/assessments', visit(answered(0))], ['a round', parent, '/games', round('look', 1, 1, [])], ['a visit', parent, '/appointments', { accountId: w.clinician.id, startsAt: slot(), minutes: 30, place: 'clinic' }], ['a goal', w.clinician, '/goals', { title: 'Goal', detail: '' }]] as const) {
        const { status } = await w.call(who, 'post', g + path, body);
        check('Access', `W-${what}`, `after the family takes back its consent to care: ${what}`, 'refused', status < 300 ? 'allowed' : 'refused', 'rule');
    }
    await w.ok(parent, 'delete', `${g}/care-links/${gone[':link']}`);
    check('Access', 'W-link', 'after the family ends the link, the therapist sees nothing', 404, (await w.call(w.clinician, 'get', g)).status, 'rule');
}

export async function calendar(w: World) {
    const parent = await w.person('Calendar parent'), other = await w.person('Calendar stranger'), childId = (await fullChild(w, parent))[':childId'], path = `/children/${childId}/appointments`;
    const people: Record<string, Person> = { guardian: parent, 'linked professional': w.clinician, 'professional who is not linked': w.unlinked, 'another family': other };
    for (const r of table('visits')) {
        const { status, data } = await w.call(people[r.by], 'post', path, { accountId: w.clinician.id, startsAt: r.starts_at || inHours(Number(r.hours_from_now)), minutes: Number(r.minutes), place: r.place });
        // Taken back at once where the next case needs the same time
        if (status === 200 && Number(r.hours_from_now) === 24) await w.ok(parent, 'delete', `${path}/${data.id}`);
        check('Calendar', r.id, r.scenario, r.expect, ({ 200: 'booked', 400: 'bad', 404: 'not found' } as Record<number, string>)[status] ?? status);
    }
    const at = inHours(30), book = (startsAt: string, minutes = 30) => w.call(parent, 'post', path, { accountId: w.clinician.id, startsAt, minutes, place: 'clinic' });
    const first = await book(at);
    check('Calendar', 'V30', 'the same therapist cannot be booked twice for the same time', 409, (await book(at)).status, 'rule');
    check('Calendar', 'V30b', 'nor for a time that begins before the visit ends', 409, (await book(new Date(Date.parse(at) + 20 * 60_000).toISOString())).status, 'rule');
    check('Calendar', 'V30c', 'right after the visit is free', 200, (await book(new Date(Date.parse(at) + 30 * 60_000).toISOString())).status, 'rule');
    check('Calendar', 'V31', 'a therapist who is not in the child\'s care team cannot be booked', 403, (await w.call(parent, 'post', path, { accountId: w.unlinked.id, startsAt: inHours(40), minutes: 30, place: 'clinic' })).status, 'rule');
    await w.ok(parent, 'delete', `${path}/${first.data.id}`);
    check('Calendar', 'V32', 'after a visit is cancelled its time is free again', 200, (await book(at)).status, 'rule');
    check('Calendar', 'V33', 'a visit cannot be cancelled twice', 404, (await w.call(parent, 'delete', `${path}/${first.data.id}`)).status, 'rule');

    // A video room opens 15 minutes before a visit and closes an hour after its end. The rows are put in place directly, since nobody can book the past.
    for (const [i, [startsIn, minutes, expected]] of ([[14, 30, 200], [16, 30, 409], [-30, 30, 200], [-89, 30, 200], [-91, 30, 409]] as const).entries()) {
        const id = randomUUID();
        await rowsOf(w, sql`update app.appointments set cancelled_at = now() where place = 'video' and starts_at < now() + interval '1 day'`);
        await rowsOf(w, sql`insert into app.appointments (id, child_id, account_id, created_by, starts_at, minutes, place) values (${id}, ${childId}, ${w.clinician.id}, ${parent.id}, now() + make_interval(mins => ${startsIn}), ${minutes}, 'video')`);
        const { status } = await w.call(parent, 'post', `${path}/${id}/call`, { peer: randomUUID(), received: -1, to: null, signals: [] });
        check('Calendar', `V4${i}`, `video room, ${startsIn} minutes from the start of a visit of ${minutes}`, expected, status, 'rule');
    }

    // Reminders: one for each person who asked, only for visits between 1 and 24 hours away
    await w.ok(parent, 'patch', '/me', { emailReminders: true });
    const mails: string[] = [], send = async (to: string) => { mails.push(to); };
    const due = (await rowsOf(w, sql`select count(*)::int as n from app.appointments where child_id = ${childId} and cancelled_at is null and starts_at between now() + interval '1 hour' and now() + interval '24 hours'`))[0].n;
    await sendVisitReminders(w.db, async id => id === parent.id ? 'parent@example.org' : null, send);
    check('Calendar', 'V50', 'one reminder for each visit in the next day', due, mails.length, 'rule');
    await sendVisitReminders(w.db, async () => 'parent@example.org', send);
    check('Calendar', 'V51', 'no reminder is sent twice', due, mails.length, 'rule');
}

export async function plan(w: World) {
    const parent = await w.person('Plan parent'), childId = (await fullChild(w, parent))[':childId'], c = `/children/${childId}`;
    const goal = (await w.ok(w.clinician, 'post', `${c}/goals`, { title: 'Say two words together', detail: '' })).id;
    for (const r of table('practice')) {
        const activity = (await w.ok(w.clinician, 'post', `${c}/activities`, { goalId: goal, title: r.scenario, timesAWeek: Number(r.times_a_week) })).id;
        const statuses = [];
        for (const n of r.days.split(' ')) statuses.push((await w.call(parent, 'post', `${c}/activity-logs`, { id: randomUUID(), activityId: activity, doneOn: day(Number(n)), feeling: 'right', note: '' })).status);
        check('Therapy plan', r.id, r.scenario, r.expect, statuses.every(s => s === 200) ? 'saved' : statuses.every(s => s === 403) ? 'refused' : statuses);
        const logs = (await w.ok(parent, 'get', `${c}/plan`)).logs.filter((l: any) => l.activityId === activity);
        check('Therapy plan', r.id, `${r.scenario}: counted in the last seven days`, r.expect_this_week, String(logs.filter((l: any) => l.doneOn > day(-7)).length));
    }
    const activity = (await w.ok(w.clinician, 'post', `${c}/activities`, { goalId: goal, title: 'Ends with its goal', timesAWeek: 1 })).id;
    for (const [n, expected] of [[0, 400], [1, 200], [21, 200], [22, 400], [1.5, 400]]) check('Therapy plan', `P2-${n}`, `an activity ${n} times a week`, expected, (await w.call(w.clinician, 'post', `${c}/activities`, { goalId: goal, title: 'x', timesAWeek: n })).status, 'rule');
    await w.ok(w.clinician, 'post', `${c}/goals/${goal}/end`, { reason: 'reached' });
    const after = await w.ok(parent, 'get', `${c}/plan`);
    check('Therapy plan', 'P30', 'a goal that is reached ends its activities too', 0, after.activities.filter((a: any) => a.goalId === goal && !a.endedAt).length, 'rule');
    check('Therapy plan', 'P31', 'nothing more can be written for an activity that ended', 403, (await w.call(parent, 'post', `${c}/activity-logs`, { id: randomUUID(), activityId: activity, doneOn: day(0), feeling: 'right', note: '' })).status, 'rule');
    check('Therapy plan', 'P32', 'a goal ends once', 403, (await w.call(w.clinician, 'post', `${c}/goals/${goal}/end`, { reason: 'reached' })).status, 'rule');
}

export async function speech(w: World) {
    const parent = await w.person('Speech parent'), ids = await fullChild(w, parent), c = `/children/${ids[':childId']}/speech`, targetId = ids[':target'];
    const cases: [string, object, number][] = [
        ['shortest recording', { durationMs: 100 }, 200], ['too short', { durationMs: 99 }, 400], ['longest recording', { durationMs: 120_000 }, 200], ['too long', { durationMs: 120_001 }, 400],
        ['a word that is not on the list', { item: 'dog' }, 403], ['a video file', { mimeType: 'video/mp4' }, 400], ['a recording that is not base64', { sound: '*'.repeat(200) }, 400], ['an empty recording', { sound: '' }, 400],
        ['recorded on an iPhone', { mimeType: 'audio/mp4' }, 200], ['with help', { helped: true }, 200], ['for a target that does not exist', { targetId: randomUUID() }, 403]
    ];
    for (const [i, [what, extra, expected]] of cases.entries()) check('Speech', `S${i + 1}`, what, expected, (await w.call(parent, 'post', `${c}/recordings`, recording(targetId, extra))).status);
    const one = recording(targetId);
    await w.ok(parent, 'post', `${c}/recordings`, one);
    check('Speech', 'S20', 'sent twice after a lost connection: kept once', false, (await w.ok(parent, 'post', `${c}/recordings`, one)).saved, 'rule');
    check('Speech', 'S21', 'the recording comes back as it was sent', SOUND, (await w.ok(w.clinician, 'get', `${c}/recordings/${one.id}`)).sound, 'rule');
    for (const mark of ['not_yet', 'right']) await w.ok(w.clinician, 'post', `${c}/recordings/${one.id}/marks`, { mark, note: '' });
    check('Speech', 'S22', 'the newest mark counts', 'right', (await w.ok(parent, 'get', c)).recordings.find((x: any) => x.id === one.id).mark.mark, 'rule');
    await w.consent(parent, ids[':childId'], 'voice', false);
    check('Speech', 'S23', 'no new recording after the voice consent ends', 403, (await w.call(parent, 'post', `${c}/recordings`, recording(targetId))).status, 'rule');
    await w.ok(parent, 'delete', `${c}/recordings/${one.id}`);
    check('Speech', 'S24', 'a deleted recording is gone, and so is its sound', [404, false], [(await w.call(parent, 'get', `${c}/recordings/${one.id}`)).status, w.files.all.has(`${ids[':childId']}/${one.id}`)], 'rule');
}

/** Every route that takes something gets broken input. It may refuse, but it must never fail. */
export async function broken(w: World) {
    const parent = await w.person('Broken parent'), ids = await fullChild(w, parent), good = bodies(w, ids, parent);
    const changes: [string, (v: any) => any][] = [
        ['left out', () => undefined], ['null', () => null], ['a number', () => 7], ['a huge number', () => 1e308], ['less than nothing', () => -1], ['a list', () => [[]]], ['an object', () => ({ __proto__: 1, a: {} })], ['yes or no', () => true],
        ['empty text', () => ''], ['a very long text', () => 'x'.repeat(7000)], ['text with an unseen zero character', v => `${typeof v === 'string' ? v : 'a'}\u0000`], ['half of a picture sign', () => 'ab\ud83d'], ['a database command', () => `x'); drop table app.children; --`]
    ];
    let n = 0;
    const others: [string, string, object, Person][] = [
        ['post', '/children', { name: 'New', birthDate: '2023-01-15', homeLanguages: ['hi'], relationship: 'parent' }, parent], ['patch', '/me', { displayName: 'X', locale: 'hi' }, parent], ['post', '/find-practitioner', { code: w.clinician.code }, parent],
        ['post', '/community', { topic: 'speech', title: 'A question', body: 'Which language?' }, parent], ['post', `/clinics/${w.clinicId}/staff`, { code: parent.code, role: 'therapist', registrationNumber: null }, w.admin]
    ];
    const all = [...Object.entries(good).map(([key, body]) => { const [method, path = ''] = key.split(' '); return [method, `/children/:childId${path}`, body, ['guardian-checks', 'diagnoses', 'reviews', 'targets', 'marks', 'goals', 'end', 'activities', 'notes'].includes(path.split('/').at(-1)!) ? w.clinician : parent] as [string, string, object, Person]; }), ...others];
    for (const [method, path, body, who] of all) {
        const failed: string[] = [], tries: [string, unknown][] = [['a field nobody knows', { ...body, extra: 1 }], ['a list in place of the whole', []], ['nothing at all', undefined], ['broken JSON', '{"a":'], ['the word null', 'null']];
        for (const field of Object.keys(body)) for (const [what, change] of changes) tries.push([`${field}: ${what}`, { ...body, ...('id' in body && field !== 'id' && { id: randomUUID() }), [field]: change((body as any)[field]) }]);
        for (const [what, sent] of tries) {
            const { status, data } = await w.call(who, method, fill(path, ids), sent);
            n++;
            if (status >= 500 || typeof data !== 'object') failed.push(`${what} → ${status}${typeof data !== 'object' ? ' and no plain answer' : ''}`);
        }
        check('Broken input', `${method} ${path}`, `${tries.length} kinds of broken input to ${method} ${path}`, 'refused or saved, never a failure', failed.length ? failed.join('; ') : 'refused or saved, never a failure');
    }
    const big = await w.call(parent, 'post', `/children/${ids[':childId']}/stories`, `{"body":"${'x'.repeat(4_200_000)}"}`);
    check('Broken input', 'over 4 MB', 'a request of more than 4 MB gets a plain refusal', [413, 'object'], [big.status, typeof big.data]);
    check('Broken input', 'tables', 'the children table is still there', 'object', typeof (await w.ok(parent, 'get', '/children')));
    return n;
}

export async function community(w: World) {
    const [a, b] = [await w.person('Asks'), await w.person('Reads')], c = (id: string, what: string, expected: unknown, actual: unknown) => check('Community', id, what, expected, actual, 'rule');
    const sees = async (who: Person, id: string) => (await w.ok(who, 'get', '/community')).some((p: any) => p.id === id);
    const { id } = await w.ok(a, 'post', '/community', { topic: 'speech', title: 'Two languages at home', body: 'Which one do you use?' });
    c('K1', 'a new question is seen by its writer and by nobody else', [true, false], [await sees(a, id), await sees(b, id)]);
    c('K2', 'only a moderator can approve', [403, 200], [(await w.call(b, 'post', `/moderation/${id}/approve`)).status, (await w.call(w.moderator, 'post', `/moderation/${id}/approve`)).status]);
    c('K3', 'then everyone sees it, without the writer\'s id', [true, false], [await sees(b, id), JSON.stringify(await w.ok(b, 'get', `/community/${id}`)).includes(a.id)]);
    await w.ok(w.clinician, 'post', `/community/${id}/replies`, { body: 'Both are fine.' });
    c('K4', 'a reply waits for a moderator too', 0, (await w.ok(b, 'get', `/community/${id}`)).replies.length);
    await w.ok(b, 'post', `/community/${id}/flags`, { reason: 'Names a child' });
    c('K5', 'a report reaches the moderator', ['Names a child'], (await w.ok(w.moderator, 'get', '/moderation')).find((p: any) => p.id === id)?.reports);
    c('K6', 'another family cannot remove it, the writer can', [403, 200], [(await w.call(b, 'delete', `/community/${id}`)).status, (await w.call(a, 'delete', `/community/${id}`)).status]);
    c('K7', 'a removed question is gone for all', 404, (await w.call(b, 'get', `/community/${id}`)).status);
}

/** Works on the whole database, so it runs last. */
export async function jobs(w: World) {
    const c = (id: string, what: string, expected: unknown, actual: unknown) => check('Daily jobs', id, what, expected, actual, 'rule');
    const parent = await w.person('Jobs parent'), ids = await fullChild(w, parent), childId = ids[':childId'], key = `${childId}/${ids[':recording']}`;
    await rowsOf(w, sql`update app.speech_recordings set keep_until = current_date where id = ${ids[':recording']}`); await deleteOldRecordings(w.db, w.files);
    const before = w.files.all.has(key);
    await rowsOf(w, sql`update app.speech_recordings set keep_until = current_date - 1 where id = ${ids[':recording']}`); await deleteOldRecordings(w.db, w.files);
    c('J1', 'a recording is kept on its last day and deleted the day after', [true, false], [before, w.files.all.has(key)]);

    const backup = await makeBackup(w.db, w.files), copy = drizzle(new PGlite(), { schema, casing: 'snake_case' }) as unknown as Database;
    await migrate(copy as never, { migrationsFolder: 'server/database/migrations' });
    const files = memoryFiles();
    await restoreBackup(copy, files, backup);
    c('J2', 'a backup with every child of these tables comes back the same', [], await differences(copy, backup));
    c('J3', 'every recording comes back with it', backup.sounds.length, files.all.size);

    const exported = JSON.stringify((await researchFiles(w.db, 'k'.repeat(40))).files);
    c('J4', 'the research file holds no name and no id of a child', [], (await rowsOf(w, sql`select i.name, i.child_id as id from app.child_identities i`)).filter(r => exported.includes(JSON.stringify(r.name).slice(1, -1)) && r.name.length > 8 || exported.includes(r.id)).map(r => r.name));

    await w.ok(parent, 'post', `/children/${childId}/deletion`, {});
    await rowsOf(w, sql`update app.children set delete_requested_at = now() - interval '13 days' where id = ${childId}`); await deleteRequestedRecords(w.db, w.files);
    const waits = (await w.call(parent, 'get', `/children/${childId}`)).status;
    await rowsOf(w, sql`update app.children set delete_requested_at = now() - interval '15 days' where id = ${childId}`); await deleteRequestedRecords(w.db, w.files);
    c('J5', 'a record is there for 14 days after the request, and gone after', [200, 404], [waits, (await w.call(parent, 'get', `/children/${childId}`)).status]);
    const left = [];
    for (const { table_name: name } of await rowsOf(w, sql`select table_name from information_schema.columns where table_schema = 'app' and column_name = 'child_id' and table_name <> 'audit_log'`)) if ((await rowsOf(w, sql`select 1 from app.${sql.identifier(name)} where child_id = ${childId} limit 1`)).length) left.push(name);
    c('J6', 'nothing about the child is left in any table', [], left);
}
