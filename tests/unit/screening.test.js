import test from 'node:test';
import assert from 'node:assert/strict';
import { runFullAnalysis, detectRegression, BEHAVIORAL_QUESTIONNAIRE } from '../../server/screening/questionnaire.js';
import { createSteadyTracker } from '../../src/demo/utils/steadyGaze.js';

const ids = BEHAVIORAL_QUESTIONNAIRE.map(q => q.id);
/** Answers with the first `concerns` questions raising a concern, and `answered` answered in total. */
const answers = (concerns, answered = ids.length) =>
    Object.fromEntries(ids.slice(0, answered).map((id, i) => [id, i < concerns ? 'no' : 'yes']));

const NO_CAMERA = { attention_series: [], session_duration: 0 };
const camera = (value, extra = {}) => ({
    attention_series: Array(450).fill(value), session_duration: 15, total_frames: 450,
    face_detected_frames: 450, face_presence: 1, multi_face_frames: 0, fixation_avg: 15, ...extra
});
const CAMERAS = {
    'no camera': NO_CAMERA,
    'perfectly steady camera': camera(100),
    'child looking away': camera(0, { fixation_avg: null }),
    'poor recording': camera(50, { face_presence: 0.1, total_frames: 20, session_duration: 2 })
};
const run = (cam, questionnaire_responses) => runFullAnalysis({ ...cam, questionnaire_responses });

test('every possible set of 10 answers gives the same advice with any camera data', () => {
    for (let mask = 0; mask < 1024; mask++) {
        const responses = Object.fromEntries(ids.map((id, i) => [id, mask & (1 << i) ? 'no' : 'yes']));
        const concerns = Object.values(responses).filter(a => a === 'no').length;
        const expected = concerns >= 3 ? 'See a clinician' : concerns > 0 ? 'Talk to a clinician' : 'No concerns in these answers';
        for (const [name, cam] of Object.entries(CAMERAS)) {
            const result = run(cam, responses);
            assert.equal(result.triage.label, expected, `${concerns} concerns, ${name}`);
            assert.equal(result.overall_score, concerns * 10);
        }
    }
});

test('10 concerning answers always advise seeing a clinician', () => {
    for (const cam of Object.values(CAMERAS)) assert.equal(run(cam, answers(10)).triage.level, 'urgent');
});

test('no reassurance without a complete questionnaire', () => {
    for (const cam of Object.values(CAMERAS)) {
        for (const responses of [undefined, null, {}, answers(0, 9), { ...answers(0), q1: 'maybe' }]) {
            const result = run(cam, responses);
            assert.equal(result.overall_score, null);
            assert.equal(result.risk_level, 'Not assessed');
            assert.equal(result.triage.level, 'incomplete');
        }
    }
});

test('concerns still count when some questions are unanswered', () => {
    assert.equal(run(NO_CAMERA, answers(3, 3)).triage.level, 'urgent');
    assert.equal(run(NO_CAMERA, answers(1, 4)).triage.level, 'monitor');
});

test('every advice text mentions a doctor or specialist', () => {
    for (const n of [0, 1, 3, 10]) assert.match(run(NO_CAMERA, answers(n)).triage.recommendation, /doctor|specialist/);
    assert.match(run(NO_CAMERA).triage.recommendation, /doctor/);
});

test('missing camera measurements stay missing', () => {
    assert.equal(run(NO_CAMERA).camera, null);
    assert.equal(run(camera(80, { fixation_avg: null })).camera.steady_seconds, null);
});

test('visits without a result are left out of the trend', () => {
    const row = (id, overall_score) => ({ id, overall_score });
    assert.equal(detectRegression([row(3, 90), row(2, null), row(1, 10)]), null);
    assert.equal(detectRegression([row(3, 60), row(2, 40), row(1, 10)]).type, 'regression');
});

test('one long steady look is counted, at any frame rate', () => {
    for (const fps of [10, 30, 60]) {
        const tracker = createSteadyTracker();
        for (let i = 0; i <= 15 * fps; i++) tracker.add(90, (i * 1000) / fps);
        assert.ok(Math.abs(tracker.finish() - 15) < 0.01);
    }
});

test('losing the face ends a steady stretch', () => {
    const tracker = createSteadyTracker();
    for (let t = 0; t <= 1000; t += 50) tracker.add(90, t);
    tracker.lost();
    for (let t = 9000; t <= 10000; t += 50) tracker.add(90, t);
    assert.equal(tracker.finish(), 1);
});

test('nothing measured gives null, not zero', () => {
    assert.equal(createSteadyTracker().finish(), null);
});

test('only one question asks about answering to a name', () => {
    assert.equal(BEHAVIORAL_QUESTIONNAIRE.filter(q => /name/.test(q.text)).length, 1);
});
