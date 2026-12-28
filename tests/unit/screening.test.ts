/** The statements and the rules that turn answers into advice. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { earlier } from '../../server/screening/earlier.ts';
import { score } from '../../server/screening/rules.ts';
import { statements } from '../../server/screening/statements.ts';
import { ageInMonths, countConcerns, DOMAINS, NAMED, pointsOf, SCALE, setFor, SETS, SPOKEN, type Answer } from '../../src/portal/screening.ts';
import { en } from '../../src/portal/en.ts';
import { hi } from '../../src/portal/hi.ts';
import { said } from '../support/answers.ts';

const set = statements['screen-4'];
const calm = said(0), advice = (changes: Record<string, Answer | undefined>, from = calm) => score(set, { ...from, ...changes }).advice;

test('every set has 25 statements in both languages, in all areas, worded in both directions', () => {
    for (const key of SETS) {
        const { questions } = statements[key];
        assert.equal(questions.length, 25);
        assert.equal(new Set(questions.map(q => q.id)).size, 25);
        assert.equal(new Set(questions.map(q => q.text.en)).size, 25);
        assert.deepEqual([...new Set(questions.map(q => q.domain))], [...DOMAINS]);
        for (const q of questions) assert.ok(q.text.en && /[\u0900-\u097f]/.test(q.text.hi), q.id);
        // Someone who agrees with everything must not come out as either all well or all worrying
        for (const way of ['agree', 'disagree']) assert.ok(questions.filter(q => q.concernIf === way).length >= 8, `${key} ${way}`);
        assert.ok(questions.filter(q => q.domain === 'lost').length === 1);
    }
});

test('the set follows the age, from the 2nd to the 13th birthday', () => {
    const at = new Date(2026, 11, 28);
    const sets = [['2025-01-01', null], ['2024-12-01', 'screen-2'], ['2023-01-01', 'screen-2'], ['2022-12-01', 'screen-4'], ['2021-01-01', 'screen-4'], ['2020-12-01', 'screen-6'], ['2014-01-01', 'screen-6'], ['2013-12-01', null]] as const;
    for (const [born, expected] of sets) assert.equal(setFor(born, at), expected, born);
    assert.equal(ageInMonths('2024-12-01', at), 24);
});

test('a full answer counts 2, a slight one 1, neutral and the other side nothing', () => {
    assert.deepEqual(SCALE.map(a => pointsOf({ concernIf: 'agree' }, a)), [2, 1, 0, 0, 0]);
    assert.deepEqual(SCALE.map(a => pointsOf({ concernIf: 'disagree' }, a)), [0, 0, 0, 1, 2]);
    assert.deepEqual([pointsOf({ concernIf: 'no' }, 'no'), pointsOf({ concernIf: 'no' }, 'yes'), pointsOf({ concernIf: 'agree' }, undefined)], [1, 0, 0]);
});

test('one area that stands out, or a little in many areas, advises seeing a clinician', () => {
    assert.equal(advice({}), 'routine');
    assert.equal(advice({ social1: 'slightly_disagree' }), 'monitor');
    assert.equal(advice({ social1: 'disagree', social2: 'disagree' }), 'monitor');
    assert.equal(advice({ social1: 'disagree', social2: 'disagree', social3: 'slightly_disagree' }), 'urgent');
    const spread = { social1: 'disagree', social2: 'disagree', speech1: 'disagree', speech2: 'disagree', attention1: 'slightly_disagree' } as const;
    assert.equal(advice(spread), 'monitor');
    assert.equal(advice({ ...spread, attention1: 'disagree' }), 'urgent');
});

test('any sign of lost skills advises seeing a clinician at once', () => {
    for (const answer of ['agree', 'slightly_agree'] as const) assert.equal(advice({ lost1: answer }), 'urgent');
    assert.equal(advice({ lost1: 'neutral' }), 'routine');
});

test('skipped statements never reassure and never hide a concern', () => {
    for (const q of set.questions) {
        assert.equal(advice({ [q.id]: undefined }), 'incomplete');
        assert.equal(score(set, { [q.id]: q.concernIf as Answer }).advice, q.domain === 'lost' ? 'urgent' : 'monitor');
    }
    const none = score(set, {});
    assert.deepEqual([none.advice, none.concernShare], ['incomplete', null]);
    assert.equal(score(set, said(25)).concernShare, 100);
});

test('the advice says nothing about how it was scored that the texts do not say too', () => {
    for (const texts of [en, hi]) for (const number of [' 2', ' 1', ' 5', ' 10']) assert.ok(texts.results.rule.includes(number), number);
});

test('the ten earlier questions can still be read', () => {
    assert.equal(earlier.questions.length, 10);
    assert.equal(countConcerns(earlier.questions, { q1: 'no', q2: 'yes', q3: 'no' }), 2);
    for (const q of earlier.questions) assert.ok(q.text.en && q.text.hi && q.idea);
});

test('the pictures to name have a word in each language', () => {
    for (const words of Object.values(SPOKEN)) assert.equal(new Set(words).size, NAMED.length);
    assert.deepEqual(SPOKEN.hi, NAMED.map(name => hi.games.pictures[name as 'sun']));
});
