/**
 * Play ideas for home, put in order by the newest answers. Simple rules: an area where an answer raised a concern comes first and
 * shows more ideas. Not a treatment plan, and no clinician has checked the list. The camera and the models have no say in it.
 */
import type { Instrument } from './api.ts';

/** Which parts of the questions point to which ideas */
const AREAS = {
    together: ['social_attention', 'social_imitation', 'social_engagement'], sharing: ['joint_attention'], telling: ['communication'], pretend: ['imaginative_play']
} as const;
export type Area = keyof typeof AREAS | 'everyday';
export type Ordered = { area: Area; raised: boolean; show: 1 | 2 | 3 };
type Question = Pick<Instrument['questions'][number], 'id' | 'domain' | 'concernIf'>;
type Answers = Record<string, 'yes' | 'no' | undefined>;

export const countConcerns = (questions: Question[], answers: Answers) => questions.filter(q => answers[q.id] === q.concernIf).length;

export function orderIdeas(questions: Question[], answers: Answers | null): Ordered[] {
    const share = (domain: string) => {
        const given = questions.filter(q => q.domain === domain && answers?.[q.id]);
        return given.length ? countConcerns(given, answers!) / given.length : 0;
    };
    const areas = (Object.keys(AREAS) as (keyof typeof AREAS)[]).map(area => {
        const most = Math.max(...AREAS[area].map(share));
        return { area, raised: most > 0, show: most > 0.6 ? 3 as const : most > 0 ? 2 as const : 1 as const };
    });
    // Playing together helps every child, whatever the answers say
    return [...areas.sort((a, b) => b.show - a.show), { area: 'everyday', raised: false, show: 1 }];
}
