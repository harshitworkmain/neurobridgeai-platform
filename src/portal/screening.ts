/** What the screening is made of, shared by the app and the server. The statements themselves are in server/screening. */
import type { Area } from './ideas.ts';

export const SCALE = ['agree', 'slightly_agree', 'neutral', 'slightly_disagree', 'disagree'] as const;
/** 'yes' and 'no' belong to the ten questions used until December 2026 */
export type Answer = typeof SCALE[number] | 'yes' | 'no';
export type Answers = Record<string, Answer | undefined>;
export const DOMAINS = ['social', 'speech', 'attention', 'learning', 'movement', 'lost'] as const;
export type Domain = typeof DOMAINS[number];
export type Question = {
    id: string;
    /** Null for the ten earlier questions */
    domain: Domain | null;
    /** The ideas for home that fit */
    idea: Exclude<Area, 'everyday'> | null;
    concernIf: 'agree' | 'disagree' | 'yes' | 'no';
    text: { en: string; hi: string };
};
export type Instrument = { key: string; version: string; questions: Question[] };

/** The most one answer can count */
export const mostOf = (q: Pick<Question, 'concernIf'>) => q.concernIf === 'yes' || q.concernIf === 'no' ? 1 : 2;
/** A full answer on the side that raises a concern counts 2 (the old yes or no: 1), a slight one 1, everything else 0. */
export const pointsOf = (q: Pick<Question, 'concernIf'>, answer: Answer | undefined) => answer === q.concernIf ? mostOf(q) : answer === `slightly_${q.concernIf}` ? 1 : 0;
export const countConcerns = (questions: Pick<Question, 'id' | 'concernIf'>[], answers: Answers) => questions.filter(q => pointsOf(q, answers[q.id])).length;

export const SETS = ['screen-2', 'screen-4', 'screen-6'] as const;
export type SetKey = typeof SETS[number];
/** Whole months since the month of birth. The day of birth is not known. */
export const ageInMonths = (birthMonth: string, at = new Date()) => {
    const born = new Date(birthMonth);
    return (at.getFullYear() - born.getUTCFullYear()) * 12 + at.getMonth() - born.getUTCMonth();
};
/** The statements for a child of this age: from 2, from 4 and from 6 years, until the 13th birthday. */
export function setFor(birthMonth: string, at?: Date): SetKey | null {
    const age = ageInMonths(birthMonth, at);
    return age < 24 || age >= 156 ? null : age < 48 ? 'screen-2' : age < 72 ? 'screen-4' : 'screen-6';
}

/** Pictures the child names aloud, by their names in games/pictures.ts, and the words expected for them in the same order */
export const NAMED = ['sun', 'fish', 'cat', 'car', 'moon', 'house', 'bird', 'star'];
export const SPOKEN = { en: NAMED, hi: ['सूरज', 'मछली', 'बिल्ली', 'गाड़ी', 'चाँद', 'घर', 'चिड़िया', 'तारा'] };
export type Spoken = keyof typeof SPOKEN;

/** The two games that make up the camera part. The second follows the eyes, so it needs a computer. */
export const CAMERA_GAMES = ['moves', 'stars'] as const;
