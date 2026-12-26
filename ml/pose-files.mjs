/**
 * Puts the body tracker's files where the app loads them from: public/pose. Run it once after `npm install`: npm run pose:files
 * The tracker runs in the browser, so no picture leaves the device. Its files are large and are not in the repository:
 * the program part comes from the installed package, and the model (about 6 MB) is downloaded from Google's model store.
 */
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const FROM = 'node_modules/@mediapipe/tasks-vision/wasm', TO = 'public/pose', FILE = `${TO}/pose_landmarker_lite.task`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const mark = bytes => createHash('sha256').update(bytes).digest('hex');

await mkdir(TO, { recursive: true });
await cp(FROM, `${TO}/wasm`, { recursive: true });
console.log(`Copied the tracker's program to ${TO}/wasm`);

if (existsSync(FILE)) {
    console.log(`${FILE} is already there (sha256 ${mark(await readFile(FILE))})`);
} else {
    const res = await fetch(MODEL);
    if (!res.ok) throw new Error(`Could not download the model: ${res.status}. Move Along still works, without the camera.`);
    const bytes = Buffer.from(await res.arrayBuffer());
    // A model file is a zip archive of a few megabytes. Anything else is not the model.
    if (bytes.length < 1e6 || bytes.length > 4e7 || bytes.subarray(0, 2).toString() !== 'PK') throw new Error('What came back is not the model file. Nothing was saved.');
    await writeFile(FILE, bytes);
    console.log(`Saved ${FILE} (${(bytes.length / 1e6).toFixed(1)} MB, sha256 ${mark(bytes)})`);
}
