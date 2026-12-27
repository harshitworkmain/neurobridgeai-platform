"""Joins the GazeCapture parts with the round-3 webcam data into one store: pictures, measures, targets, screen box and zone for every picture.

usage: gc_join.py <GazeCapture parts folder> <round-3 data folder> <out folder>"""
import json, sys
from pathlib import Path

import numpy as np
import pandas as pd

SEED, CAL_DOTS = 2026, 9
gc, r3, out = (Path(p) for p in sys.argv[1:4]); out.mkdir(parents=True, exist_ok=True)
parts = [np.load(gc / f'gc_{i}.npz') for i in range(4)]; G = pd.concat([pd.read_pickle(gc / f'gc_rows_{i}.pkl') for i in range(4)], ignore_index=True)
names = json.load(open(gc / 'measure_names.json')); assert names == list(pd.read_csv(r3 / 'measure_names.csv', header=None)[0])
W = pd.read_pickle(r3 / 'frames.pkl'); n_w = len(W)

# screen box of each device in each way of holding it, in cm from the camera: the dots are given in screen points and in cm, so a straight line through them gives the edges
G['setting'] = np.where(G.device.str.startswith('iPad'), 'Tablet', 'Phone'); G['vision'] = ''
box = {}
for (d, o, w, h), g in G.groupby(['device', 'orientation', 'screen_w_pts', 'screen_h_pts']):  # the same phone can show a zoomed screen with fewer points, so the screen size in points is part of the key
    ax, bx = np.polyfit(g.x_pts, g.x_cm, 1); ay, by = np.polyfit(g.y_pts, g.y_cm, 1)
    box[(d, o, w, h)] = (min(bx, ax * w + bx), min(by, ay * h + by), max(bx, ax * w + bx), max(by, ay * h + by), float(np.abs(np.polyval([ax, bx], g.x_pts) - g.x_cm).max()), float(np.abs(np.polyval([ay, by], g.y_pts) - g.y_cm).max()))
B = np.array([box[k] for k in zip(G.device, G.orientation, G.screen_w_pts, G.screen_h_pts)]); G['left'], G['top'], G['right'], G['bottom'] = B[:, :4].T
print('largest misfit of the screen lines in cm:', B[:, 4].max().round(3), B[:, 5].max().round(3))
G['col'] = np.clip(np.floor(3 * (G.x_cm - G.left) / (G.right - G.left)), 0, 2).astype(int); G['row'] = np.clip(np.floor(3 * (G.y_cm - G.top) / (G.bottom - G.top)), 0, 2).astype(int); G['zone'] = G.row * 3 + G.col
G['look'] = G['dot']; G['part'] = G.part.map({'train': 'gc_train', 'val': 'gc_choose', 'test': 'gc_locked_test'})
# which dots calibrate: 9 of each person's dots by a fixed draw; the rest are scored
rng = np.random.default_rng(SEED); G['test'] = 'final'
for p, g in G.groupby('person', sort=True):
    dots = np.sort(g['dot'].unique()); cal = rng.choice(dots, min(CAL_DOTS, len(dots) // 2), replace=False); G.loc[g.index[g['dot'].isin(cal)], 'test'] = 'first'
M = np.concatenate([np.load(r3 / 'measures.npy')] + [p['measures'] for p in parts]); bad = ~np.isfinite(M).all(1); print('rows with a measure that is not a number:', int(bad.sum())); M = np.nan_to_num(M, nan=0, posinf=0, neginf=0)
G['distance'] = -M[n_w:, names.index('head_z')]
F = pd.concat([W, G], ignore_index=True); F.to_pickle(out / 'frames.pkl'); np.save(out / 'measures.npy', M.astype(np.float32)); pd.Series(names).to_csv(out / 'measure_names.csv', index=False, header=False)
for k in ('right', 'left', 'face'):
    a = np.lib.format.open_memmap(out / f'{k}.npy', mode='w+', dtype=np.uint8, shape=(len(F),) + parts[0][k].shape[1:]); a[:n_w] = np.load(r3 / f'{k}.npy', mmap_mode='r'); i = n_w
    for p in parts:
        x = p[k]; a[i:i + len(x)] = x; i += len(x)
    a.flush(); del a
np.save(out / 'geo.npy', np.concatenate([p['geo'] for p in parts])); np.save(out / 'size.npy', np.concatenate([p['size'] for p in parts]))
who = F.drop_duplicates('person'); print(F.shape, who.groupby(['data', 'part']).size().to_dict(), F.groupby(['data', 'part']).size().to_dict())
print(G.groupby(['setting', 'part']).person.nunique().to_dict()); print(G.groupby('setting')[['left', 'right', 'top', 'bottom', 'distance']].median().round(1).to_string())
print('dots per person (median), calibration pictures per person (median):', G.groupby('person')['dot'].nunique().median(), G[G.test == 'first'].groupby('person').size().median(), '| pictures per scored dot:', round(G[G.test == 'final'].groupby(['person', 'dot']).size().mean(), 2))
