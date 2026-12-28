/**
 * Writes the tables of made-up cases:  node tests/scenarios/make.ts
 * Every expected result here follows from a rule in the documentation. It is written down before the platform is asked, and never copied from it.
 * Nobody in these tables is a real child. The numbers show how a condition can look in play. They come from no study, so
 * a passed case shows that a feature works, not that a model is accurate.
 */
import { DATA, save, type Row } from './tables.ts';
import { randomFrom } from '../../src/portal/games/engine.ts';

const made = 'made-up';
// ---------- Children ----------

type Look = { right?: number; pace?: number; uneven?: number; missed?: number; hasty?: number; off?: number; wobble?: number; letsGo?: number; letters?: number };
/** The usual child. Each condition changes some of it. */
const usual: Required<Look> = { right: 0.9, pace: 900, uneven: 0.2, missed: 0.05, hasty: 0.08, off: 0.35, wobble: 0.015, letsGo: 0.1, letters: 0.92 };
const LOOKS: Record<string, Look> = {
    'no concern': {},
    autism: { right: 0.8, pace: 1200, missed: 0.12 },
    'speech sounds': {},
    language: { right: 0.65, pace: 1300 },
    ADHD: { right: 0.75, uneven: 0.75, missed: 0.25, hasty: 0.45, letsGo: 0.45 },
    dyslexia: { right: 0.8, pace: 1300, letters: 0.55 },
    movement: { pace: 1300, off: 0.8, wobble: 0.05, letsGo: 0.35, uneven: 0.35 },
    'global delay': { right: 0.5, pace: 2000, uneven: 0.5, missed: 0.35, hasty: 0.3, off: 0.6, wobble: 0.04, letsGo: 0.4, letters: 0.5 },
    'autism and ADHD': { right: 0.7, pace: 1200, uneven: 0.7, missed: 0.25, hasty: 0.4, letsGo: 0.4 },
    'ADHD and dyslexia': { right: 0.7, uneven: 0.7, missed: 0.25, hasty: 0.4, letters: 0.5 },
    'Down syndrome': { right: 0.55, pace: 1800, uneven: 0.4, missed: 0.25, off: 0.6, wobble: 0.04, letsGo: 0.3, letters: 0.55 },
    'cerebral palsy': { right: 0.85, pace: 2200, uneven: 0.4, missed: 0.4, off: 0.95, wobble: 0.07, letsGo: 0.7 },
    'hearing loss': { right: 0.75, pace: 1100 }, stammer: {}, 'selective mutism': { pace: 1400 },
    // The two ends of what can be played
    'answers nothing right': { right: 0, missed: 0.95, hasty: 1, off: 1.1, wobble: 0.09, letsGo: 0.9, letters: 0 },
    'perfect and fast': { right: 1, pace: 350, uneven: 0, missed: 0, hasty: 0, off: 0, wobble: 0, letsGo: 0, letters: 1 }
};
const LONG = 'Once there was a little green alien who came down from the sky. He was sad because he wanted a friend. Then he saw a girl in the park and she was scared. The alien said hello, so they decided to play a game. After that they were happy, and finally the alien went home.';
const STORIES: Record<string, [language: string, text: string]> = {
    full: ['en', LONG], short: ['en', 'The dog ran home.'], list: ['en', 'dog bone rain house dog bone rain house dog dog house bone rain sleep eat run dog'],
    'fourteen words': ['en', 'a dog ran to the park and it saw a cat and it ran'], 'fifteen words': ['en', 'a dog ran to the park and it saw a cat and it ran home'],
    hindi: ['hi', 'एक कुत्ता था। वह भूखा था। उसने अपनी हड्डी हर जगह ढूँढी, फिर बारिश होने लगी और वह घर आ गया।'], none: ['', '']
};
const SCREENS: Record<string, [width: number, height: number, touch: boolean]> = {
    phone: [380, 800, true], 'phone sideways': [800, 380, true], tablet: [820, 1100, true], 'tablet sideways': [1100, 820, true], laptop: [1366, 768, false], 'small phone': [320, 568, true]
};

// name, years, condition, screen, story, concerns, unanswered, camera (yes/no/withdrawn), helped, languages, diagnosis
const people: [string, number, string, string, string, number, number, string, string, string, string?][] = [
    ['Aarav', 4.2, 'no concern', 'phone', 'full', 0, 0, 'yes', 'no', 'hi en'], ['Mia', 6.5, 'no concern', 'tablet', 'full', 0, 0, 'no', 'no', 'en'], ['Kabir', 9.1, 'no concern', 'tablet', 'full', 0, 0, 'yes', 'no', 'en'],
    ['Zara', 12.4, 'no concern', 'laptop', 'full', 0, 0, 'no', 'no', 'en ur'], ['Leo', 7.3, 'no concern', 'phone', 'short', 1, 0, 'no', 'no', 'en'],
    ['Diya', 2.6, 'autism', 'tablet', 'none', 9, 0, 'yes', 'yes', 'hi', 'Autism spectrum disorder|6A02'], ['Rohan', 4.0, 'autism', 'phone', 'short', 6, 0, 'no', 'no', 'hi en', 'Autism spectrum disorder|6A02'],
    ['Ella', 7.8, 'autism', 'tablet', 'list', 3, 0, 'yes', 'no', 'en', 'Autism spectrum disorder|6A02'], ['Ishaan', 10.6, 'autism', 'laptop', 'full', 2, 0, 'withdrawn', 'no', 'en'],
    ['Noah', 5.1, 'speech sounds', 'phone', 'full', 1, 0, 'no', 'no', 'en', 'Developmental speech sound disorder|6A01.0'], ['Tara', 6.9, 'speech sounds', 'tablet', 'full', 0, 0, 'no', 'no', 'en ta'], ['Vihaan', 3.4, 'speech sounds', 'phone', 'hindi', 1, 0, 'no', 'no', 'hi'],
    ['Aisha', 5.8, 'language', 'tablet', 'short', 2, 0, 'no', 'no', 'en', 'Developmental language disorder|6A01.2'], ['Sam', 8.2, 'language', 'tablet', 'list', 1, 0, 'yes', 'no', 'en'],
    ['Arjun', 7.4, 'ADHD', 'tablet', 'full', 1, 0, 'yes', 'no', 'en', 'ADHD, combined|6A05.2'], ['Olivia', 9.9, 'ADHD', 'laptop', 'full', 0, 0, 'no', 'no', 'en'], ['Reyansh', 5.5, 'ADHD', 'phone', 'short', 2, 0, 'no', 'yes', 'hi'], ['Max', 13.2, 'ADHD', 'tablet', 'full', 0, 0, 'yes', 'no', 'en'],
    ['Anaya', 8.0, 'dyslexia', 'tablet', 'full', 0, 0, 'no', 'no', 'en', 'Developmental learning disorder, reading|6A03.0'], ['Finn', 10.5, 'dyslexia', 'laptop', 'full', 0, 0, 'no', 'no', 'en'], ['Kiara', 7.1, 'dyslexia', 'phone', 'full', 0, 0, 'no', 'no', 'hi en'], ['Theo', 11.7, 'dyslexia', 'tablet', 'full', 0, 0, 'no', 'yes', 'en'],
    ['Aditya', 6.0, 'movement', 'phone', 'full', 1, 0, 'yes', 'no', 'en', 'Developmental motor coordination disorder|6A04'], ['Ruby', 8.8, 'movement', 'tablet', 'full', 0, 0, 'yes', 'no', 'en'], ['Dev', 4.7, 'movement', 'tablet', 'short', 2, 0, 'withdrawn', 'no', 'hi'],
    ['Saanvi', 5.9, 'global delay', 'tablet', 'none', 8, 0, 'yes', 'yes', 'hi', 'Disorder of intellectual development, moderate|6A00.1'], ['Jack', 9.4, 'global delay', 'tablet', 'short', 5, 0, 'no', 'no', 'en'],
    ['Meera', 7.7, 'autism and ADHD', 'tablet', 'full', 4, 0, 'yes', 'no', 'en'], ['Oscar', 8.9, 'ADHD and dyslexia', 'laptop', 'full', 1, 0, 'no', 'no', 'en'],
    ['Pari', 6.2, 'Down syndrome', 'tablet', 'short', 4, 0, 'no', 'yes', 'hi en', 'Complete trisomy 21|LD40.0'], ['Ivy', 7.5, 'cerebral palsy', 'tablet', 'full', 0, 0, 'yes', 'no', 'en', 'Cerebral palsy|8D2Z'],
    ['Krish', 5.3, 'hearing loss', 'phone', 'short', 3, 0, 'no', 'no', 'hi', 'Hearing loss|AB52'], ['Lily', 8.4, 'stammer', 'tablet', 'full', 0, 0, 'no', 'no', 'en'], ['Nisha', 6.6, 'selective mutism', 'tablet', 'none', 2, 0, 'no', 'no', 'en'],
    // Worst cases
    ['Lowest', 7.6, 'answers nothing right', 'tablet', 'fourteen words', 10, 0, 'yes', 'no', 'en'], ['Highest', 7.6, 'perfect and fast', 'tablet', 'fifteen words', 0, 0, 'yes', 'no', 'en'],
    ['Just born', 0.01, 'global delay', 'phone', 'none', 0, 10, 'no', 'yes', ''], // The platform keeps the month of birth and not the day, so ages are right to a month
    ['Two months before seven', 6.8, 'dyslexia', 'tablet', 'full', 0, 0, 'no', 'no', 'en'], ['Just seven', 7.1, 'dyslexia', 'tablet', 'full', 0, 0, 'no', 'no', 'en'],
    ['Almost eighteen', 17.8, 'dyslexia', 'laptop', 'full', 0, 0, 'no', 'no', 'en'], ['Eighteen', 18.2, 'dyslexia', 'laptop', 'full', 0, 0, 'no', 'no', 'en'],
    ['Phone held sideways', 8.1, 'movement', 'phone sideways', 'full', 0, 0, 'no', 'no', 'en'], ['Smallest screen', 7.9, 'dyslexia', 'small phone', 'full', 0, 0, 'no', 'no', 'en'], ['Tablet held sideways', 9.6, 'no concern', 'tablet sideways', 'full', 0, 0, 'yes', 'no', 'en'],
    ['Half the questions', 5.0, 'autism', 'tablet', 'short', 0, 5, 'no', 'no', 'en'], ['One concern, rest open', 5.0, 'autism', 'tablet', 'short', 1, 9, 'no', 'no', 'en'], ['Three concerns, rest open', 5.0, 'autism', 'tablet', 'short', 3, 7, 'no', 'no', 'en'],
    ['आरोही शर्मा', 7.2, 'dyslexia', 'tablet', 'hindi', 0, 0, 'no', 'no', 'hi sa bho'], ['👧🏽 Émilie-Łucja O’Connor', 8.3, 'no concern', 'tablet', 'full', 0, 0, 'no', 'no', 'fr pl en'], ['<script>alert(1)</script>', 7.5, 'no concern', 'tablet', 'full', 0, 0, 'no', 'no', 'en'],
    ['Robert\'); DROP TABLE children;--', 7.5, 'ADHD', 'tablet', 'full', 0, 0, 'no', 'no', 'en'], ['N'.repeat(100), 7.5, 'no concern', 'tablet', 'full', 0, 0, 'no', 'no', 'en']
];
const children = people.map(([name, years, condition, screen, story, concerns, unanswered, camera, helped, languages, diagnosis = ''], i) => {
    const look = { ...usual, ...LOOKS[condition] }, [width, height, touch] = SCREENS[screen];
    const [language, text] = STORIES[story], older = years >= 7 && years < 18;
    // Every concern of these children is a full answer in the first area, so three (6 points) stand out: see a clinician. One or two, talk to one. None and all answered, nothing. None and some open, no result.
    const advice = concerns >= 3 ? 'urgent' : concerns ? 'monitor' : unanswered ? 'incomplete' : 'routine';
    const hand = !touch ? 'not_touch' : Math.min(width, height) < 600 ? 'phone' : 'tablet';
    return {
        id: `C${String(i + 1).padStart(2, '0')}`, source: made, name, years, condition, screen, width, height, touch, languages, diagnosis, concerns, unanswered, camera, helped, ...look, story: text, story_language: language,
        expect_advice: advice, expect_hand: hand,
        // An answer about the hand needs a touch screen and eight bubbles hit. The player counts its own hits.
        expect_touch: !touch ? 'not_touch' : 'done from 8 hits, else too_few',
        // There are more than 30 rounds of more than 10 children in this table, so nobody is left waiting
        expect_attention: helped === 'yes' ? 'helped' : 'done',
        expect_reading: helped === 'yes' ? 'helped' : !older ? 'age' : hand === 'phone' ? 'phone' : 'done',
        expect_story: !text ? 'no note' : language !== 'en' ? 'language' : text.split(' ').length < 15 ? 'too_short' : 'done',
        expect_movement: camera === 'yes' ? 'done' : 'no note'
    };
});

// ---------- Every person against every door ----------

/** Who may do what with one child's record. G guardian, L linked professional. Everyone else is refused everywhere. */
const RIGHTS: [method: string, path: string, who: string][] = [
    ['get', '', 'GL'], ['patch', '', 'G'], ['post', '/guardians', 'G'], ['post', '/guardian-checks', 'L'], ['post', '/packs', 'GL'], ['post', '/diagnoses', 'L'], ['get', '/consents', 'GL'], ['post', '/consents', 'G'],
    ['get', '/care-links', 'GL'], ['post', '/care-links', 'G'], ['get', '/access-log', 'GL'], ['get', '/assessments', 'GL'], ['post', '/assessments', 'GL'], ['post', '/results/:result/reviews', 'L'], ['get', '/timeline', 'GL'],
    ['get', '/games', 'GL'], ['get', '/games/:round', 'GL'], ['post', '/games', 'GL'], ['post', '/game-menus', 'GL'], ['get', '/speech', 'GL'], ['post', '/speech/history', 'GL'], ['post', '/speech/targets', 'L'], ['post', '/speech/screening', 'GL'],
    ['post', '/speech/recordings', 'GL'], ['get', '/speech/recordings/:recording', 'GL'], ['post', '/speech/recordings/:recording/marks', 'L'], ['delete', '/speech/recordings/:recording', 'G'], ['delete', '/speech/targets/:target', 'L'],
    ['get', '/stories', 'GL'], ['post', '/stories', 'GL'], ['get', '/model-notes', 'L'], ['get', '/plan', 'GL'], ['get', '/week', 'GL'], ['post', '/goals', 'GL'], ['post', '/activities', 'L'], ['post', '/activity-logs', 'GL'],
    ['delete', '/activities/:activity', 'L'], ['post', '/goals/:goal/end', 'L'], ['get', '/appointments', 'GL'], ['post', '/appointments', 'GL'], ['post', '/appointments/:visit/call', 'GL'], ['post', '/appointments/:visit/notes', 'L'],
    ['delete', '/appointments/:visit', 'GL'], ['post', '/deletion', 'G'], ['delete', '/deletion', 'G'], ['delete', '/care-links/:link', 'GL']
];
const PEOPLE = ['guardian', 'linked professional', 'another family', 'professional who is not linked', 'linked professional without the second step', 'clinic admin', 'moderator', 'signed in without an account', 'nobody signed in'];
const access = RIGHTS.flatMap(([method, path, who]) => PEOPLE.map(person => ({
    source: made, person, method, path: `/children/:childId${path}`,
    // The record does not even show that it exists to someone with no part in it
    expect: person === 'guardian' ? (who.includes('G') ? 'allowed' : 'refused') : person === 'linked professional' ? (who.includes('L') ? 'allowed' : 'refused') : person === 'nobody signed in' ? 'sign in first' : 'not found'
}))).map((r, i) => ({ id: `A${String(i + 1).padStart(3, '0')}`, ...r }));

// ---------- Calendar ----------

const visits = ([
    ['tomorrow at the clinic', 24, 30, 'clinic', 'guardian', 'booked'], ['by phone in an hour', 1, 15, 'phone', 'guardian', 'booked'], ['at home in a year', 24 * 365, 60, 'home', 'linked professional', 'booked'],
    ['shortest visit', 24, 5, 'video', 'guardian', 'booked'], ['longest visit', 24, 240, 'video', 'guardian', 'booked'], ['too short', 24, 4, 'clinic', 'guardian', 'bad'], ['too long', 24, 241, 'clinic', 'guardian', 'bad'],
    ['no length', 24, 0, 'clinic', 'guardian', 'bad'], ['half a minute more', 24, 30.5, 'clinic', 'guardian', 'bad'], ['yesterday', -24, 30, 'clinic', 'guardian', 'bad'], ['one minute ago', -1 / 60, 30, 'clinic', 'guardian', 'bad'],
    ['on the moon', 24, 30, 'moon', 'guardian', 'bad'], ['by a professional who is not linked', 24, 30, 'clinic', 'professional who is not linked', 'not found'], ['by another family', 24, 30, 'clinic', 'another family', 'not found'],
    ['over midnight', 23.9, 60, 'video', 'guardian', 'booked'], ['29 February 2028', 0, 30, 'clinic', 'guardian', 'booked', '2028-02-29T10:00:00Z'], ['29 February 2027 does not exist', 0, 30, 'clinic', 'guardian', 'bad', '2027-02-29T10:00:00Z'],
    ['time with an offset', 0, 30, 'clinic', 'guardian', 'bad', '2028-03-01T10:00:00+05:30'], ['only a day', 0, 30, 'clinic', 'guardian', 'bad', '2028-03-01'], ['words', 0, 30, 'clinic', 'guardian', 'bad', 'tomorrow-ish']
] as [string, number, number, string, string, string, string?][]).map(([scenario, hours, minutes, place, by, expect, startsAt = ''], i) => ({ id: `V${String(i + 1).padStart(2, '0')}`, source: made, scenario, hours_from_now: hours, starts_at: startsAt, minutes, place, by, expect }));

// ---------- Therapy plan: practice written down by the family ----------

const practice = ([
    ['three of three this week', 3, '0 -1 -2', 'saved', 3], ['once of seven', 7, '0', 'saved', 1], ['more than asked', 1, '0 -1 -2 -3', 'saved', 4], ['twice on one day', 14, '0 0', 'saved', 2], ['twenty-one a week, once done', 21, '0', 'saved', 1],
    ['six days back counts', 1, '-6', 'saved', 1], ['a week back is saved, but belongs to last week', 1, '-7', 'saved', 0], ['eight days back is too late', 1, '-8', 'refused', 0], ['tomorrow, for a family whose day starts earlier', 1, '1', 'saved', 1],
    ['in two days', 1, '2', 'refused', 0], ['a year back', 1, '-365', 'refused', 0]
] as [string, number, string, string, number][]).map(([scenario, times, days, expect, week], i) => ({ id: `P${String(i + 1).padStart(2, '0')}`, source: made, scenario, times_a_week: times, days, expect, expect_this_week: week }));

// ---------- Rounds no child would play, and what each model must do with them ----------

const oddRounds = ([
    ['no events at all', 'bubbles', 'nothing', 'touch', 'too_few'], ['no events at all', 'trace', 'nothing', 'touch', 'too_few'], ['no events at all', 'stars', 'nothing', 'attention', 'too_few'], ['no events at all', 'letters', 'nothing', 'dyslexia', 'not_finished'],
    ['every touch in one place', 'bubbles', 'same place', 'touch', 'too_few'], ['touches far outside the board', 'bubbles', 'far away', 'touch', 'too_few'], ['touches without a place', 'bubbles', 'no place', 'touch', 'too_few'],
    ['places written as words', 'bubbles', 'words', 'touch', 'too_few'], ['line drawn in no time at all', 'trace', 'no time', 'touch', 'a finite answer'], ['lines drawn a thousand times too slowly', 'trace', 'very slow', 'touch', 'a finite answer'],
    ['a tap every ten milliseconds', 'stars', 'hammering', 'attention', 'a finite answer'], ['round given up after five seconds', 'stars', 'given up', 'attention', 'not_finished'], ['only clouds touched', 'stars', 'clouds only', 'attention', 'a finite answer'],
    ['a tile that is not there', 'letters', 'no such tile', 'dyslexia', 'a finite answer'], ['nothing touched in 32 questions', 'letters', 'no touch', 'dyslexia', 'a finite answer'], ['stopped after ten questions', 'letters', 'ten questions', 'dyslexia', 'not_finished'],
    ['the body never moves', 'moves', 'still', 'movement', 'a finite answer'], ['the body is one point', 'moves', 'one point', 'movement', 'no_camera'], ['a body as large as a house', 'moves', 'huge', 'movement', 'a finite answer'],
    ['points jump from place to place', 'moves', 'jumping', 'movement', 'a finite answer'], ['half of the points missing', 'moves', 'half', 'movement', 'no_camera'], ['camera lost after one second', 'moves', 'one second', 'movement', 'no_camera'],
    ['3,000 events, the most a round may hold', 'stars', 'most', 'attention', 'a finite answer'], ['looks away the whole round', 'stars', 'away', 'looking', 'a finite answer'], ['19 looks, one too few', 'stars', '19 looks', 'looking', 'too_few'], ['20 looks, just enough', 'stars', '20 looks', 'looking', 'a finite answer']
] as string[][]).map(([scenario, game, how, head, expect], i) => ({ id: `R${String(i + 1).padStart(2, '0')}`, source: made, scenario, game, how, head, expect }));

// ---------- Which models count, and which only advise ----------

/** The line is 75% right on people the model never learned from, taken from a model's lowest such result. */
const advice = ([
    ['speech', '', '', 'counts'], ['movement', '', '', 'counts'], ...['phone', 'tablet'].flatMap(device => [['touch', device, 'taps', 'advises'], ['touch', device, 'drags', 'counts'], ['touch', device, 'both', 'counts']]),
    ['story', '', '', 'advises'], ['attention', '', '', 'advises'], ['looking', '', '', 'advises'], ['dyslexia', '', '', 'advises']
]).map(([head, device, from, expect], i) => ({ id: `L${String(i + 1).padStart(2, '0')}`, source: made, head, device, from, expect }));

const random = randomFrom(2026), some = <T>(list: T[]) => list[Math.floor(random() * list.length)];
const words = 'the a dog alien girl park sad happy because then ran saw friend home big little and he she they said scared want wanted to in'.split(' ');
const stories = ([
    ['one word 1,000 times', 'en', 'dog '.repeat(1000).trim(), 'done'], ['the longest story allowed', 'en', 'a dog ran. '.repeat(545).slice(0, 5999).trim(), 'done'], ['one character too many', 'en', 'x'.repeat(6001), 'bad'], ['only spaces', 'en', '     ', 'bad'],
    ['only full stops', 'en', '. '.repeat(40).trim(), 'too_short'], ['only pictures', 'en', '🐶🦴🌧️🏠'.repeat(20), 'too_short'], ['numbers only', 'en', Array.from({ length: 30 }, (_, i) => i).join(' '), 'done'], ['capitals without a full stop', 'en', LONG.toUpperCase().replace(/[.,]/g, ''), 'done'],
    ['a web page', 'en', `<b>${LONG}</b><script>alert(1)</script>`, 'done'], ['Hindi marked as English', 'en', STORIES.hindi[1], 'too_short'], ['English marked as Hindi', 'hi', LONG, 'language'], ['an unseen zero character', 'en', `${LONG}\u0000`, 'bad'], ['a language that is not a code', 'english', LONG, 'bad'],
    ...Array.from({ length: 12 }, (_, i) => [`random words, ${15 + i * 25} long`, 'en', Array.from({ length: 15 + i * 25 }, () => some(words)).join(' '), 'done'])
] as string[][]).map(([scenario, language, text, expect], i) => ({ id: `T${String(i + 1).padStart(2, '0')}`, source: made, scenario, language, text, expect }));

for (const [name, rows] of Object.entries({ children, access, visits, practice, 'odd-rounds': oddRounds, advice, stories } as Record<string, Row[] | Record<string, unknown>[]>)) {
    save(DATA, name, rows);
    console.log(`${name}: ${rows.length} rows`);
}
