"""Body points of video clips as the app takes them (MediaPipe Pose lite, 13 points, 64 moments). Same steps as external-validation/code/movement_ucf101.py; saves the 64 x 42 input of every clip so that any model can be scored on it.
Usage: track.py <folder with .avi> <pose_lite.task> <out.npz> [k n]"""
import sys
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

src, task, out = Path(sys.argv[1]), sys.argv[2], sys.argv[3]; k, n = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (0, 1)
EARS, SHOULDERS, HIPS, BODY = [7, 8], [11, 12], [23, 24], [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]


def track(path):
    """The app's bodyPoints for every picture of the first 6.5 seconds: (t in ms, 13 x 3 points, hx, hy, hs, how sure the tracker is of knees and ankles)."""
    opts = mp.tasks.vision.PoseLandmarkerOptions(base_options=mp.tasks.BaseOptions(model_asset_path=task), running_mode=mp.tasks.vision.RunningMode.VIDEO, num_poses=1)
    cap = cv2.VideoCapture(str(path)); fps = cap.get(cv2.CAP_PROP_FPS) or 25; frames, i = [], 0
    with mp.tasks.vision.PoseLandmarker.create_from_options(opts) as tracker:
        while True:
            ok, bgr = cap.read(); t = int(1000 * i / fps); i += 1
            if not ok or t > 6500:
                break
            h, w = bgr.shape[:2]; seen = tracker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(bgr[:, :, ::-1])), t)
            if not seen.pose_landmarks or not seen.pose_world_landmarks:
                continue
            pic, world = seen.pose_landmarks[0], seen.pose_world_landmarks[0]
            if any((pic[j].visibility or 0) < .5 for j in SHOULDERS + HIPS):
                continue
            mid = lambda marks, ab: np.array([[marks[j].x, marks[j].y, marks[j].z] for j in ab]).mean(0)
            hips, sh, tall = mid(pic, HIPS), mid(pic, SHOULDERS), h / w; hs = float(np.hypot(sh[0] - hips[0], (sh[1] - hips[1]) * tall))
            if not hs > .02:
                continue
            frames.append((t, np.stack([mid(world, EARS)] + [np.array([world[j].x, world[j].y, world[j].z]) for j in BODY]), hips[0], hips[1] * tall, hs, float(np.mean([pic[j].visibility or 0 for j in (25, 26, 27, 28)]))))
    cap.release(); return frames, i, fps


def even(frames):
    """evenPoses and framesOf in server/models/inputs.ts and heads.ts."""
    if len(frames) < 20:
        return None
    t = np.array([f[0] for f in frames], float); P = np.stack([f[1] for f in frames]); size_pic = np.median([f[4] for f in frames])
    hips_pic = np.array([[f[2] / size_pic, f[3] / size_pic, 0.] for f in frames])
    size = np.median(np.linalg.norm(P[:, [1, 2]].mean(1) - P[:, [7, 8]].mean(1), axis=1)); flat = ((P - P[:, [7, 8]].mean(1)[:, None]) / size).reshape(len(P), 39); moved = hips_pic - hips_pic.mean(0)
    grid = np.linspace(t[0], t[-1], 64); at = lambda rows: np.stack([np.interp(grid, t, rows[:, c]) for c in range(rows.shape[1])], 1)
    return np.concatenate([at(flat), at(moved)], 1).astype(np.float32)  # 64 x 42


names, xs, info = [], [], []
for j, path in enumerate(sorted(src.rglob('*.avi'))):
    if j % n != k:
        continue
    frames, total, fps = track(path); x = even(frames)
    names.append(f'{path.parent.name}/{path.name}'); xs.append(np.full((64, 42), np.nan, np.float32) if x is None else x)
    info.append([total, len(frames), min(total / fps, 6.5), np.mean([f[5] for f in frames]) if frames else np.nan]); print(path.name, len(frames), flush=True)
np.savez(out, names=np.array(names), x=np.stack(xs), info=np.array(info, float))
