/**
 * From the parent's answers to one of four pieces of advice.
 *
 * Only the answers count. What the camera and the recordings gave is kept beside them for the child's professional and can never raise,
 * lower or replace the advice, because no model here has been tested on children in this app.
 *
 * The limits are careful guesses, not the result of a study. A clinician must set the real ones.
 */
import { DOMAINS, mostOf, pointsOf, type Answers, type Domain, type Instrument } from '../../src/portal/screening.ts';

export const SCORER = 'agreement-rules', SCORER_VERSION = '1';
/** Points in one area from which it stands out: at least three answers of up to six */
export const AREA_LIMIT = 5;
/** Points in all areas together, for a child with some difficulty in many of them */
export const TOTAL_LIMIT = 10;

export type Advice = 'urgent' | 'monitor' | 'routine' | 'incomplete';
type AreaResult = { points: number; most: number; answered: number; asked: number; concern: 'much' | 'some' | 'none' };

export function score({ questions }: Instrument, answers: Answers) {
    const areas = {} as Record<Domain, AreaResult>;
    for (const domain of DOMAINS) {
        const asked = questions.filter(q => q.domain === domain), given = asked.filter(q => answers[q.id]);
        const points = given.reduce((sum, q) => sum + pointsOf(q, answers[q.id]), 0);
        // Losing skills is the one sign that every organisation asks parents to act on at once, so any agreement stands out
        const much = domain === 'lost' ? points > 0 : points >= AREA_LIMIT;
        areas[domain] = { points, most: given.reduce((sum, q) => sum + mostOf(q), 0), answered: given.length, asked: asked.length, concern: much ? 'much' : points ? 'some' : 'none' };
    }
    const all = Object.values(areas), sum = (of: 'points' | 'most' | 'answered') => all.reduce((n, a) => n + a[of], 0);
    const points = sum('points'), most = sum('most'), answered = sum('answered');
    const advice: Advice = all.some(a => a.concern === 'much') || points >= TOTAL_LIMIT ? 'urgent' : points ? 'monitor'
        // An unanswered statement must never look like reassurance
        : answered === questions.length ? 'routine' : 'incomplete';
    return { advice, concernShare: advice === 'incomplete' ? null : Math.round(points / most * 100), detail: { areas, points, most, answered, asked: questions.length } };
}
