/**
 * Looking around without an account. A guest gets a made-up family and a made-up therapist and uses the real app with the real access
 * rules, on a database of its own that lives only in this server's memory. It never touches the platform's database, files or
 * login service, so it also works before those are set up. After at most two times LIFE a guest database is thrown away as a whole.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import express, { type Request, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { createApi } from './api/index.ts';
import { openLocalDatabase } from './database/local.ts';
import * as s from './database/schema.ts';
import { asCaller, type Caller, type Database } from './database/session.ts';
import { memoryFiles } from './files.ts';
import { scoreSoon, type Scorer } from './models/score.ts';
import { score, SCORER, SCORER_VERSION } from './screening/rules.ts';
import { statements } from './screening/statements.ts';

type Locale = 'en' | 'hi';
type World = { db: Database; api: Router; opened: number; guests: number; close: () => Promise<void> };
type Guest = { world: World; until: number; bytesLeft: number };

const HOUR = 3_600_000;
/** How long one guest may look around, and how long a database takes new guests */
const LIFE = 4 * HOUR;
const MOST_GUESTS = 100;
/** Everything one guest may send, recordings included, because all of it stays in memory */
const MOST_BYTES = 20_000_000;

const words = {
    en: {
        parent: 'Asha (made up)', therapist: 'Kavya Rao (made up)', child: 'Meera', clinic: 'Made-up clinic', other: 'Another family',
        goal: 'Asks for help with words', detail: 'Uses a word or a sign for “help” five times a day.', activity: 'Wait five seconds before helping', logs: ['She said “open” at snack time.', '', 'Tired today.'],
        note: 'We practised asking for help with a closed box. Please try the same with the biscuit tin at home.', review: 'Seen in the clinic too. We follow this together.', target: 'K at the start',
        question: 'Two languages at home?', body: 'We speak Hindi and English at home. Should we use only one with our son?', answer: 'Use the languages you speak best with your child. Hearing two languages does not cause a delay.'
    },
    hi: {
        parent: 'आशा (काल्पनिक)', therapist: 'काव्या राव (काल्पनिक)', child: 'मीरा', clinic: 'काल्पनिक क्लिनिक', other: 'एक और परिवार',
        goal: 'बोलकर मदद माँगना', detail: 'दिन में पाँच बार “मदद” का शब्द या इशारा करना।', activity: 'मदद करने से पहले पाँच सेकंड रुकें', logs: ['नाश्ते के समय “खोलो” कहा।', '', 'आज थकी हुई थी।'],
        note: 'हमने बंद डिब्बे के साथ मदद माँगने का अभ्यास किया। घर पर बिस्कुट के डिब्बे के साथ भी यही करें।', review: 'क्लिनिक में भी यही दिखा। हम इस पर साथ में ध्यान दे रहे हैं।', target: 'शुरू में K',
        question: 'घर पर दो भाषाएँ?', body: 'हम घर पर हिंदी और अंग्रेज़ी बोलते हैं। क्या बेटे के साथ सिर्फ़ एक भाषा बोलें?', answer: 'बच्चे से उन भाषाओं में बात करें जो आप सबसे अच्छी बोलते हैं। दो भाषाएँ सुनने से देर नहीं होती।'
    }
};
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * HOUR);
const dateOf = (d: Date) => d.toISOString().slice(0, 10);

/** One made-up family with a therapist and a few weeks of history. Written as the owner of the database, because history lies in the past. */
export async function makeFamily(db: Database, locale: Locale) {
    const w = words[locale], parent = randomUUID(), therapist = randomUUID();
    await db.insert(s.accounts).values([{ id: parent, displayName: w.parent, locale }, { id: therapist, displayName: w.therapist, locale }]);
    const [clinic] = await db.insert(s.clinics).values({ name: w.clinic }).returning();
    await db.insert(s.clinicMembers).values({ clinicId: clinic.id, accountId: therapist, role: 'therapist' });
    const born = dateOf(daysAgo(4.4 * 365));
    const childId = await asCaller(db, { accountId: parent, aal: 'aal1' }, async tx => {
        const made = await tx.execute(sql`select app.create_child(${w.child}, ${born}::date, '{hi,en}'::text[], 'mother') as id`) as unknown as { rows: { id: string }[] };
        return made.rows[0].id;
    });
    const documents = await db.select().from(s.consentDocuments);
    for (const purpose of ['care', 'camera', 'voice'] as const) {
        const newest = documents.filter(d => d.purpose === purpose && d.locale === locale).sort((a, b) => b.version - a.version)[0];
        await db.insert(s.consents).values({ childId, documentId: newest.id, purpose, granted: true, givenBy: parent });
    }
    await db.insert(s.careLinks).values({ childId, clinicId: clinic.id, accountId: therapist, grantedBy: parent });
    await db.insert(s.childPacks).values(['autism', 'speech'].map(packKey => ({ childId, packKey, addedBy: parent }))).onConflictDoNothing();

    // Two sets of answers: two slight concerns, signed off, and later several about talking and sharing
    const set = statements['screen-4'];
    const said: [number, Record<string, 'full' | 'slight'>][] = [[40, { speech2: 'slight', social2: 'slight' }], [5, { speech1: 'full', speech2: 'full', speech3: 'slight', social2: 'slight', social4: 'slight' }]];
    for (const [ago, concerns] of said) {
        const answers = Object.fromEntries(set.questions.map(q => {
            const other = q.concernIf === 'agree' ? 'disagree' : 'agree', side = concerns[q.id] ? q.concernIf as typeof other : other;
            return [q.id, concerns[q.id] === 'slight' ? `slightly_${side}` as const : side];
        }));
        const id = randomUUID(), createdAt = daysAgo(ago);
        await db.insert(s.assessments).values({ id, childId, packKey: 'autism', instrument: set.key, instrumentVersion: set.version, answers, parts: { rounds: [], recordings: [] }, appVersion: 'guest', recordedBy: parent, createdAt });
        const [result] = await db.insert(s.assessmentResults).values({ assessmentId: id, childId, scorer: SCORER, scorerVersion: SCORER_VERSION, ...score(set, answers), createdAt }).returning();
        if (ago > 30) await db.insert(s.resultReviews).values({ childId, resultId: result.id, verdict: 'agree', note: w.review, reviewedBy: therapist, createdAt: daysAgo(ago - 1) });
    }

    const [goal] = await db.insert(s.goals).values({ childId, title: w.goal, detail: w.detail, createdBy: therapist, createdAt: daysAgo(20) }).returning();
    const [activity] = await db.insert(s.activities).values({ childId, goalId: goal.id, title: w.activity, timesAWeek: 5, createdBy: therapist, createdAt: daysAgo(20) }).returning();
    await db.insert(s.activityLogs).values(([[1, 'right', 0], [2, 'easy', 1], [4, 'hard', 2], [9, 'hard', 1]] as const).map(([ago, feeling, note]) =>
        ({ id: randomUUID(), childId, activityId: activity.id, doneOn: dateOf(daysAgo(ago)), feeling, note: w.logs[note], loggedBy: parent, createdAt: daysAgo(ago) })));
    await db.insert(s.speechTargets).values({ childId, title: w.target, stage: 'practise', kind: 'word', language: 'en', items: ['cat', 'key', 'cup', 'kite'], createdBy: therapist, createdAt: daysAgo(20) });

    const [past] = await db.insert(s.appointments).values([
        { childId, accountId: therapist, startsAt: daysAgo(20), minutes: 45, place: 'clinic' as const, createdBy: parent, createdAt: daysAgo(25) },
        { childId, accountId: therapist, startsAt: daysAgo(-3), minutes: 45, place: 'clinic' as const, createdBy: parent, createdAt: daysAgo(2) }
    ]).returning();
    await db.insert(s.visitNotes).values({ childId, appointmentId: past.id, body: w.note, forFamily: true, writtenBy: therapist, createdAt: daysAgo(20) });
    return { parent, therapist, childId };
}

/** What the community page shows. No guest is a moderator, so what one guest writes stays unseen by the others. */
async function makeCommunity(db: Database) {
    for (const w of Object.values(words)) {
        const author = randomUUID();
        await db.insert(s.accounts).values({ id: author, displayName: w.other });
        const [question] = await db.insert(s.communityPosts).values({ topic: 'speech', title: w.question, body: w.body, byProfessional: false, authorId: author, createdAt: daysAgo(3), approvedAt: daysAgo(3) }).returning();
        await db.insert(s.communityPosts).values({ topic: 'speech', parentId: question.id, body: w.answer, byProfessional: true, authorId: author, createdAt: daysAgo(2), approvedAt: daysAgo(2) });
    }
}

/** Answers at `/start` with one key for the parent and one for the therapist, and at `/v2` like the signed-in API. */
export function guestApi(scorer: Scorer, { startsAnHour = 20 } = {}) {
    const router = express.Router(), keys = new Map<string, { guest: Guest; caller: Caller }>();
    let current: { at: number; world: Promise<World> } | null = null;
    const worlds = new Set<World>();

    async function open(): Promise<World> {
        const { db, close } = await openLocalDatabase(), files = memoryFiles();
        await makeCommunity(db);
        const whoIs = async (key: string) => {
            const known = keys.get(key);
            if (!known) throw new Error('Unknown key');
            return known.caller;
        };
        const world: World = { db, close, opened: Date.now(), guests: 0, api: createApi(db, whoIs, files, { shelf: scorer.shelf, speech: Boolean(scorer.speech) }, scoreSoon(db, files, scorer)) };
        worlds.add(world);
        return world;
    }
    /** Guests who come at the same moment share one database, also while it is still being made. */
    function worldForNew() {
        if (!current || Date.now() - current.at > LIFE) {
            const mine = { at: Date.now(), world: open() };
            mine.world.catch(() => { if (current === mine) current = null; });
            current = mine;
        }
        return current.world;
    }
    function sweep() {
        const now = Date.now();
        for (const [key, { guest }] of keys) if (guest.until < now) keys.delete(key);
        for (const world of worlds) {
            if (world.opened + 2 * LIFE > now) continue;
            worlds.delete(world);
            world.close().catch(err => console.error('Could not close a guest database:', (err as Error).message));
        }
    }
    setInterval(sweep, 10 * 60_000).unref();

    router.post('/start', rateLimit({ windowMs: HOUR, max: startsAnHour, standardHeaders: true, legacyHeaders: false }), express.json({ limit: '1kb' }), async (req: Request, res: Response) => {
        const { data } = z.object({ locale: z.enum(['en', 'hi']) }).safeParse(req.body);
        try {
            const world = await worldForNew();
            if (world.guests >= MOST_GUESTS) return void res.status(503).json({ error: 'Too many guests right now' });
            world.guests++;
            const { parent, therapist } = await makeFamily(world.db, data?.locale ?? 'en');
            const guest: Guest = { world, until: Date.now() + LIFE, bytesLeft: MOST_BYTES };
            const give = (accountId: string, aal: Caller['aal']) => {
                const key = randomBytes(32).toString('base64url');
                keys.set(key, { guest, caller: { accountId, aal } });
                return { id: accountId, key };
            };
            res.set('Cache-Control', 'no-store').json({ parent: give(parent, 'aal1'), therapist: give(therapist, 'aal2'), until: guest.until });
        } catch (err) {
            console.error('Could not start a guest:', (err as Error).message);
            res.status(500).json({ error: 'Something went wrong' });
        }
    });
    router.use('/v2', (req, res, next) => {
        const known = keys.get(/^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '');
        if (!known || known.guest.until < Date.now()) return void res.status(401).json({ error: 'Please start again' });
        // The relay for video calls costs money and would carry anybody's traffic
        if (/\/call\/?$/i.test(req.path)) return void res.status(403).json({ error: 'Guests cannot make video calls' });
        if (req.method !== 'GET' && req.method !== 'DELETE') {
            if (req.headers['content-length'] === undefined) return void res.status(411).json({ error: 'The length is missing' });
            known.guest.bytesLeft -= Number(req.headers['content-length']);
            if (!(known.guest.bytesLeft >= 0)) return void res.status(413).json({ error: 'A guest cannot store more' });
        }
        known.guest.world.api(req, res, next);
    });
    router.use((_req, res) => void res.status(404).json({ error: 'Not found' }));
    return Object.assign(router, { close: () => Promise.all([...worlds].map(w => w.close())) });
}
