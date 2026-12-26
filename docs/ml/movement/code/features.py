"""Movement inputs: up to six 10-second pieces per recording, free of place, body size and recording speed, plus simple movement measures."""
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

ACTIVITIES = {'TT': 'Turn-taking', 'IM': 'Imitation', 'JA': 'Joint attention'}
JOINTS = ['head', 'neck', 'left shoulder', 'left elbow', 'left wrist', 'left hand', 'right shoulder', 'right elbow', 'right wrist', 'right hand']
FPS, SECONDS, PIECES = 10, 10, 6
FRAMES = FPS * SECONDS
MIRROR = [0, 1, 6, 7, 8, 9, 2, 3, 4, 5]


def fill(a):
    """Short gaps are bridged in a straight line."""
    t = np.arange(len(a))
    for c in range(a.shape[1]):
        ok = np.isfinite(a[:, c])
        a[:, c] = np.interp(t, t[ok], a[ok, c]) if ok.any() else 0
    return a


def pieces(file, start, end, rate):
    """Pieces x frames x 11 points x 3: ten body points, then the head direction."""
    z = np.load(file)
    body, head = z['body'][..., :3], z['head']
    if end <= start or end > len(body):
        start, end = 0, len(body)
    body, head = body[start:end], head[start:end]
    length = int(round(SECONDS * rate))
    if len(body) < length:
        return None
    width = np.nanmedian(np.linalg.norm(body[:, 2] - body[:, 6], axis=1))
    if not np.isfinite(width) or width < 50:
        return None
    out = []
    for s in np.unique(np.linspace(0, len(body) - length, PIECES).astype(int)):
        i = s + np.round(np.arange(FRAMES) * rate / FPS).astype(int).clip(0, length - 1)
        b, h = body[i], head[i]
        if np.isfinite(b).all((1, 2)).mean() < .7:
            continue
        b, h = fill(b.reshape(FRAMES, 30).copy()).reshape(FRAMES, 10, 3), fill(h.copy())
        root = b[:, 1:2].copy()
        b = (b - root) / width
        b[:, 1] = (root[:, 0] - root[:, 0].mean(0)) / width  # the neck keeps its own sway
        out.append(np.concatenate([np.clip(b, -6, 6), h[:, None]], 1))
    return np.array(out, dtype=np.float32) if out else None


def measures(p):
    """Simple measures of one piece."""
    row, v = {}, np.diff(p, axis=0) * FPS
    speed = np.linalg.norm(v, axis=2)
    for j, name in enumerate(JOINTS + ['head direction']):
        for c, axis in enumerate(('across', 'up', 'depth')):
            row[f'{name} {axis}: average'], row[f'{name} {axis}: spread'] = p[:, j, c].mean(), p[:, j, c].std()
        row[f'{name}: speed'], row[f'{name}: top speed'] = speed[:, j].mean(), np.percentile(speed[:, j], 90)
    L, R = p[:, 5], p[:, 9]
    gap = np.linalg.norm(L - R, axis=1)
    row |= {'hands apart: average': gap.mean(), 'hands apart: spread': gap.std(), 'time with a hand moving': (np.maximum(speed[:, 5], speed[:, 9]) > 1).mean(), 'time still': (speed[:, :10].max(1) < .5).mean(),
            'left hand raised': (L[:, 1] > p[:, 3, 1]).mean(), 'right hand raised': (R[:, 1] > p[:, 7, 1]).mean(), 'hands move together': np.corrcoef(speed[:, 5], speed[:, 9] + 1e-6 * np.arange(len(speed)))[0, 1]}
    return row


def one(s, folder):
    p = pieces(folder / f'{s.k}.npz', int(s.start), int(s.end), s.rate)
    return None if p is None else (p, [measures(q) for q in p])


def main(folder, out):
    d = pd.read_csv(folder / 'sessions.csv')
    d = d[d.ability.isin(ACTIVITIES)].reset_index(drop=True)
    found = joblib.Parallel(n_jobs=2)(joblib.delayed(one)(s, folder) for s in d.itertuples())
    keep = [i for i, f in enumerate(found) if f is not None]
    d['kept'] = False; d.loc[keep, 'kept'] = True
    print('recordings with an activity', len(d), '| kept', len(keep), '| dropped by activity', d[~d.kept].ability.value_counts().to_dict())
    d = d[d.kept].reset_index(drop=True)
    d['activity'] = d.ability.map({a: k for k, a in enumerate(ACTIVITIES)})
    d['stage'] = np.where(d.stage.str.lower().str.contains('diag'), 'assessment', 'intervention')
    d['seconds'] = np.where((d.end > d.start), d.end - d.start, d.frames) / d.rate
    d.drop(columns=['kept', 'file', 'ados_total']).to_csv(out / 'recordings.csv', index=False)
    np.savez(out / 'pieces.npz', x=np.concatenate([found[i][0] for i in keep]), recording=np.repeat(np.arange(len(keep)), [len(found[i][0]) for i in keep]))
    pd.DataFrame([m for i in keep for m in found[i][1]]).to_pickle(out / 'measures.pkl')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
