/**
 * Follows the eyes in the camera picture, on this device. The picture never leaves it: only a place on the screen once a second does.
 * The files are not part of the app: `npm run pose:files` puts them in public/gaze. To use a better model, replace eyes_cnn.onnx by one
 * with the same inputs and output and give it a new name below. Another way of reading eyes only has to offer `read`.
 */
import { eyeInputs, type P } from './gaze.logic.ts';

/** Saved with every round, so a note says which model it rests on. */
export const GAZE_MODEL = 'Webcam eyes 1 (small CNN)';
export type EyeReader = {
    /** The uncorrected point in cm, or null when no face is seen. */
    read: (video: HTMLVideoElement) => Promise<P | null>;
    close: () => void;
};

declare global {
    interface Window { /** For browser tests only, which have no person in front of the camera */ testEyes?: EyeReader['read'] }
}

/** Null when this device or this server cannot follow eyes. The game then goes on without it. */
export async function openEyes(): Promise<EyeReader | null> {
    if (window.testEyes) return { read: window.testEyes, close: () => {} };
    try {
        const [{ FilesetResolver, FaceLandmarker }, ort, { default: wasm }] = await Promise.all([
            import('@mediapipe/tasks-vision'), import('onnxruntime-web/wasm'), import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url')
        ]);
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.wasmPaths = { wasm };
        const model = await ort.InferenceSession.create('/gaze/eyes_cnn.onnx', { executionProviders: ['wasm'] });
        // Single pictures, as in training: the video mode would smooth the points
        const face = await FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('/pose/wasm'), {
            baseOptions: { modelAssetPath: '/gaze/face_landmarker.task' }, runningMode: 'IMAGE', numFaces: 1, outputFacialTransformationMatrixes: true
        });
        const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true })!;
        return {
            close: () => { face.close(); void model.release(); },
            async read(video) {
                if (!video.videoWidth) return null;
                [canvas.width, canvas.height] = [video.videoWidth, video.videoHeight];
                pen.drawImage(video, 0, 0);
                const seen = face.detect(canvas), points = seen.faceLandmarks[0], pose = seen.facialTransformationMatrixes[0];
                if (!points || !pose) return null;
                const { eyeA, eyeB, head } = eyeInputs(pen.getImageData(0, 0, canvas.width, canvas.height), points, pose.data);
                const { point_cm } = await model.run({
                    eye_a: new ort.Tensor('float32', eyeA, [1, 1, 32, 64]), eye_b: new ort.Tensor('float32', eyeB, [1, 1, 32, 64]), head: new ort.Tensor('float32', head, [1, 10])
                });
                const [x, y] = point_cm.data as Float32Array;
                return [x, y];
            }
        };
    } catch (err) {
        console.warn('Eye following is not available:', (err as Error).message);
        return null;
    }
}

/** Pixels of the page in cm from the camera. A browser does not know the true size of a pixel: the correction takes up the difference. */
const CM = 2.54 / 96;
export function toCm(x: number, y: number): P {
    const left = window.screenX - ((screen as { availLeft?: number }).availLeft ?? 0) + (window.outerWidth - window.innerWidth) / 2;
    const top = window.screenY - ((screen as { availTop?: number }).availTop ?? 0) + Math.max(0, window.outerHeight - window.innerHeight);
    return [(left + x - screen.width / 2) * CM, (top + y) * CM];
}
/** The study had only computers, so a phone or tablet is never asked. */
export const canFollowEyes = () => window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 900 && !!navigator.mediaDevices?.getUserMedia;
