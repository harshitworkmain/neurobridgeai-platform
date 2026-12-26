/**
 * Platform owner only: a fixed copy of the results of children whose family agreed to research. No names, no free text, no dates and no sounds.
 *   npm run research:export -- NEWFOLDER "ethics approval number"
 * RESEARCH_KEY must be set and stay the same, so a child keeps the same code in every version. Whoever has it can link codes back to children.
 */
import { createHash, createHmac } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inArray, sql } from 'drizzle-orm';
import * as s from '../database/schema.ts';
import type { Database } from '../database/session.ts';

/** Raise this when the shape of the files changes. */
const FORMAT = 3;
const TEST_SHARE = 0.2;
const DAY = 86_400_000;

type Link = { child: string; person: string; made: Date };

/** Brothers and sisters are alike, so a family is never split between training and testing. The oldest record stands for the family. */
export function families(links: Link[]) {
    const root = new Map<string, string>();
    const find = (x: string): string => root.get(x) === x ? x : find(root.get(x)!);
    for (const { child, person } of links) {
        for (const x of [child, person]) if (!root.has(x)) root.set(x, x);
        root.set(find(child), find(person));
    }
    const first = new Map<string, Link>();
    for (const l of links) {
        const old = first.get(find(l.child));
        if (!old || l.made < old.made || (+l.made === +old.made && l.child < old.child)) first.set(find(l.child), l);
    }
    return (child: string) => root.has(child) ? first.get(find(child))!.child : child;
}

/** Whole minutes since the same child's round before, at most a day. Rounds must be in the order they were received. */
function gap(rounds: { childId: string; createdAt: Date }[], i: number) {
    for (let j = i - 1; j >= 0; j--) {
        if (rounds[j].childId === rounds[i].childId) return Math.min(1440, Math.round((rounds[i].createdAt.getTime() - rounds[j].createdAt.getTime()) / 60_000));
    }
    return null;
}

export async function researchFiles(db: Database, key: string) {
    if (key.length < 32) throw new Error('RESEARCH_KEY must have at least 32 characters. Make one with: openssl rand -hex 32');
    const mix = (label: string, id: string) => createHmac('sha256', key).update(`${label}:${id}`).digest();
    const code = (label: string, id: string) => mix(label, id).toString('hex').slice(0, 20);

    return db.transaction(async tx => {
        // The latest answer counts, for both care and research, and a record waiting to be deleted is out
        const { rows } = await tx.execute(sql`
            select c.id from app.children c where c.delete_requested_at is null and c.archived_at is null
                and app.has_consent(c.id, 'research') and app.has_consent(c.id, 'care') order by c.id`) as unknown as { rows: { id: string }[] };
        const ids = rows.map(r => r.id);
        // Every family link, also of children who are not in the export, so the sides never depend on who agreed
        const links = await tx.select({ child: s.guardians.childId, person: s.guardians.accountId, made: s.children.createdAt }).from(s.guardians).innerJoin(s.children, sql`${s.children.id} = ${s.guardians.childId}`);
        const family = families(links);
        const few = ids.length ? ids : ['00000000-0000-0000-0000-000000000000'];
        const kids = await tx.select().from(s.children).where(inArray(s.children.id, few));
        const birth = new Map(kids.map(k => [k.id, new Date(k.birthMonth).getTime()]));
        const start = new Map(kids.map(k => [k.id, k.createdAt.getTime()]));
        /** Whose, how old and how long after joining, in place of a date */
        const when = (childId: string, at: Date | string) => ({
            child: code('child', childId), ageMonths: Math.floor((new Date(at).getTime() - birth.get(childId)!) / (DAY * 30.4375)), day: Math.floor((new Date(at).getTime() - start.get(childId)!) / DAY)
        });

        const packs = await tx.select().from(s.childPacks).where(inArray(s.childPacks.childId, few)).orderBy(s.childPacks.packKey);
        const diagnoses = await tx.select().from(s.diagnoses).where(inArray(s.diagnoses.childId, few)).orderBy(s.diagnoses.createdAt);
        const hearing = await tx.select().from(s.speechHistories).where(inArray(s.speechHistories.childId, few)).orderBy(s.speechHistories.id);
        const results = await tx.select({ a: s.assessments, r: s.assessmentResults }).from(s.assessments).innerJoin(s.assessmentResults, sql`${s.assessmentResults.assessmentId} = ${s.assessments.id}`)
            .where(inArray(s.assessments.childId, few)).orderBy(s.assessments.createdAt, s.assessments.id);
        const reviews = await tx.select().from(s.resultReviews).where(inArray(s.resultReviews.childId, few)).orderBy(s.resultReviews.id);
        const rounds = await tx.select().from(s.gameSessions).where(inArray(s.gameSessions.childId, few)).orderBy(s.gameSessions.createdAt, s.gameSessions.id);
        const marks = await tx.select({ m: s.speechMarks, r: s.speechRecordings, t: s.speechTargets }).from(s.speechMarks)
            .innerJoin(s.speechRecordings, sql`${s.speechRecordings.id} = ${s.speechMarks.recordingId}`).innerJoin(s.speechTargets, sql`${s.speechTargets.id} = ${s.speechRecordings.targetId}`)
            .where(inArray(s.speechMarks.childId, few)).orderBy(s.speechMarks.id);
        const practice = await tx.select().from(s.activityLogs).where(inArray(s.activityLogs.childId, few)).orderBy(s.activityLogs.createdAt, s.activityLogs.id);

        const menus = await tx.select().from(s.gameMenus).where(inArray(s.gameMenus.childId, few)).orderBy(s.gameMenus.createdAt, s.gameMenus.id);

        const events = new Map<string, unknown[]>();
        for (const e of await tx.select().from(s.gameEvents).where(inArray(s.gameEvents.childId, few)).orderBy(s.gameEvents.sessionId, s.gameEvents.n)) {
            if (!events.has(e.sessionId)) events.set(e.sessionId, []);
            events.get(e.sessionId)!.push({ t: e.t, type: e.type, data: e.data });
        }
        const files: Record<string, object[]> = {
            'children.jsonl': ids.map(id => {
                const kid = kids.find(k => k.id === id)!;
                return {
                    child: code('child', id), family: code('family', family(id)), set: mix('set', family(id)).readUInt32BE() / 2 ** 32 < TEST_SHARE ? 'test' : 'train', homeLanguages: kid.homeLanguages,
                    areas: packs.filter(p => p.childId === id && !p.endedAt).map(p => p.packKey), hearing: hearing.findLast(h => h.childId === id)?.hearing ?? null,
                    // Typed-in words could name someone, so only codes from the list go out
                    diagnoses: diagnoses.filter(d => d.childId === id).map(d => d.codeSystem === 'icd-11' ? { system: 'icd-11', code: d.code } : { system: 'other', code: null })
                };
            }),
            'answers.jsonl': results.map(({ a, r }) => ({
                ...when(a.childId, a.createdAt), instrument: a.instrument, instrumentVersion: a.instrumentVersion, answers: a.answers, scorer: r.scorer, scorerVersion: r.scorerVersion, advice: r.advice,
                reviews: reviews.filter(v => v.resultId === r.id).map(v => ({ by: code('person', v.reviewedBy), verdict: v.verdict }))
            })),
            'rounds.jsonl': rounds.map((g, i) => ({
                // No clock time goes out. The minutes since the child's round before tell which rounds were played in one sitting.
                ...when(g.childId, g.createdAt), gapMinutes: gap(rounds, i), round: code('round', g.id), game: g.gameKey, gameVersion: g.gameVersion, mode: g.mode, level: g.level, levelReason: g.levelReason,
                ruleLevel: g.ruleLevel, levelByChance: g.levelByChance, levelProbability: g.levelProbability, levelModel: g.levelModel, seed: g.seed,
                endReason: g.endReason, helped: g.helped, device: g.device, events: events.get(g.id) ?? []
            })),
            'menus.jsonl': menus.map(m => ({
                // A professional looking around is no choice of the child
                ...when(m.childId, m.createdAt), byFamily: links.some(l => l.child === m.childId && l.person === m.recordedBy), shown: m.shown, moved: m.moved, calm: m.calm, chosen: m.chosen, chosenMode: m.chosenMode
            })),
            'speech.jsonl': marks.map(({ m, r, t }) => ({
                ...when(m.childId, r.createdAt), recording: code('recording', r.id), kind: t.kind, stage: t.stage, language: t.language, durationMs: r.durationMs, helped: r.helped, mark: m.mark, by: code('person', m.markedBy)
            })),
            'practice.jsonl': practice.map(p => ({ ...when(p.childId, p.doneOn), activity: code('activity', p.activityId), feeling: p.feeling }))
        };
        return { ids, files };
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

export async function writeExport(db: Database, folder: string, approval: string, key: string) {
    const { ids, files } = await researchFiles(db, key);
    if (!ids.length) throw new Error('No family has agreed to research, so there is nothing to export');
    await mkdir(folder); // stops if the folder exists: a version is never changed afterwards
    const listed: Record<string, { rows: number; sha256: string }> = {};
    for (const [name, rows] of Object.entries(files)) {
        const text = rows.map(r => `${JSON.stringify(r)}\n`).join('');
        await writeFile(join(folder, name), text);
        listed[name] = { rows: rows.length, sha256: createHash('sha256').update(text).digest('hex') };
    }
    const version = createHash('sha256').update(JSON.stringify([FORMAT, listed])).digest('hex').slice(0, 12);
    const sets = Object.fromEntries(['train', 'test'].map(x => [x, files['children.jsonl'].filter(c => (c as { set: string }).set === x).length]));
    await writeFile(join(folder, 'manifest.json'), `${JSON.stringify({
        version, format: FORMAT, madeOn: new Date().toISOString().slice(0, 10), approval, children: ids.length, sets, files: listed,
        notes: ['No names, free text, dates or sounds. A child could still be recognised from the rest, so keep this folder as safe as the records themselves.',
            'Use the set "test" only for the final check of a finished model.', 'Advice comes from untested rules. It is not a diagnosis and must not be used as the truth to learn from.',
            'If a family withdraws, make a new version. Studies already finished keep theirs.']
    }, null, 2)}\n`);
    // Families see this in their list of who opened the record
    await db.insert(s.auditLog).values(ids.map(childId => ({ action: 'export', entity: 'research', entityId: version, childId })));
    return { version, children: ids.length, sets };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const { openFromEnv } = await import('../database/open.ts');
    const [folder, approval] = process.argv.slice(2);
    if (!folder || !approval) {
        console.error('Use: npm run research:export -- NEWFOLDER "ethics approval number"');
        process.exit(1);
    }
    const { db, close } = await openFromEnv();
    try {
        const made = await writeExport(db, folder, approval, process.env.RESEARCH_KEY ?? '');
        console.log(`Version ${made.version}: ${made.children} children (${made.sets.train} to train, ${made.sets.test} to test) in ${folder}.`);
    } catch (err) {
        console.error((err as Error).message);
        process.exitCode = 1;
    } finally {
        await close();
    }
}
