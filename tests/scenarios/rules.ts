/** Rules that can be checked for every possible input, not only for examples. */
import { BEHAVIORAL_QUESTIONNAIRE, runFullAnalysis } from '../../server/screening/questionnaire.js';
import { orderIdeas } from '../../src/portal/ideas.ts';
import { CHANCE_SHARE, nextLevel, withChance } from '../../src/portal/games/engine.ts';
import { summarise, type Note } from '../../server/models/heads.ts';
import type { Head } from '../../server/models/portable.ts';
import { check, table } from './tables.ts';

/** The areas of the ideas for home and the questions behind them, as the user guide lists them */
const AREAS = { together: ['q1', 'q5', 'q6', 'q7', 'q8'], sharing: ['q2', 'q4', 'q9'], telling: ['q10'], pretend: ['q3'] };
/** Questions that share one area of the questionnaire. An area's concern is its share of "no". */
const GROUPS = [['q1', 'q5'], ['q6'], ['q7', 'q8'], ['q2', 'q4', 'q9'], ['q10'], ['q3']];

export function rules() {
    // Ten questions, each answered yes, no or not at all: 59,049 ways
    const wrong: Record<string, number> = {}, seen: Record<string, number> = {};
    for (let n = 0; n < 3 ** 10; n++) {
        const answers: Record<string, string> = {};
        for (let q = 1, rest = n; q <= 10; q++, rest = Math.floor(rest / 3)) if (rest % 3) answers[`q${q}`] = rest % 3 === 1 ? 'yes' : 'no';
        const no = Object.values(answers).filter(a => a === 'no').length, open = 10 - Object.keys(answers).length;
        const expected = no >= 3 ? 'urgent' : no ? 'monitor' : open ? 'incomplete' : 'routine';
        const { triage } = runFullAnalysis({ attention_series: [], session_duration: 0, questionnaire_responses: answers } as any) as any;
        seen[expected] = (seen[expected] ?? 0) + 1;
        if (triage.level !== expected) wrong[expected] = (wrong[expected] ?? 0) + 1;
    }
    for (const level of Object.keys(seen)) check('Questionnaire', level, `advice for all ${seen[level].toLocaleString('en')} answer patterns that mean "${level}"`, 0, wrong[level] ?? 0, 'rule');

    // The order of the ideas for home, for every complete set of answers
    const faults = { shown: 0, raised: 0, order: 0 };
    for (let n = 0; n < 1024; n++) {
        const answers = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`q${i + 1}`, n >> i & 1 ? 'no' as const : 'yes' as const]));
        const ideas = orderIdeas(BEHAVIORAL_QUESTIONNAIRE.map((q: any) => ({ id: q.id, domain: q.domain, concernIf: q.risk_if })), answers);
        const concern = (qs: string[]) => Math.max(0, ...GROUPS.filter(g => qs.includes(g[0])).map(g => g.filter(q => answers[q] === 'no').length / g.length));
        for (const [area, qs] of Object.entries(AREAS)) {
            const got = ideas.find(i => i.area === area)!, share = concern(qs);
            // More than six in ten of an area's questions: three ideas, any at all: two
            if (got.show !== (share > 0.6 ? 3 : share > 0 ? 2 : 1)) faults.shown++;
            if (got.raised !== share > 0) faults.raised++;
        }
        if (ideas.at(-1)!.area !== 'everyday' || ideas.some((d, i) => i && d.show > ideas[i - 1].show)) faults.order++;
    }
    for (const [what, n] of Object.entries(faults)) check('Ideas for home', what, `ideas for all 1,024 complete answer sets: ${{ shown: 'how many of every area', raised: 'which areas are named as a concern', order: 'most pressing first' }[what]}`, 0, n, 'rule');

    // The level rule on every level and every share of right answers
    let level = 0, chance = 0;
    for (let from = 1; from <= 5; from++) for (let hit = 0; hit <= 100; hit++) {
        const wanted = Math.min(5, Math.max(1, from + (hit >= 85 ? 1 : hit < 50 ? -1 : 0))), next = nextLevel({ level: from, success: hit / 100, finished: true });
        if (next.level !== wanted) level++;
        const near = [wanted - 1, wanted, wanted + 1].filter(l => l >= 1 && l <= 5);
        for (const r of [0, 0.5, 0.999]) {
            let n = 0;
            const got = withChance(next, () => n++ ? r : 0);
            if (!near.includes(got.level) || Math.abs(got.levelProbability - (CHANCE_SHARE / near.length + (got.level === wanted ? 1 - CHANCE_SHARE : 0))) > 1e-9) chance++;
        }
    }
    check('Games', 'levels', 'the next level for all 5 levels and 101 shares of right answers', 0, level, 'rule');
    check('Games', 'chance', 'a level picked by chance is a neighbour, and its chance is saved right', 0, chance, 'rule');

    // The strongest thing each model can say, five times over. One that counts must be heard, and one that only advises must never set the level.
    const loudest: Record<Head, Record<string, unknown>> = {
        speech: { flagged: [{ word: 'red', sound: 'R', chance: 0.99 }] }, movement: { moves: Array(6).fill({ asked: 'squat', seen: 'tree' }) }, touch: { flagged: true },
        story: { parts: Object.fromEntries(['Char', 'Sett', 'IE', 'Plan', 'Act', 'Con', 'ENP'].map(p => [p, { there: false }])) }, attention: { above: true }, looking: { seconds: 30, on: 0, elsewhere: 30, unseen: 0 }, dyslexia: { flagged: true }
    };
    for (const r of table('advice')) {
        const head = r.head as Head, notes: Note[] = Array.from({ length: 5 }, () => ({ head, state: 'done', output: { ...loudest[head], ...(r.device && { device: r.device, from: r.from }) }, happenedAt: new Date().toISOString() }));
        const { heads, overall } = summarise(notes), one = heads.find(h => h.head === head)!;
        check('Models', r.id, `${[r.head, r.device, r.from].filter(Boolean).join(', ')}: counts, or only advises`, r.expect, one.advisory ? 'advises' : 'counts', 'rule');
        check('Models', r.id, `${[r.head, r.device, r.from].filter(Boolean).join(', ')}: its loudest notes set the overall level`, r.expect === 'counts', overall.level === 'look', 'rule');
    }
    const claps = summarise([{ head: 'movement', state: 'done', output: { moves: Array(6).fill({ asked: 'clap', seen: 'squat' }) }, happenedAt: new Date().toISOString() }]);
    check('Models', 'claps', 'claps alone, which the model cannot read, say nothing about a child', 'unknown', claps.overall.level, 'rule');
}
