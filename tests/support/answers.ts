import { statements } from '../../server/screening/statements.ts';
import type { Answer, SetKey } from '../../src/portal/screening.ts';

/** Answers to one set: the first `concerns` statements raise a concern, the last `open` are left out, the others raise none. */
export const said = (concerns: number, open = 0, slight = false, set: SetKey = 'screen-4'): Record<string, Answer> => {
    const { questions } = statements[set];
    return Object.fromEntries(questions.slice(0, questions.length - open).map((q, i) => {
        const side = i < concerns ? q.concernIf : q.concernIf === 'agree' ? 'disagree' : 'agree';
        return [q.id, (i < concerns && slight ? `slightly_${side}` : side) as Answer];
    }));
};
