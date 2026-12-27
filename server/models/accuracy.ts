/**
 * Which models count and which are advice only. This table is the one place to change when a model is tested again.
 * `right` is the macro accuracy on people the model had not learned from: the share it names correctly in each class, averaged over the classes.
 * There are up to three such results: cross-validation by person, a locked test, and data from another study. The LOWEST belongs here.
 * At `MINIMUM` or more a model can set the one-line summary. Below it, a model only adds a remark, however strongly it speaks.
 * `MINIMUM` is a choice for the app, made on 27 December 2026. The tournaments keep the 80% that was fixed before their training.
 */
import { EXTRA } from '../../src/portal/games/moves.logic.ts';
import { HEADS, type Head } from './portable.ts';

export const MINIMUM = 0.75;
/** `held`: why a model stays advice only although its accuracy is high enough. */
export type Score = { right: number; on: string; held?: string };

export const ACCURACY: Record<Exclude<Head, 'touch'>, Score> = {
    // Trained on both studies. Locked tests: 0.874 on 125 speakers, 0.791 on 12 adults of L2-ARCTIC. No study is left to test it from outside:
    // the version before it, which had not learned from L2-ARCTIC, was right for 0.534 there.
    speech: { right: 0.76, on: 'cross-validation, 12 adults with six first languages, L2-ARCTIC' },
    // Other studies could test two moves only, on videos of adults: squats were right in 89%, clapping in 4% (see MOVES_ADVISED)
    movement: { right: 0.849, on: 'cross-validation, 24 children, MMASD, 11 moves. Locked test, 8 children: 0.929' },
    story: {
        right: 0.758, on: '83 new stories, average of the seven parts',
        held: 'It is over the line by less than a point, and the gain from the word counts on new stories (2.1 points, -1.9 to +6.0) may be chance.'
    },
    attention: { right: 0.465, on: '61 children of another study, ds005899' },
    looking: {
        right: 0.759, on: '11 new adults at computers, WebGazer, nine zones of the screen',
        held: 'It was right only 12% of the time for one adult who passed the nine dots, and the app cannot notice that. It has never been tested on children.'
    },
    // The tablet version, the lower of the two. Locked test, 279 children: 0.745. The computer version: 0.756, and 0.758 on 729 children.
    dyslexia: { right: 0.68, on: 'cross-validation, 1,116 children on tablets' }
};
/** Moves the model did not recognise on another study's videos. The page shows what the camera saw, and the summary leaves these turns out. The game adds a turn to a round with one. */
export const MOVES_ADVISED: readonly string[] = [EXTRA];

/**
 * The touch head has a model for each device and for what the hand did, and they are not equally good.
 * Newer models for taps alone, right for 80% and 87%, also need how long the finger stays down and how far it slides. They are not used:
 * they learned from still targets, and in Bubble Pop the bubble moves and is gone at the first touch, so those numbers mean something else here.
 * Cross-validation: 88 people. Locked test: 31. */
export const TOUCH_ACCURACY: Record<string, number> = {
    'phone taps': 0.72, 'phone drags': 0.902, 'phone both': 0.899, 'tablet taps': 0.711, 'tablet drags': 0.914, 'tablet both': 0.919
};

/** Whether a note comes from a model that is good enough to count. */
export function counts(head: Head, output: Record<string, unknown> = {}) {
    if (head === 'touch') return (TOUCH_ACCURACY[`${output.device} ${output.from}`] ?? 0) >= MINIMUM;
    return ACCURACY[head].right >= MINIMUM && !ACCURACY[head].held;
}

/** Heads without any model that is good enough. They only add a remark to the other heads and to the overall picture. */
export const ADVISORY: readonly Head[] = HEADS.filter(head => head === 'touch' ? !Object.values(TOUCH_ACCURACY).some(right => right >= MINIMUM) : !counts(head));
