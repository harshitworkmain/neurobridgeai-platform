"""Outside test of the movement model on web videos (UCF101: BodyWeightSquats and Drumming, adults).

Every clip goes the way a camera picture goes in the app: MediaPipe's body tracker (the lite model), the 13 points in metres around the hips,
64 even moments of the first 6.5 seconds, the 139 measures, and the model file the app loads (logistic regression). The small transformer reads the same 64 moments.

usage: movement_ucf101.py <UCF-101 folder> <pose_landmarker_lite.task> <portable movement folder> <out csv> [part k of n]"""
import json, sys
from pathlib import Path

import cv2, mediapipe as mp, numpy as np, pandas as pd, torch
from safetensors.torch import load_file

src, task, portable, out = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3]), sys.argv[4]; k, n = (int(sys.argv[5]), int(sys.argv[6])) if len(sys.argv) > 6 else (0, 1)
sys.path.insert(0, str(portable))
import mp13

EARS, SHOULDERS, HIPS, BODY = [7, 8], [11, 12], [23, 24], [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
LR = json.load(open(portable / 'mp13-logistic.json')); TR = json.load(open(portable / 'mp13-transformer.json'))
net = mp13.Transformer(); net.load_state_dict(load_file(str(portable / 'mp13-transformer.safetensors'))); net.eval()
CLASSES = LR['classes']; assert CLASSES == TR['classes']
GROUPS = LR['within_group']['groups']; TRUE = {'BodyWeightSquats': 'Squat', 'Drumming': 'Drumming'}; APP = ['Arm swing', 'Body swing', 'Chest expansion', 'Squat', 'Sing and clap', 'Frog pose', 'Tree pose', 'Twist pose']


def track(path):
    """The app's bodyPoints for every picture of the first 6.5 seconds: (t in ms, 13 x 3 points, hx, hy, hs)."""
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
            frames.append((t, np.stack([mid(world, EARS)] + [np.array([world[j].x, world[j].y, world[j].z]) for j in BODY]), hips[0], hips[1] * tall, hs))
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


def chances_lr(x):
    m = mp13.measures(x[None])[0].astype(float); names = LR['inputs']; fill = np.array(LR['fill'])
    m = np.where([nm.endswith('travel_z') for nm in names], fill, m)  # the camera gives no depth for where the body is in the room
    z = (m - np.array(LR['mean'])) / np.array(LR['scale']); s = np.array(LR['coef']) @ z + np.array(LR['intercept']); e = np.exp(s - s.max()); return e / e.sum()


def chances_tr(x):
    with torch.no_grad():
        return torch.softmax(net((torch.tensor(x[None]) - torch.tensor(TR['mean'])) / torch.tensor(TR['sd'])), 1).numpy()[0]


rows = []
for cls, true in TRUE.items():
    for j, path in enumerate(sorted((src / cls).glob('*.avi'))):
        if j % n != k:
            continue
        frames, total, fps = track(path); x = even(frames); row = dict(clip=path.name, group=f"{cls}_{path.name.split('_')[2]}", shown=true, pictures=total, followed=len(frames), seconds=round(min(total / fps, 6.5), 2))
        if x is not None:
            for name, p in (('logistic', chances_lr(x)), ('transformer', chances_tr(x))):
                row[f'{name}_named'] = CLASSES[int(p.argmax())]; row[f'{name}_chance_of_shown'] = float(p[CLASSES.index(true)])
                grp = GROUPS['Robot']; row[f'{name}_named_within_game'] = max(grp, key=lambda c: p[CLASSES.index(c)])
                row[f'{name}_named_among_app_moves'] = max(APP, key=lambda c: p[CLASSES.index(c)])
                for c in CLASSES: row[f'{name}_p_{c}'] = round(float(p[CLASSES.index(c)]), 4)
        rows.append(row); print(path.name, len(frames), row.get('logistic_named'), row.get('transformer_named'), flush=True)
pd.DataFrame(rows).to_csv(out, index=False)
