"""MMASD 3D skeletons: follow each person through a clip and save every person's movement as 64 evenly spaced poses.

A frame lists the people in no fixed order, so people are followed by where their hips are. The files do not say who the child is,
so every person seen for long enough is kept; a clip's answer is later the average over its people."""
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment

STEPS, HIPS, NECK = 64, 0, 12
THEME = {'as': 'Robot', 'bs': 'Robot', 'ce': 'Robot', 'sq': 'Robot', 'dr': 'Rhythm', 'mfs': 'Rhythm', 'ms': 'Rhythm', 'sac': 'Rhythm', 'fg': 'Yoga', 'tr': 'Yoga', 'tw': 'Yoga'}
NAMES = {'as': 'Arm swing', 'bs': 'Body swing', 'ce': 'Chest expansion', 'sq': 'Squat', 'dr': 'Drumming', 'mfs': 'Maracas forward shaking', 'ms': 'Maracas shaking', 'sac': 'Sing and clap',
         'fg': 'Frog pose', 'tr': 'Tree pose', 'tw': 'Twist pose'}


def follow(frames, reach=1.5, patience=15):
    """Tracks: lists of (frame number, pose). A person may move up to `reach` body lengths between sightings."""
    tracks = []
    for t, people in enumerate(frames):
        live = [k for k in tracks if t - k['last'] <= patience]
        if live and len(people):
            cost = np.array([[np.linalg.norm(p[HIPS, :2] - k['at']) / k['size'] for p in people] for k in live])
            rows, cols = linear_sum_assignment(cost); used = set()
            for r, c in zip(rows, cols):
                if cost[r, c] <= reach:
                    k = live[r]; k['poses'].append((t, people[c])); k['at'], k['last'] = people[c][HIPS, :2], t; used.add(c)
        else:
            used = set()
        for c, p in enumerate(people):
            if c not in used:
                tracks.append({'poses': [(t, p)], 'at': p[HIPS, :2], 'last': t, 'size': max(np.linalg.norm(p[NECK] - p[HIPS]), 1)})
    return tracks


def even(track, n):
    """The person's poses at 64 evenly spaced moments, hips at the origin, in units of hip-to-neck length."""
    t = np.array([a for a, _ in track]); p = np.stack([b for _, b in track])
    size = np.median(np.linalg.norm(p[:, NECK] - p[:, HIPS], axis=1)); travel = (p[:, HIPS] - p[:, HIPS].mean(0)) / size
    p = (p - p[:, HIPS:HIPS + 1]) / size
    grid = np.linspace(t[0], t[-1], n); flat = p.reshape(len(p), -1)
    pose = np.stack([np.interp(grid, t, flat[:, j]) for j in range(flat.shape[1])], 1).reshape(n, 24, 3)
    move = np.stack([np.interp(grid, t, travel[:, j]) for j in range(3)], 1)
    return pose.astype(np.float32), move.astype(np.float32), size


def main(root, out):
    rows, poses, moves = [], [], []
    for folder in sorted(os.listdir(root)):
        code = folder.rsplit('_', 1)[1]
        for clip in sorted(os.listdir(root / folder)):
            files = sorted(os.listdir(root / folder / clip))
            frames = [np.load(root / folder / clip / f)['coordinates'] for f in files]
            tracks = [k['poses'] for k in follow(frames) if len(k['poses']) >= max(40, .4 * len(frames))]
            tracks = sorted(tracks, key=len, reverse=True)[:4]
            _, child, day, number, *rest = clip.split('_')
            for j, k in enumerate(tracks):
                pose, move, size = even(k, STEPS)
                rows.append((clip, code, NAMES[code], THEME[code], child, day, rest[0] if rest else '', len(frames), len(tracks), j, len(k), size, float(np.abs(np.diff(pose, axis=0)).mean())))
                poses.append(pose); moves.append(move)
            if not tracks:
                rows.append((clip, code, NAMES[code], THEME[code], child, day, rest[0] if rest else '', len(frames), 0, -1, 0, 0, 0))
        print(folder, len(rows), flush=True)
    d = pd.DataFrame(rows, columns='clip code activity theme child day mark frames people person seen size movement'.split())
    d.to_csv(out / 'people.csv', index=False); np.savez_compressed(out / 'poses.npz', pose=np.stack(poses), move=np.stack(moves))
    print('done', len(d), d['clip'].nunique(), (d.person < 0).sum(), flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
