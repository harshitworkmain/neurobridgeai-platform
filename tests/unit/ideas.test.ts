/** The ideas for home and the child's day. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayOf, stepNow } from '../../src/portal/day.ts';
import { en } from '../../src/portal/en.ts';
import { hi } from '../../src/portal/hi.ts';
import { orderIdeas } from '../../src/portal/ideas.ts';

const questions = [['a', 'social_attention'], ['b', 'joint_attention'], ['c', 'joint_attention'], ['d', 'communication'], ['e', 'imaginative_play']].map(([id, domain]) => ({ id, domain, concernIf: 'no' as const }));

test('areas that raised a concern come first, with more ideas', () => {
    const order = orderIdeas(questions, { a: 'yes', b: 'no', c: 'yes', d: 'no', e: 'yes' });
    assert.deepEqual(order.map(o => [o.area, o.raised, o.show]), [['telling', true, 3], ['sharing', true, 2], ['together', false, 1], ['pretend', false, 1], ['everyday', false, 1]]);
    assert.ok(orderIdeas(questions, null).every(o => !o.raised && o.show === 1));
});

test('every idea has a title, a text and minutes in both languages', () => {
    for (const texts of [en, hi]) for (const [area, { list }] of Object.entries(texts.ideas.areas)) {
        assert.equal(list.length, area === 'everyday' ? 1 : 3);
        for (const idea of list) assert.ok(idea.length === 3 && idea.every(Boolean) && Number(idea[2]) > 0, idea[0]);
    }
});

test('the day holds open practice that is still wanted this week', () => {
    const activity = (id: string, timesAWeek: number, endedAt: string | null = null) => ({ id, goalId: 'g', title: id, timesAWeek, endedAt, createdAt: '' }) as never;
    const log = (activityId: string, doneOn: string) => ({ id: activityId + doneOn, activityId, doneOn, feeling: 'right', note: '' }) as never;
    const steps = dayOf([activity('open', 3), activity('enough', 1), activity('today', 1), activity('ended', 1, '2026-01-01')], [log('enough', '2026-06-08'), log('today', '2026-06-10'), log('open', '2026-06-01')], '2026-06-10', '2026-06-03', 60);
    assert.deepEqual(steps.flatMap(s => 'activity' in s ? [[s.activity.id, s.done]] : []), [['open', false], ['today', true]]);
    assert.ok(steps.every((s, i) => !i || s.at > steps[i - 1].at), 'in order');
    assert.equal(steps[0].at, 480);
    assert.deepEqual([stepNow(steps, 0), stepNow(steps, 480), stepNow(steps, 1439)], [-1, 0, steps.length - 1]);
});
