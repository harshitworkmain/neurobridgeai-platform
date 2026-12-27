"""Joins the extracted parts, sets each person's screen targets and zones, works out the eye and head measures, and splits people into development and locked test."""
import pickle, sys
from pathlib import Path

import numpy as np
import pandas as pd

SEED = 2026
LOOK = {n: i for i, n in enumerate(['_neutral', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft',
                                    'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight'])}
EYES = {'a': dict(outer=33, inner=133, upper=159, lower=145, iris=468), 'b': dict(outer=263, inner=362, upper=386, lower=374, iris=473)}  # a is on the left of the picture
HEAD = ['head_turn', 'head_nod', 'head_tilt', 'head_x', 'head_y', 'head_z', 'face_x', 'face_y', 'eye_distance', 'nearness']


def measures(points, shapes, pose, size):
    """points: n x 478 x 3 as MediaPipe gives them (x, y in shares of the picture); shapes: n x 52; pose: n x 16; size: n x 2 (picture width, height). Returns a table."""
    p = points[:, :, :2].astype(np.float64) * np.stack([np.ones(len(size)), size[:, 1] / size[:, 0]], 1)[:, None, :]  # both axes in picture widths
    out = {}
    for name, e in EYES.items():
        a, b = p[:, e['outer']], p[:, e['inner']]; mid, wide = (a + b) / 2, np.linalg.norm(b - a, axis=1); along = (b - a) / wide[:, None]; across = np.stack([-along[:, 1], along[:, 0]], 1)
        if name == 'b':
            along, across = -along, across * -1  # so that "along" points to the right of the picture for both eyes
        across = across * np.sign(across[:, 1:2])  # and "across" points down
        rel = lambda i: p[:, i] - mid
        out[f'iris_{name}_x'], out[f'iris_{name}_y'] = (rel(e['iris']) * along).sum(1) / wide, (rel(e['iris']) * across).sum(1) / wide
        out[f'lid_{name}_upper'], out[f'lid_{name}_open'] = (rel(e['upper']) * across).sum(1) / wide, ((p[:, e['lower']] - p[:, e['upper']]) * across).sum(1) / wide
    for n in list(LOOK)[9:]:
        out[n] = shapes[:, LOOK[n]].astype(np.float64)
    R = pose.reshape(-1, 4, 4).astype(np.float64)
    out['head_turn'], out['head_nod'], out['head_tilt'] = np.arctan2(R[:, 0, 2], R[:, 2, 2]), np.arcsin(np.clip(-R[:, 1, 2], -1, 1)), np.arctan2(R[:, 1, 0], R[:, 1, 1])
    out['head_x'], out['head_y'], out['head_z'] = R[:, 0, 3], R[:, 1, 3], R[:, 2, 3]
    centre = (p[:, 33] + p[:, 263]) / 2; apart = np.linalg.norm(p[:, 263] - p[:, 33], axis=1)
    out['face_x'], out['face_y'], out['eye_distance'], out['nearness'] = centre[:, 0] - .5, centre[:, 1] - .5 * size[:, 1] / size[:, 0], apart, 1 / apart
    for k in ('iris_a_x', 'iris_b_x', 'iris_a_y', 'iris_b_y', 'head_turn', 'head_nod', 'face_x', 'face_y'):
        out[f'{k}_by_nearness'] = out[k] * out['nearness']  # a turn of the eye moves the gaze point further when the person sits further away
    return pd.DataFrame(out)


if __name__ == "__main__" and False:
    data, wg = Path(sys.argv[1]), sys.argv[2]
    rows = pd.concat([pd.DataFrame(pickle.load(open(data / f'rows_{i}.pkl', 'rb'))) for i in range(4)], ignore_index=True)
    arrays = [np.load(data / f'arrays_{i}.npz') for i in range(4)]
    # The first extraction gave every WebGazer person the last person's screen geometry (fixed in extract.py); the dot numbers were right, so the targets are set again here from the logs
    from extract import webgazer
    geo = {info['person']: info for info, _ in webgazer(wg)}
    is_wg = (rows.data == 'webgazer').to_numpy()
    for p, g in rows[is_wg].groupby('person'):
        d = np.array(geo[p]['dots']); rows.loc[g.index, 'x_cm'], rows.loc[g.index, 'y_cm'] = d[g['dot'].to_numpy(), 0], d[g['dot'].to_numpy(), 1]
    # zone borders: thirds of the browser window (WebGazer) or of the screen (MPIIFaceGaze)
    box = {p: (geo[p]['window'] if p in geo else (-g.screen_w.iloc[0] / 2, 0, g.screen_w.iloc[0] / 2, g.screen_h.iloc[0])) for p, g in rows.groupby('person')}
    b = np.array([box[p] for p in rows.person]); rows['left'], rows['top'], rows['right'], rows['bottom'] = b.T
    rows['col'] = np.clip(np.floor(3 * (rows.x_cm - rows.left) / (rows.right - rows.left)), 0, 2).astype(int); rows['row'] = np.clip(np.floor(3 * (rows.y_cm - rows.top) / (rows.bottom - rows.top)), 0, 2).astype(int)
    rows['zone'] = rows.row * 3 + rows.col
    assert (rows.zone[is_wg] == rows['dot'][is_wg]).all()
    off = ~is_wg & ((rows.x_cm < rows.left - .5) | (rows.x_cm > rows.right + .5) | (rows.y_cm < rows.top - .5) | (rows.y_cm > rows.bottom + .5))
    print('MPIIFaceGaze photos whose target lies outside the screen (left out):', int(off.sum()), rows[off].person.value_counts().to_dict(), flush=True)
    rows['distance'] = rows.distance.fillna(rows[is_wg].groupby('setting').distance.transform('median'))
    # split by person
    rng = np.random.default_rng(SEED); part = {}
    for name, locked in (('webgazer', 13), ('mpiifacegaze', 4)):
        people = np.array(sorted(rows[rows.data == name].person.unique())); pick = set(rng.choice(people, locked, replace=False)); part |= {p: 'locked_test' if p in pick else 'development' for p in people}
    rows['part'] = rows.person.map(part); keep = (~off).to_numpy(); rows = rows[keep].reset_index(drop=True)
    cat = lambda k: np.concatenate([a[k] for a in arrays])[keep]
    M = measures(cat('points'), cat('shapes'), cat('pose'), cat('size')); bad = ~np.isfinite(M.to_numpy()).all(1); print('rows with a measure that is not a number:', int(bad.sum()))
    M = M.fillna(0).replace([np.inf, -np.inf], 0)
    np.save(data / 'measures.npy', M.to_numpy(np.float32)); pd.Series(M.columns).to_csv(data / 'measure_names.csv', index=False, header=False)
    for k in ('net', 'right', 'left', 'face'):
        np.save(data / f'{k}.npy', cat(k))
    rows.to_pickle(data / 'frames.pkl')
    who = rows.drop_duplicates('person')
    print(rows.shape, M.shape, who.groupby(['data', 'part']).size().to_dict(), rows.groupby(['data', 'part']).size().to_dict())
    print('people with a final dot test:', rows[rows.test == 'final'].drop_duplicates('person').groupby('part').size().to_dict())
    print(rows[is_wg[keep]].groupby('setting')[['left', 'right', 'top', 'bottom', 'distance']].median().round(1).to_string())
    print(M.describe().T[['mean', 'std', 'min', 'max']].round(3).to_string())
    # which iris belongs to which eye: the iris centre must lie between that eye's corners
    P = cat('points')[:2000].astype(float); print('iris 468 to eye a / b:', np.linalg.norm(P[:, 468, :2] - (P[:, 33, :2] + P[:, 133, :2]) / 2, axis=1).mean().round(4), np.linalg.norm(P[:, 468, :2] - (P[:, 263, :2] + P[:, 362, :2]) / 2, axis=1).mean().round(4))
