/** Rules that can be checked for every possible input, not only for examples. */
import { score } from '../../server/screening/rules.ts';
import { statements } from '../../server/screening/statements.ts';
import { SCALE, SETS, type Answers, type Question } from '../../src/portal/screening.ts';
import { orderIdeas } from '../../src/portal/ideas.ts';
import { CHANCE_SHARE, nextLevel, withChance } from '../../src/portal/games/engine.ts';
import { summarise, type Note } from '../../server/models/heads.ts';
import type { Head } from '../../server/models/portable.ts';
import { check, table } from './tables.ts';

/** Written out once more, apart from the app's own code: what each answer counts on each side */
const COUNTS = { agree: { agree: 2, slightly_agree: 1 }, disagree: { disagree: 2, slightly_disagree: 1 } } as Record<string, Record<string, number>>;
const counted = (qs: Question[], answers: Answers) => qs.reduce((n, q) => n + (COUNTS[q.concernIf][answers[q.id] ?? ''] ?? 0), 0);
const CHOICES = [...SCALE, undefined];

function expected(questions: Question[], answers: Answers) {
    const of = (domain: string) => counted(questions.filter(q => q.domain === domain), answers);
    if (of('lost') > 0 || ['social', 'speech', 'attention', 'learning', 'movement'].some(d => of(d) >= 5) || counted(questions, answers) >= 10) return 'urgent';
    return counted(questions, answers) ? 'monitor' : questions.some(q => !answers[q.id]) ? 'incomplete' : 'routine';
}

export function rules() {
    const wrong: Record<string, number> = {}, seen: Record<string, number> = {}, faults = { shown: 0, raised: 0, order: 0 };
    let ordered = 0;
    const tryOut = (questions: Question[], answers: Answers) => {
        const want = expected(questions, answers);
        seen[want] = (seen[want] ?? 0) + 1;
        if (score({ key: '', version: '', questions }, answers).advice !== want) wrong[want] = (wrong[want] ?? 0) + 1;
    };
    // The same numbers in every run
    let seed = 20_261_228;
    const random = (n: number) => { seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31; return Math.floor(seed / 2 ** 31 * n); };
    for (const key of SETS) {
        const { questions } = statements[key], calm = Object.fromEntries(questions.map(q => [q.id, 'neutral' as const]));
        // Every way to answer or skip the statements of one area, while the others are neutral
        for (const domain of new Set(questions.map(q => q.domain))) {
            const own = questions.filter(q => q.domain === domain);
            for (let n = 0; n < 6 ** own.length; n++) {
                const answers: Answers = { ...calm };
                for (let i = 0, rest = n; i < own.length; i++, rest = Math.floor(rest / 6)) answers[own[i].id] = CHOICES[rest % 6];
                tryOut(questions, answers);
            }
        }
        // And all areas together, by chance. Fewer or more concerns in turn, or nearly all of them would be far over the limit.
        for (let n = 0; n < 30_000; n++) {
            const share = n % 10;
            const answers: Answers = Object.fromEntries(questions.map(q => [q.id, random(20) < share ? CHOICES[random(6)] : 'neutral']));
            tryOut(questions, answers);
            const ideas = orderIdeas(questions, answers);
            ordered++;
            for (const area of ['together', 'sharing', 'telling', 'pretend', 'focus', 'learning', 'moving']) {
                const given = questions.filter(q => q.idea === area && answers[q.id]), points = counted(given, answers), got = ideas.find(i => i.area === area)!;
                // More than half of what the answers could count: three ideas, any at all: two. Every answer can count 2.
                if (got.show !== (points > given.length ? 3 : points ? 2 : 1)) faults.shown++;
                if (got.raised !== points > 0) faults.raised++;
            }
            if (ideas.at(-1)!.area !== 'everyday' || ideas.some((d, i) => i && d.show > ideas[i - 1].show)) faults.order++;
        }
    }
    for (const advice of ['urgent', 'monitor', 'routine', 'incomplete']) check('Questionnaire', advice, `all ${seen[advice].toLocaleString('en')} answer patterns that mean "${advice}"`, 0, wrong[advice] ?? 0, 'rule');
    for (const [what, n] of Object.entries(faults)) check('Ideas for home', what, `ideas for ${ordered.toLocaleString('en')} sets of answers: ${{ shown: 'how many of every area', raised: 'which areas are named as a concern', order: 'most pressing first' }[what]}`, 0, n, 'rule');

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
