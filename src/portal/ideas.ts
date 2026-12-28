/**
 * Play ideas for home, put in order by the newest answers. Simple rules: an area where an answer raised a concern comes first and
 * shows more ideas. Not a treatment plan, and no clinician has checked the list. The camera and the models have no say in it.
 */
import { mostOf, pointsOf, type Answers, type Question } from './screening.ts';

const AREAS = ['together', 'sharing', 'telling', 'pretend', 'focus', 'learning', 'moving'] as const;
export type Area = typeof AREAS[number] | 'everyday';
export type Ordered = { area: Area; raised: boolean; show: 1 | 2 | 3 };

export function orderIdeas(questions: Pick<Question, 'id' | 'idea' | 'concernIf'>[], answers: Answers | null): Ordered[] {
    const areas = AREAS.map(area => {
        const given = questions.filter(q => q.idea === area && answers?.[q.id]);
        const points = given.reduce((sum, q) => sum + pointsOf(q, answers![q.id]), 0), most = given.reduce((sum, q) => sum + mostOf(q), 0);
        return { area, raised: points > 0, show: points > most / 2 ? 3 as const : points > 0 ? 2 as const : 1 as const };
    });
    // Playing together helps every child, whatever the answers say
    return [...areas.sort((a, b) => b.show - a.show), { area: 'everyday', raised: false, show: 1 }];
}
