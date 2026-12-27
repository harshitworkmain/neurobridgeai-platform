"""Fits the rule that places Apple-style face and eye boxes from MediaPipe face points, on the GazeCapture training people, and checks it and the face-grid formula.

usage: itr_boxes.py <copy folder> <store folder> <run folder>"""
import json, sys
from pathlib import Path

import numpy as np
import pandas as pd

copy, data, run = (Path(p) for p in sys.argv[1:4]); run.mkdir(parents=True, exist_ok=True)
F = pd.read_pickle(data / 'frames.pkl'); geo = np.load(data / 'geo.npy'); size = np.load(data / 'size.npy'); n_w = len(F) - len(geo); G = F.iloc[n_w:]
pick = G[G.part == 'gc_train'].groupby('person').head(40); A = []
for p, g in pick.groupby('person'):
    s = p[3:]; m = lambda k: json.load(open(copy / 'meta' / 'meta' / s / f'{k}.json')); fr, box, fg, le, re = m('frames'), m('appleFace'), m('faceGrid'), m('appleLeftEye'), m('appleRightEye'); at = {int(f[:5]): i for i, f in enumerate(fr)}
    for j, k in zip(g.index, g.frame.astype(int)):
        i = at[k]; A.append([j] + [box[c][i] for c in 'XYWH'] + [le[c][i] for c in 'XYWH'] + [re[c][i] for c in 'XYWH'] + [fg[c][i] for c in 'XYWH'])
A = np.array(A); j = A[:, 0].astype(int) - n_w; g = geo[j]; lo, hi = g[:, :2], g[:, 2:4]; c, s = (lo + hi) / 2, (hi - lo).max(1); face = A[:, 1:5]; W = face[:, 2]
rule = dict(face_size=float(np.median(W / s)), face_centre=np.median((face[:, :2] + face[:, 2:] / 2 - c) / s[:, None], 0).tolist(), eye_size=float(np.median(A[:, 7] / W)))
for name, cols, a, b in (('left', slice(5, 9), g[:, 8:10], g[:, 10:12]), ('right', slice(9, 13), g[:, 4:6], g[:, 6:8])):
    e = A[:, cols]; centre = face[:, :2] + e[:, :2] + e[:, 2:] / 2; rule[f'{name}_centre'] = np.median((centre - (a + b) / 2) / W[:, None], 0).tolist()
    rule[f'{name}_spread_in_face_widths'] = np.std((centre - (a + b) / 2) / W[:, None], 0).round(3).tolist()
rule['face_size_spread'] = float(np.std(W / s)); rule['pictures'] = len(A); rule['people'] = int(pick.person.nunique())
# the face-grid formula against the stored grids
w, h = size[j, 0].astype(float), size[j, 1].astype(float); side = np.maximum(w, h); ox, oy = (side - w) / 2, (side - h) / 2; r = lambda v: np.floor(v + .5)
mine = np.stack([r((face[:, 0] + ox) * 25 / side) + 1, r((face[:, 1] + oy) * 25 / side) + 1, r(face[:, 2] * 25 / side), r(face[:, 3] * 25 / side)], 1); rule['grid_formula_agrees'] = float((mine == A[:, 13:17]).all(1).mean()); rule['grid_formula_within_one_cell'] = float((np.abs(mine - A[:, 13:17]) <= 1).all(1).mean())
json.dump(rule, open(run / 'apple_boxes.json', 'w'), indent=1); print(json.dumps(rule, indent=1))
