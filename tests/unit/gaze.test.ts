/** The sums around the eye model. The model itself is checked with its own worked examples where its file is on this machine. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { calibrate, correct, dotsOf, DOTS_RIGHT, eyeInputs, eyePicture, fitCorrection, LOOKS_NEEDED, lookingIn, lookOf, medianPoint, type P } from '../../src/portal/gaze.logic.ts';
import type { GameEvent } from '../../src/portal/games/engine.ts';
import { lookingAnswer, summarise, type Note } from '../../server/models/heads.ts';

const close = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const DOTS = dotsOf(1400, 800).map(([x, y]) => [(x - 700) / 40, y / 40 + 2] as P);

test('eyes: the cut-out is level, 64 by 32, and as wide as 1.7 eyes', () => {
    // Grey rises by one for each pixel to the right
    const width = 200, height = 100, data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.fill(x, (y * width + x) * 4, (y * width + x) * 4 + 3);
    const eye = eyePicture({ data, width, height }, [80, 50], [120, 50]);
    assert.equal(eye.length, 64 * 32);
    // 68 pixels wide around x = 100, so each of the 64 columns is 1.0625 pixels further
    const row = [...eye.slice(16 * 64, 17 * 64)];
    close(row[32], 100, 1.1);
    close(row[63] - row[0], 63 * 1.0625, 1.1);
    // Standing on its side, the same eye shows the rise from top to bottom and none across
    const turned = eyePicture({ data, width, height }, [100, 30], [100, 70]);
    close(turned[16 * 64], turned[16 * 64 + 63], 1);
    assert.ok(Math.abs(turned[0] - turned[31 * 64]) > 25);
    // Outside the picture the edge goes on
    assert.ok(eyePicture({ data, width, height }, [-60, 50], [-20, 50]).every(v => v === 0));
});

test('eyes: the ten head numbers follow the training code', () => {
    const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    points[33] = { x: 0.4, y: 0.5 }; points[133] = { x: 0.45, y: 0.5 }; points[362] = { x: 0.55, y: 0.5 }; points[263] = { x: 0.6, y: 0.5 };
    const a = 0.3; // turned to the side, 50 cm away. Column by column, as MediaPipe gives it in a browser
    const pose = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 1, 2, -50, 1];
    const { head } = eyeInputs({ data: new Uint8ClampedArray(64 * 48 * 4), width: 64, height: 48 }, points, pose);
    [a, 0, 0, 1, 2, -50, 0, 0, 0.2, 5].forEach((v, i) => close(head[i], v, 1e-5));
});

test('eyes: nine dots undo a shift and a stretch, and random points are refused', () => {
    const off = DOTS.map(([x, y]) => [x * 0.8 + 3, y * 1.2 - 2] as P);
    const plain = calibrate(off.map(p => [p, p, p]), DOTS);
    assert.equal(plain.right, 9);
    assert.ok(plain.error < 1, `${plain.error} cm`);
    const [x] = correct(fitCorrection(off, DOTS), off[0]);
    close(x, DOTS[0][0], 1.5);
    // Always the same point, whatever dot is looked at: the camera sees nothing useful
    assert.ok(calibrate(DOTS.map(() => [[1, 5], [1.1, 5], [1, 5.1]] as P[]), DOTS).right < DOTS_RIGHT);
    assert.deepEqual(medianPoint([[1, 9], [2, 7], [50, 8]]), [2, 8]);
});

test('eyes: one look a second, on the board, beside it, or with the face away', () => {
    const board = { left: -5, top: 4, right: 5, bottom: 14 }, screen = { left: -17, top: 2, right: 17, bottom: 22 };
    const second = (p: P | null, n = 14) => Array.from({ length: n }, () => p);
    assert.deepEqual(lookOf(second([0, 9]), board, screen), { x: 0.5, y: 0.35, out: 0 });
    assert.equal(lookOf(second([13, 9]), board, screen)!.out, 8);
    assert.deepEqual(lookOf([...second(null, 10), ...second([0, 9], 4)], board, screen), { x: null, y: null, out: null });
    assert.equal(lookOf(second([0, 9], 5), board, screen), null, 'too slow a device says nothing');
});

const looks = (outs: (number | null)[]): GameEvent[] => [{ t: 0, type: 'gaze', data: { model: 'Webcam eyes test', error: 2.1, right: 9 } },
    ...outs.map((out, i) => ({ t: (i + 1) * 1000, type: 'look', data: { x: out === null ? null : 0.5, y: out === null ? null : 0.5, out } }))];
const times = (n: number, out: number | null) => Array<number | null>(n).fill(out);

test('looking: the head says how long the child looked at the game, and only repeated looking away is worth a remark', () => {
    assert.equal(lookingIn(looks(times(LOOKS_NEEDED - 1, 0))), null);
    // Five centimetres beside the board is within the model's own error
    assert.deepEqual(lookingIn(looks([...times(10, 0), ...times(5, 5), ...times(6, 9), ...times(4, null)])), { seconds: 25, on: 15, elsewhere: 6, unseen: 4 });
    assert.deepEqual(lookingAnswer('stars', looks(times(3, 0))).output, { reason: 'too_few' });
    const answer = lookingAnswer('stars', looks([...times(20, 0), ...times(10, 9)]));
    assert.deepEqual([answer.state, answer.model, answer.output.game, answer.output.elsewhere, answer.output.error], ['done', 'Webcam eyes test', 'stars', 10, 2.1]);

    const note = (away: number): Note => ({ head: 'looking', state: 'done', output: { game: 'stars', seconds: 30, on: 30 - away, elsewhere: away, unseen: 0 }, happenedAt: '2026-12-27' });
    const signal = (notes: Note[]) => summarise(notes).heads.find(h => h.head === 'looking')!;
    assert.equal(signal([note(20), note(20)]).signal, 'none', 'two rounds are too few');
    assert.deepEqual([signal([note(20), note(20), note(0)]).signal, signal([note(20), note(0), note(0)]).signal], ['some', 'none']);
    const { heads, overall } = summarise([note(20), note(20), note(20)]);
    assert.deepEqual(heads.filter(h => h.remarks.includes('looking')).map(h => h.head), ['attention', 'dyslexia']);
    assert.deepEqual(overall, { level: 'unknown', first: [], advisory: ['looking'] }, 'it can never set the overall line');
});

const FILE = 'models/gaze/eyes_cnn.onnx';
test('eyes: the trained network gives its worked examples', { skip: !existsSync(FILE) }, async () => {
    const ort = await import('onnxruntime-web/wasm');
    ort.env.wasm.numThreads = 1;
    const net = await ort.InferenceSession.create(new Uint8Array(readFileSync(FILE)));
    const { examples, head_inputs } = JSON.parse(readFileSync('docs/ml/round-3/gaze-webcam/model/winner.json', 'utf8'));
    assert.deepEqual(head_inputs, ['head_turn', 'head_nod', 'head_tilt', 'head_x', 'head_y', 'head_z', 'face_x', 'face_y', 'eye_distance', 'nearness'], 'the order eyeInputs gives them in');
    for (const e of examples) {
        const picture = (rows: number[][]) => new ort.Tensor('float32', Float32Array.from(rows.flat()), [1, 1, 32, 64]);
        const { point_cm } = await net.run({ eye_a: picture(e.eye_a), eye_b: picture(e.eye_b), head: new ort.Tensor('float32', Float32Array.from(e.head), [1, 10]) });
        [...point_cm.data as Float32Array].forEach((v, i) => close(v, e.point_cm[i], 0.01));
    }
});
