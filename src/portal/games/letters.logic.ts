/**
 * Letter Detective: 32 short language questions in the order of the game-based test of Rello and others (PLOS ONE, 2020),
 * rebuilt in English. Every touch is right or wrong, and each question counts touches, right ones and wrong ones.
 * It is a check, not practice, so it has Measure mode only and every child gets the same questions.
 */
import { randomFrom, shuffled, type Logic } from './engine.ts';

export const QUESTIONS = 32;
/** Seconds for each question. Measure mode uses the middle one. */
const SECONDS = [35, 30, 25, 20, 15];
/** How long the letters to remember stay: a start plus a little for each letter */
const PREVIEW = [1500, 600];

export const GROUPS = ['letterNames', 'syllables', 'words', 'visual', 'madeUp', 'fixLetter', 'findError', 'rearrange', 'memory', 'dictation'] as const;
export type Group = typeof GROUPS[number];

/** Find every tile that matches what is said (or shown, where nothing is said): the target, three look-alikes, and the side of the grid. */
const FIND: [Group, boolean, string, string[], number][] = [
    ['letterNames', true, 'e', ['a', 'o', 'c'], 3], ['letterNames', true, 'b', ['d', 'p', 'q'], 3], ['letterNames', true, 'm', ['n', 'w', 'u'], 4], ['letterNames', true, 'f', ['t', 'l', 'j'], 4],
    ['syllables', true, 'ba', ['da', 'pa', 'ga'], 3], ['syllables', true, 'mo', ['no', 'om', 'mu'], 3], ['syllables', true, 'ti', ['di', 'it', 'li'], 4], ['syllables', true, 'sha', ['cha', 'sa', 'ash'], 4],
    ['syllables', true, 'bra', ['bar', 'pra', 'dra'], 4],
    ['words', true, 'cat', ['cot', 'cap', 'tac'], 3], ['words', true, 'ship', ['chip', 'sip', 'shop'], 4], ['words', true, 'bed', ['bad', 'deb', 'ped'], 4], ['words', true, 'spot', ['stop', 'pots', 'spat'], 4],
    ['visual', false, 'p', ['q', 'b', 'd'], 4], ['visual', false, 'n', ['u', 'h', 'm'], 4], ['visual', false, 'saw', ['was', 'sam', 'sow'], 4], ['visual', false, 'on', ['no', 'an', 'oh'], 5],
    ['madeUp', true, 'blit', ['plit', 'blid', 'bilt'], 3], ['madeUp', true, 'frob', ['throb', 'forb', 'frop'], 4], ['madeUp', true, 'snad', ['snab', 'smad', 'sand'], 4], ['madeUp', true, 'glemp', ['glenp', 'klemp', 'gelmp'], 4]
];
/** A word with one wrong letter, beside the right word */
const FIX: [string, string][][] = [
    [['house', 'hoase'], ['apple', 'appke'], ['water', 'watar'], ['green', 'greon'], ['table', 'tabke'], ['happy', 'hapqy'], ['music', 'musoc'], ['river', 'rivar']],
    [['elephant', 'elephamt'], ['tomorrow', 'tomorrov'], ['birthday', 'birthdey'], ['mountain', 'mountein'], ['hospital', 'hospitel'], ['computer', 'compuder'], ['sandwich', 'sandwidh'], ['dinosaur', 'dinosaor']]
];
/** A sentence with one wrong word, marked with a star */
const ERRORS = [
    ['The cat sat on the *mta', 'I like to *dirnk milk', 'We *paly in the park', 'She has a red *blal', 'The *brid can fly', 'He reads a *boko', 'My *dgo is brown', 'The sun is *hto'],
    ['My brother rides his *biek to school', 'We saw a big *elefant at the zoo', 'The children *jupm over the puddle', 'Please close the *windoe at night', 'Her sister bakes *braed on Sunday', 'The rabbit eats a *carot quickly'],
    ['The girls *is singing a song', 'He *go to school every day', 'Two *dog are in the garden', 'She *have a new red coat', 'They *was happy at the party', 'I see three *bird in the tree']
];
/** Parts to put in order, with a dash between them */
const ORDERS = [
    ['b-i-r-d', 'j-u-m-p', 'f-r-o-g', 's-t-a-r', 'm-i-l-k', 'h-a-n-d', 's-h-i-p', 'l-a-m-p'],
    ['ba-na-na', 'el-e-phant', 'but-ter-fly', 'to-ma-to', 'um-brel-la', 'di-no-saur', 'com-pu-ter', 'croc-o-dile'],
    ['the-dog-runs-fast', 'I-like-red-apples', 'we-play-in-the-park', 'my-cat-sleeps-all-day', 'she-reads-a-long-book', 'birds-fly-over-the-sea']
];
const MEMORY = ['k-t-m', 'r-b-s-f', 'd-n-p-g', 'l-h-c-t-z', 'm-r-k-b-f', 's-d-g-n-p-w'];
const DICTATION = [['sun', 'frog', 'table', 'window', 'garden', 'pencil'], ['mip', 'trab', 'glosk', 'fendle', 'sprow', 'dabit']];
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

export type Kind = 'find' | 'spot' | 'order';
export type Plan = { group: Group; kind: Kind };
/** The 32 questions: 4 letter names, 5 syllables, 4 words, 4 by sight, 4 made-up words, 2 wrong letters, 3 wrong words, 3 to put in order, 1 to remember, 2 to spell. */
export const PLAN: Plan[] = [
    ...FIND.map(([group]) => ({ group, kind: 'find' as const })), ...FIX.map(() => ({ group: 'fixLetter' as const, kind: 'spot' as const })),
    ...ERRORS.map(() => ({ group: 'findError' as const, kind: 'spot' as const })), ...ORDERS.map(() => ({ group: 'rearrange' as const, kind: 'order' as const })),
    { group: 'memory', kind: 'order' }, ...DICTATION.map(() => ({ group: 'dictation' as const, kind: 'order' as const }))
];

/** What is on the screen: the tiles, what to say aloud or show above them, and which touches are right. */
export type Item = { tiles: string[]; say: string | null; show: string | null; target: string | null; wrong: number | null; need: string[] | null; memory: boolean };
export type Count = { clicks: number; hits: number; misses: number };
export type State = {
    seed: number; seconds: number; at: number; started: number | null; item: Item | null; made: number; itemAt: number; hidden: boolean;
    used: number[]; progress: number; counts: Count[];
};

const none = { say: null, show: null, target: null, wrong: null, need: null, memory: false };
/** The same seed, question and number always give the same tiles. */
export function makeItem(seed: number, question: number, made: number): Item {
    const random = randomFrom(seed * 131 + question * 977 + made * 7919 + 1);
    if (question < FIND.length) {
        const [, spoken, target, others, side] = FIND[question];
        const count = side * side, targets = Math.max(2, Math.round(count * 0.3));
        const tiles = shuffled([...Array.from({ length: targets }, () => target), ...Array.from({ length: count - targets }, () => others[Math.floor(random() * others.length)])], random);
        return { ...none, tiles, target, say: spoken ? target : null, show: spoken ? null : target };
    }
    let n = question - FIND.length;
    if (n < FIX.length) {
        const [right, shown] = FIX[n][made % FIX[n].length];
        return { ...none, tiles: shown.split(''), wrong: shown.split('').findIndex((c, i) => c !== right[i]) };
    }
    if ((n -= FIX.length) < ERRORS.length) {
        const words = ERRORS[n][made % ERRORS[n].length].split(' ');
        return { ...none, tiles: words.map(w => w.replace('*', '')), wrong: words.findIndex(w => w.startsWith('*')) };
    }
    if ((n -= ERRORS.length) < ORDERS.length) {
        const need = ORDERS[n][made % ORDERS[n].length].split('-');
        // A word is said aloud. A sentence is not: its words only fit one way round.
        return { ...none, tiles: shuffled(need, random), need, say: n === 2 ? null : need.join('') };
    }
    const extra = (need: string[]) => shuffled(ALPHABET.filter(c => !need.includes(c)), random).slice(0, 2);
    if ((n -= ORDERS.length) === 0) {
        const need = MEMORY[made % MEMORY.length].split('-');
        return { ...none, tiles: shuffled([...need, ...extra(need)], random), need, memory: true };
    }
    const word = DICTATION[n - 1][made % DICTATION[n - 1].length], need = word.split('');
    return { ...none, tiles: shuffled([...need, ...extra(need)], random), need, say: word };
}

const fresh = (s: State, t: number, made: number): State => ({ ...s, item: makeItem(s.seed, s.at, made), made, itemAt: t, hidden: false, used: [], progress: 0 });
const hideAt = (s: State) => s.itemAt + PREVIEW[0] + PREVIEW[1] * (s.item?.need?.length ?? 0);
export const endsAt = (s: State) => s.started === null ? null : s.started + s.seconds * 1000;

export const lettersLogic: Logic<State> = {
    key: 'letters', version: 1, measureLevel: 3, moving: true, waits: true, measureOnly: true,
    start: (seed, level) => ({ seed, seconds: SECONDS[level - 1], at: 0, started: null, item: null, made: 0, itemAt: 0, hidden: false, used: [], progress: 0, counts: [] }),
    apply(s, { t, type, data }) {
        if (s.at >= QUESTIONS) return s;
        if (type === 'go') return s.started === null ? fresh({ ...s, started: t, counts: [...s.counts, { clicks: 0, hits: 0, misses: 0 }] }, t, 0) : s;
        const item = s.item;
        if (s.started === null || !item) return s;
        if (type === 'time') return { ...s, at: s.at + 1, started: null, item: null };
        if (type === 'hide') return { ...s, hidden: true };
        const tile = Number(data.tile);
        if (type !== 'tap' || !Number.isInteger(tile) || tile < 0 || tile >= item.tiles.length || s.used.includes(tile) || (item.memory && !s.hidden)) return s;
        const right = item.target !== null ? item.tiles[tile] === item.target : item.wrong !== null ? tile === item.wrong : item.tiles[tile] === item.need![s.progress];
        const counts = s.counts.map((c, i) => i === s.at ? { clicks: c.clicks + 1, hits: c.hits + Number(right), misses: c.misses + Number(!right) } : c);
        if (!right) return { ...s, counts };
        const used = [...s.used, tile], progress = s.progress + 1;
        const finished = item.target !== null ? !item.tiles.some((x, i) => x === item.target && !used.includes(i)) : item.wrong !== null || progress === item.need!.length;
        return finished ? fresh({ ...s, counts }, t, s.made + 1) : { ...s, counts, used, progress };
    },
    next(s) {
        const end = endsAt(s);
        if (end === null) return null;
        return s.item?.memory && !s.hidden && hideAt(s) < end ? { at: hideAt(s), type: 'hide' } : { at: end, type: 'time' };
    },
    done: s => s.at === QUESTIONS,
    success(s) {
        const clicks = s.counts.reduce((sum, c) => sum + c.clicks, 0);
        return clicks ? s.counts.reduce((sum, c) => sum + c.hits, 0) / clicks : 0;
    },
    measures: s => ({
        questionsDone: s.at, touches: s.counts.reduce((sum, c) => sum + c.clicks, 0), right: s.counts.reduce((sum, c) => sum + c.hits, 0),
        wrong: s.counts.reduce((sum, c) => sum + c.misses, 0), secondsEach: s.seconds
    })
};
