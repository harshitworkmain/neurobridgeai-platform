/**
 * Real people from public studies, played through the platform: a person's own reaction times catch the stars, their own finger
 * marks pop the bubbles and draw the lines, and their own words tell the story. `public.py` makes the tables, which stay outside the repository.
 * This shows that the platform reads real behaviour. How often a model is right is measured in docs/ml, not here.
 */
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { dyslexiaAnswer } from '../../server/models/heads.ts';
import { scoreNew } from '../../server/models/score.ts';
import { bubblesLogic, heightAt } from '../../src/portal/games/bubbles.logic.ts';
import type { GameEvent } from '../../src/portal/games/engine.ts';
import { starsLogic } from '../../src/portal/games/stars.logic.ts';
import { traceLogic } from '../../src/portal/games/trace.logic.ts';
import { newChild, round } from './signed-in.ts';
import { check, fromCsv, type Row } from './tables.ts';
import type { Person, World } from './world.ts';

const DEVICE = { phone: { width: 380, height: 800 }, tablet: { width: 820, height: 1100 } }, rest = { pixelRatio: 2, touch: true, language: 'en', frameMs: 16.7 };

function starsFrom(times: (number | null)[], seed: number): GameEvent[] {
    const s = starsLogic.start(seed, starsLogic.measureLevel);
    let n = 0;
    const taps = s.trials.filter(x => x.star).flatMap(x => { const rt = times[n++ % times.length]; return rt !== null && x.at + rt < x.until ? [{ t: x.at + rt, type: 'tap', data: {} }] : []; });
    return [...taps, { t: starsLogic.next(s)!.at, type: 'end', data: {} }];
}
function bubblesFrom(taps: number[][], seed: number): GameEvent[] {
    const s = bubblesLogic.start(seed, bubblesLogic.measureLevel), share = 0.9;
    return [...s.bubbles.slice(0, taps.length).map((b, i) => {
        const t = Math.round(b.at + s.cross * 500), x = b.x + taps[i][0] / share, y = heightAt(s, b, t) + taps[i][1] / share;
        return { t, type: 'tap', data: { x, y, px: x * share, py: y / 2 } };
    }).sort((a, b) => a.t - b.t), { t: bubblesLogic.next(s)!.at, type: 'end', data: {} }];
}
/** The person's own pulls, turned to lie along the game's two straight lines. The rest of the shapes are skipped. */
function traceFrom(drags: { length: number; points: number[][] }[], seed: number): GameEvent[] {
    let s = traceLogic.start(seed, traceLogic.measureLevel), t = 500;
    const events: GameEvent[] = [], add = (e: GameEvent) => { events.push(e); s = traceLogic.apply(s, e); };
    const share = Math.min(1, drags.reduce((sum, d) => sum + d.length, 0) / drags.length / 0.75);
    for (const { points } of drags.slice(0, 2)) {
        const path = s.paths[s.at], shape = s.at, [ax, ay] = path[0], [bx, by] = path[path.length - 1], began = t;
        points.forEach(([along, across, at], i) => {
            if (s.at !== shape) return;
            const x = ax + along * (bx - ax) - across * (by - ay), y = ay + along * (by - ay) + across * (bx - ax);
            add({ t: t = began + Math.round(at), type: i ? 'move' : 'down', data: { x, y, px: x * share, py: y / 2 } });
        });
        add({ t: t += 50, type: 'up', data: {} });
        if (s.at === shape) add({ t: t += 50, type: 'skip', data: {} });
        t += 400;
    }
    while (!traceLogic.done(s)) add({ t: t += 50, type: 'skip', data: {} });
    return events;
}

export async function publicRows(w: World, folder: string, only = Infinity) {
    const rows = (name: string) => existsSync(join(folder, `${name}.csv`)) ? fromCsv(readFileSync(join(folder, `${name}.csv`), 'utf8')) : [];
    const some = (name: string, group: (r: Row) => string) => { const n = new Map<string, number>(); return rows(name).filter(r => { const k = group(r); n.set(k, (n.get(k) ?? 0) + 1); return n.get(k)! <= only; }); };
    const parent = await w.person('Public data'), sources = new Map<string, { head: string; row: Row }>(), results: Record<string, unknown>[] = [];
    // One record a person, so no round borrows another person's touches
    const child = async (who: Person) => { const id = await newChild(w, who, 'From a public study', '2017-06-01'); await w.consent(who, id, 'care'); return id; };

    const saved = { stories: 0, attention: 0, touch: 0 }, refused: string[] = [];
    const add = async (kind: keyof typeof saved, head: string, row: Row, path: string, body: { id: string }) => {
        const { status, data } = await w.call(parent, 'post', path, body);
        if (status === 200) { saved[kind]++; sources.set(body.id, { head, row }); } else refused.push(`${kind} ${row.person}: ${status} ${JSON.stringify(data)}`);
    };
    const stories = some('stories', () => ''), attention = some('attention', r => r.label), touch = some('touch', r => `${r.label} ${r.device}`), reading = some('reading', r => `${r.study} ${r.label}`);
    // Real voices as browsers record them, scored by the speech service (set SPEECH_MODEL_URL). Without it this part is left out.
    const voices = w.scorer.speech ? some('speech', () => '') : [], recorded: [string, Row][] = [];
    if (voices.length) {
        const childId = await child(parent), c = `/children/${childId}`;
        await w.consent(parent, childId, 'voice');
        await w.share(parent, childId);
        for (const r of voices) {
            const targetId = (await w.ok(w.clinician, 'post', `${c}/speech/targets`, { title: r.text.slice(0, 80), stage: 'practise', kind: 'sentence', language: 'en', items: [r.text] })).id, id = randomUUID();
            await w.ok(parent, 'post', `${c}/speech/recordings`, { id, targetId, item: r.text, mimeType: r.mime, durationMs: 4000, helped: false, sound: readFileSync(join(folder, r.file)).toString('base64') });
            recorded.push([id, r]);
        }
    }
    let told = '';
    for (const [i, r] of stories.entries()) {
        if (i % 50 === 0) told = await child(parent);
        await add('stories', 'story', r, `/children/${told}/stories`, { id: randomUUID(), sessionId: null, recordingId: null, language: 'en', body: r.text } as { id: string });
    }
    for (const [i, r] of attention.entries()) await add('attention', 'attention', r, `/children/${await child(parent)}/games`, round('stars', starsLogic.measureLevel, i + 1, starsFrom(JSON.parse(r.times), i + 1)));
    for (const [i, r] of touch.entries()) {
        const childId = await child(parent), device = { ...DEVICE[r.device as 'phone'], ...rest }, drags = JSON.parse(r.drags);
        if (drags.length >= 2) await add('touch', 'touch', r, `/children/${childId}/games`, round('trace', traceLogic.measureLevel, i + 1, traceFrom(drags, i + 1), { device }));
        await add('touch', 'touch', r, `/children/${childId}/games`, round('bubbles', bubblesLogic.measureLevel, i + 1, bubblesFrom(JSON.parse(r.taps), i + 1), { device }));
    }
    check('Public data', 'saved', `${saved.stories} stories, ${saved.attention} rounds with real reaction times and ${saved.touch} rounds with real finger marks were taken in`, [], refused, 'public');
    for (let i = 0; i < 100 && await scoreNew(w.db, w.files, w.scorer); i++);
    const notes = (await w.db.execute('select head, source_id, state, output from app.model_notes') as unknown as { rows: any[] }).rows, bySource = new Map(notes.map(n => [`${n.head} ${n.source_id}`, n]));
    const silent: Record<string, number> = {};
    for (const [id, { head, row }] of sources) {
        const note = bySource.get(`${head} ${id}`), o = note?.output ?? {};
        const answer = !note ? 'no note' : note.state !== 'done' ? o.reason ?? note.state : head === 'story' ? Object.values(o.parts).filter((p: any) => p.there).length : head === 'attention' ? (o.above ? 'less steady than most' : 'as steady as most') : o.flagged ? 'like an adult' : 'like a child';
        if (!note || note.state === 'waiting') silent[head] = (silent[head] ?? 0) + 1;
        results.push({ head, person: row.person, label: row.label ?? '', age: row.age ?? '', device: row.device ?? '', answer, number: o.chance ?? o.score ?? '' });
    }
    for (const [id, r] of recorded) {
        const note = bySource.get(`speech ${id}`), o = note?.output ?? {};
        check('Public data', `voice ${[...new Set(voices.map(v => v.person))].indexOf(r.person) + 1}`, `a real voice as ${r.mime}: every expected sound gets its chance`, r.sounds, String(o.sounds ?? o.reason ?? 'no note'), 'public');
        results.push({ head: 'speech', person: r.person, label: '', age: r.age, device: r.mime, answer: o.flagged ? `${o.flagged.length} of ${o.sounds} sounds to listen to first` : 'no answer', number: '' });
    }
    // The answers of the study's own 32 questions go straight to the model, because Letter Detective asks the same 32 kinds of question
    for (const r of reading) {
        const answers = (JSON.parse(r.answers) as number[][]).map(([clicks, hits, misses]) => ({ clicks, hits, misses })), screen = r.study === 'tablet' ? { ...DEVICE.tablet, touch: true } : { width: 1366, height: 768, touch: false };
        const note = dyslexiaAnswer(w.scorer.shelf, answers, Number(r.age), screen), o = note.output as any;
        if (note.state !== 'done' || !Number.isFinite(o.chance)) silent.dyslexia = (silent.dyslexia ?? 0) + 1;
        results.push({ head: 'dyslexia', person: r.person, label: r.label, age: r.age, device: r.study, answer: note.state !== 'done' ? o.reason : o.flagged ? 'worth a check' : 'nothing noted', number: o.chance ?? '' });
    }
    check('Public data', 'answered', `every one of ${results.length} real rounds, stories and tests gets an answer or a reason`, {}, silent, 'public');
    const done = results.filter(r => typeof r.number === 'number').length + results.filter(r => r.head === 'story' && typeof r.answer === 'number' || r.head === 'speech' && r.answer !== 'no answer').length;
    check('Public data', 'most', 'at least nine in ten get an answer, not only a reason', true, done / results.length >= 0.9, 'public');
    return results;
}
