/**
 * Follows a body in the camera picture, on this device. The picture itself never leaves the device: only the places of
 * 13 body points do. The tracker's files are large and are not part of the app: `npm run pose:files` puts them in public/pose.
 */
export type Tracked = { points: number[][]; hx: number; hy: number; hs: number };
export type Tracker = (video: HTMLVideoElement, at: number) => Tracked | null;
type Mark = { x: number; y: number; z: number; visibility?: number };

/** MediaPipe's numbers for: ears, shoulders, elbows, wrists, hips, knees, ankles. "Left" is the person's own left. */
const EARS = [7, 8], SHOULDERS = [11, 12], HIPS = [23, 24];
const BODY = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const middle = (marks: Mark[], [a, b]: number[]) => ({ x: (marks[a].x + marks[b].x) / 2, y: (marks[a].y + marks[b].y) / 2, z: (marks[a].z + marks[b].z) / 2 });

/** The 13 points the model reads, in metres around the hips, and where the body is in the picture. Null when the upper body is not in view. */
export function bodyPoints(picture: Mark[], world: Mark[], width: number, height: number): Tracked | null {
    if ([...SHOULDERS, ...HIPS].some(i => (picture[i]?.visibility ?? 0) < 0.5)) return null;
    const hips = middle(picture, HIPS), shoulders = middle(picture, SHOULDERS), tall = height / width;
    const hs = Math.hypot(shoulders.x - hips.x, (shoulders.y - hips.y) * tall);
    if (!(hs > 0.02)) return null;
    return { points: [middle(world, EARS), ...BODY.map(i => world[i])].map(p => [p.x, p.y, p.z]), hx: hips.x, hy: hips.y * tall, hs };
}

declare global {
    interface Window { /** For browser tests only, which have no person in front of the camera */ testTracker?: Tracker }
}

/** Null when this device or this server cannot follow a body. The game then goes on without it. */
export async function openTracker(): Promise<Tracker | null> {
    if (window.testTracker) return window.testTracker;
    try {
        const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
        const files = await FilesetResolver.forVisionTasks('/pose/wasm');
        const tracker = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '/pose/pose_landmarker_lite.task' }, runningMode: 'VIDEO', numPoses: 1 });
        return (video, at) => {
            if (!video.videoWidth) return null;
            const seen = tracker.detectForVideo(video, at);
            return seen.landmarks[0] && seen.worldLandmarks[0] ? bodyPoints(seen.landmarks[0], seen.worldLandmarks[0], video.videoWidth, video.videoHeight) : null;
        };
    } catch {
        return null;
    }
}
