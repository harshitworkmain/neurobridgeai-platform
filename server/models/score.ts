/**
 * The job that lets the models read what the app saved, and writes their notes. It works as the owner of the database,
 * because no signed-in person may write a note. It may run twice or on two servers at once without harm.
 */
import { sql, type SQL } from 'drizzle-orm';
import { GAZE_GAMES } from '../../src/portal/gaze.logic.ts';
import { stateAt, type GameEvent } from '../../src/portal/games/engine.ts';
import { bubblesLogic } from '../../src/portal/games/bubbles.logic.ts';
import { lettersLogic, QUESTIONS } from '../../src/portal/games/letters.logic.ts';
import { movesLogic } from '../../src/portal/games/moves.logic.ts';
import { starsLogic } from '../../src/portal/games/stars.logic.ts';
import { traceLogic } from '../../src/portal/games/trace.logic.ts';
import type { Database } from '../database/session.ts';
import type { FileStore } from '../files.ts';
import {
    attentionAnswer, attentionLine, attentionMeasured, dyslexiaAnswer, fingerprint, lookingAnswer, movementAnswer, reference, speechAnswer, storyAnswer, touchAnswer, type Answer
} from './heads.ts';
import type { Device, RoundIn } from './inputs.ts';
import { pick, type Head, type Raw, type Shelf } from './portable.ts';
import type { SpeechService } from './speech.ts';

export type Scorer = { shelf: Shelf; speech: SpeechService | null };
type Only = { childId?: string };
type Round = {
    id: string; childId: string; level: number; seed: number; mode: string; endReason: string; helped: boolean | null; device: Device; createdAt: string; birthMonth: string
};
const rowsOf = async <T>(db: Database, query: SQL) => ((await db.execute(query)) as unknown as { rows: T[] }).rows;
const eventsOf = (db: Database, id: string) => rowsOf<GameEvent>(db, sql`select t, type, data from app.game_events where session_id = ${id} order by n`);
const yearsOld = (birthMonth: string, at: string) => (new Date(at).getTime() - new Date(birthMonth).getTime()) / (365.25 * 24 * 3600 * 1000);

/**
 * The nearest round of another game that the same child finished less than half an hour before, on a device with the same screen:
 * most likely the same hand.
 */
async function roundBefore(db: Database, round: Round, game: { key: string; version: number }): Promise<RoundIn | undefined> {
    const [other] = await rowsOf<{ id: string } & Omit<RoundIn, 'events'>>(db, sql`
        select g.id, g.level, g.seed, g.device from app.game_sessions g join app.game_sessions this on this.id = ${round.id}
        where g.child_id = this.child_id and g.game_key = ${game.key} and g.game_version = ${game.version} and g.helped is not distinct from this.helped
            and g.created_at <= this.created_at and g.created_at > this.created_at - interval '30 minutes'
            and g.device ->> 'width' = this.device ->> 'width' and g.device ->> 'height' = this.device ->> 'height'
        order by g.created_at desc limit 1`);
    return other && { ...other, events: await eventsOf(db, other.id) };
}

async function write(db: Database, head: Head, source: { id: string; childId: string; createdAt: string }, modelId: string, answer: Answer) {
    await db.execute(sql`
        insert into app.model_notes (child_id, head, source_id, model, model_id, state, output, happened_at)
        values (${source.childId}, ${head}, ${source.id}, ${answer.model}, ${modelId}, ${answer.state}, ${JSON.stringify(answer.output)}::jsonb, ${source.createdAt})
        on conflict (head, source_id) do update set model = excluded.model, model_id = excluded.model_id, state = excluded.state, output = excluded.output, updated_at = now()`);
}

/** Rounds of one game that this head has not read with its present files. Only families who agree to care, and no record that waits to be deleted. */
function rounds(db: Database, head: Head, game: { key: string; version?: number }, modelId: string, only: Only, limit: number, extra: SQL = sql``) {
    return rowsOf<Round>(db, sql`
        select g.id, g.child_id as "childId", g.level, g.seed, g.mode, g.end_reason as "endReason", g.helped, g.device, g.created_at as "createdAt", c.birth_month as "birthMonth"
        from app.game_sessions g join app.children c on c.id = g.child_id and c.delete_requested_at is null
        where g.game_key = ${game.key} and g.game_version = coalesce(${game.version ?? null}::int, g.game_version) and app.has_consent(g.child_id, 'care') ${extra}
            and g.child_id = coalesce(${only.childId ?? null}::uuid, g.child_id)
            and not exists (select 1 from app.model_notes n where n.source_id = g.id and n.head = ${head} and n.model_id = ${modelId})
        order by g.created_at desc limit ${limit}`);
}

/** Lets every head that has its model read what is new. Returns how many notes were written. */
export async function scoreNew(db: Database, files: FileStore, { shelf, speech }: Scorer, only: Only = {}, limit = 200): Promise<number> {
    let written = 0;
    const ready = (head: Head) => pick(shelf, head).length > 0;
    const each = async (head: Head, game: { key: string; version?: number }, answer: (round: Round & RoundIn) => Answer | Promise<Answer>, extra?: SQL) => {
        const modelId = fingerprint(shelf, head);
        for (const round of await rounds(db, head, game, modelId, only, limit, extra)) {
            await write(db, head, round, modelId, await answer({ ...round, events: await eventsOf(db, round.id) }));
            written++;
        }
    };

    if (ready('touch')) {
        await each('touch', bubblesLogic, async round => touchAnswer(shelf, 'bubbles', round, await roundBefore(db, round, traceLogic)));
        await each('touch', traceLogic, async round => touchAnswer(shelf, 'trace', round, await roundBefore(db, round, bubblesLogic)));
    }
    if (ready('attention')) {
        await each('attention', starsLogic, round => round.helped ? { state: 'no_answer', model: '', output: { reason: 'helped' } } : attentionMeasured({ ...round, finished: round.endReason === 'finished' }));
        written += await answerAttention(db, shelf);
    }
    // The eye model runs in the browser, so this head needs no file here. Only rounds with looks, and only while the family allows the camera.
    for (const key of GAZE_GAMES) {
        await each('looking', { key }, round => lookingAnswer(key, round.events),
            sql`and app.has_consent(g.child_id, 'camera') and exists (select 1 from app.game_events e where e.session_id = g.id and e.type = 'look')`);
    }
    if (ready('dyslexia')) {
        await each('dyslexia', lettersLogic, round => {
            if (round.helped) return { state: 'no_answer', model: '', output: { reason: 'helped' } };
            const s = stateAt(lettersLogic, round.seed, round.level, round.events);
            const whole = round.mode === 'measure' && s.at === QUESTIONS;
            return dyslexiaAnswer(shelf, whole ? s.counts : null, yearsOld(round.birthMonth, round.createdAt), round.device);
        });
    }
    if (ready('movement')) {
        // Body points are saved only with the family's consent to the camera, and read only while it lasts
        await each('movement', movesLogic, round => {
            const s = stateAt(movesLogic, round.seed, round.level, round.events);
            return movementAnswer(shelf, s.turns.slice(0, s.at).map((move, i) => ({ move, mark: s.results[i] ?? null, poses: s.poses[i] })));
        }, sql`and app.has_consent(g.child_id, 'camera')`);
    }
    if (ready('story')) {
        const modelId = fingerprint(shelf, 'story');
        const stories = await rowsOf<{ id: string; childId: string; createdAt: string; language: string; body: string }>(db, sql`
            select t.id, t.child_id as "childId", t.created_at as "createdAt", t.language, t.body
            from app.story_texts t join app.children c on c.id = t.child_id and c.delete_requested_at is null
            where app.has_consent(t.child_id, 'care') and t.child_id = coalesce(${only.childId ?? null}::uuid, t.child_id)
                and not exists (select 1 from app.model_notes n where n.source_id = t.id and n.head = 'story' and n.model_id = ${modelId})
            order by t.created_at desc limit ${limit}`);
        for (const story of stories) {
            await write(db, 'story', story, modelId, storyAnswer(shelf, story.body, story.language));
            written++;
        }
    }
    if (speech) written += await scoreSpeech(db, files, speech, only, Math.min(limit, 20));
    return written;
}

/** Second step for attention: a measured round gets its answer once enough children have played the same level. */
async function answerAttention(db: Database, shelf: Shelf) {
    const modelId = fingerprint(shelf, 'attention');
    const measured = await rowsOf<{ id: string; childId: string; sourceId: string; createdAt: string; state: string; output: { measures?: Raw }; level: number }>(db, sql`
        select n.id, n.child_id as "childId", n.source_id as "sourceId", n.happened_at as "createdAt", n.state, n.output, g.level
        from app.model_notes n join app.game_sessions g on g.id = n.source_id
        where n.head = 'attention' and n.model_id = ${modelId} and n.state in ('waiting', 'done') and g.game_version = ${starsLogic.version}
        order by n.happened_at desc limit 5000`);
    let written = 0;
    for (const level of new Set(measured.map(r => r.level))) {
        const same = measured.filter(r => r.level === level && r.output.measures);
        const ref = reference(same.map(r => ({ childId: r.childId, measures: r.output.measures! })));
        if (!ref) continue;
        const line = attentionLine(shelf, ref);
        for (const row of same.filter(r => r.state === 'waiting')) {
            await write(db, 'attention', { id: row.sourceId, childId: row.childId, createdAt: row.createdAt }, modelId, attentionAnswer(shelf, row.output.measures!, ref, line));
            written++;
        }
    }
    return written;
}

/** English words and sentences only: the model has heard no other language. A recording the service cannot be reached for is tried again later. */
async function scoreSpeech(db: Database, files: FileStore, speech: SpeechService, only: Only, limit: number) {
    const recordings = await rowsOf<{ id: string; childId: string; createdAt: string; item: string; mimeType: string }>(db, sql`
        select r.id, r.child_id as "childId", r.created_at as "createdAt", r.item, r.mime_type as "mimeType"
        from app.speech_recordings r join app.speech_targets t on t.id = r.target_id and t.language = 'en' and t.kind in ('word', 'sentence')
            join app.children c on c.id = r.child_id and c.delete_requested_at is null
        where r.deleted_at is null and app.has_consent(r.child_id, 'care') and app.has_consent(r.child_id, 'voice')
            and r.child_id = coalesce(${only.childId ?? null}::uuid, r.child_id)
            and not exists (select 1 from app.model_notes n where n.source_id = r.id and n.head = 'speech')
        order by r.created_at desc limit ${limit}`);
    let written = 0;
    for (const recording of recordings) {
        const sound = await files.get(`${recording.childId}/${recording.id}`);
        if (!sound) continue;
        const reply = await speech(sound, recording.mimeType, recording.item);
        const answer: Answer = reply ? speechAnswer(reply) : { state: 'no_answer', model: '', output: { reason: 'too_few' } };
        await write(db, 'speech', recording, reply?.modelId ?? 'none', answer);
        written++;
    }
    return written;
}

/** Scores one child's new things a moment after they are saved, one run at a time, so a note is there when the professional looks. */
export function scoreSoon(db: Database, files: FileStore, scorer: Scorer) {
    const waiting = new Set<string>();
    let busy = false;
    const run = async () => {
        if (busy) return;
        busy = true;
        for (const childId of waiting) {
            waiting.delete(childId);
            await scoreNew(db, files, scorer, { childId }, 50).catch(err => console.error('Could not write model notes:', (err as Error).message));
        }
        busy = false;
    };
    return (childId: string) => { waiting.add(childId); setTimeout(run, 200).unref(); };
}
