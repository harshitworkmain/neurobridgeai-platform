/**
 * Puts the camera trackers' files where the app loads them from: public/pose for the body and public/gaze for the eyes.
 * Run it once after `npm install`, and again after a new eye model: npm run pose:files
 * The trackers run in the browser, so no picture leaves the device. Their files are large and are not in the repository:
 * the program part comes from the installed package, and the body model (about 6 MB) and the face model (about 4 MB) are downloaded
 * from Google's model store. The eye model was trained for this app: put it in models/gaze/eyes_cnn.onnx first (see models/README.md).
 */
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const FROM = 'node_modules/@mediapipe/tasks-vision/wasm', STORE = 'https://storage.googleapis.com/mediapipe-models';
const mark = bytes => createHash('sha256').update(bytes).digest('hex');

async function fetchModel(url, file, without) {
    if (existsSync(file)) return console.log(`${file} is already there (sha256 ${mark(await readFile(file))})`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not download the model: ${res.status}. ${without}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    // A model file is a zip archive of a few megabytes, sometimes after two empty bytes. Anything else is not the model.
    if (bytes.length < 1e6 || bytes.length > 4e7 || !bytes.subarray(0, 4).includes('PK')) throw new Error('What came back is not the model file. Nothing was saved.');
    await writeFile(file, bytes);
    console.log(`Saved ${file} (${(bytes.length / 1e6).toFixed(1)} MB, sha256 ${mark(bytes)})`);
}

await mkdir('public/pose', { recursive: true });
await mkdir('public/gaze', { recursive: true });
await cp(FROM, 'public/pose/wasm', { recursive: true });
console.log("Copied the trackers' program to public/pose/wasm");
await fetchModel(`${STORE}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`, 'public/pose/pose_landmarker_lite.task', 'Move Along still works, without the camera.');
await fetchModel(`${STORE}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`, 'public/gaze/face_landmarker.task', 'The games still work, without following the eyes.');

const EYES = 'models/gaze/eyes_cnn.onnx';
if (existsSync(EYES)) {
    await copyFile(EYES, 'public/gaze/eyes_cnn.onnx');
    console.log(`Copied ${EYES} to public/gaze (sha256 ${mark(await readFile(EYES))})`);
} else {
    console.log(`${EYES} is not there, so the games cannot follow the eyes. models/README.md says where it comes from.`);
}
