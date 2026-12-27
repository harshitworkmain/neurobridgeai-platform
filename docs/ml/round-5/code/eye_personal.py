"""Round 5, eye tracking on computers: personal calibration on the network's last hidden layer.
Step 'folds': the round-3 small CNN refitted per fold (and once on all development people), saving its answer and its 96 inner numbers for the frames of the people left out.
Step 'choose': today's calibration against a ridge regression on the inner numbers, on the development people. Step 'locked': the chosen strength on the 11 locked adults.
Usage: eye_personal.py folds|choose|locked <round-3 gaze code folder> <data folder> <work folder> [strength]"""
import json, sys
from pathlib import Path

import joblib
import numpy as np
import torch

sys.path.insert(0, sys.argv[2])
import tournament as t

step, data, work = sys.argv[1], sys.argv[3], Path(sys.argv[4]); work.mkdir(parents=True, exist_ok=True)
S = t.store(data); F, T = S['F'], S['T']; fold = t.folds(F); dev, locked = np.flatnonzero(fold >= 0), np.flatnonzero(fold < 0); CNN = 'Small CNN on the eyes'; STRENGTHS = [3., 10., 30., 100.]


def one(k):
    S_ = t.store(data); train, test = np.flatnonzero((fold >= 0) & (fold != k)), (np.flatnonzero(fold == k) if k >= 0 else locked); p, _, m = t.fit_predict(data, CNN, train, test, keep=True); feats = []
    with torch.no_grad():
        for i in range(0, len(test), 512):
            a, b, f, h = m._inputs(S_, test[i:i + 512]); z = torch.cat([m.net.eye(a), m.net.eye(torch.flip(b, dims=[3])), m.net.head(h)], 1); feats.append(m.net.out[1](m.net.out[0](z)).numpy())
    np.savez(work / f'fold_{k}.npz', rows=test, point=p, inner=np.concatenate(feats)); return k


def personal(P, Z, strength):
    """Returns the function looks() asks for: fitted on a person's calibration frames, gives the points of their test frames."""
    def own(cal, test):
        mean, sd = Z[cal].mean(0), Z[cal].std(0) + 1e-3; A = np.c_[(Z[cal] - mean) / sd, P[cal], np.ones(len(cal))]; B = np.c_[(Z[test] - mean) / sd, P[test], np.ones(len(test))]
        pen = np.eye(A.shape[1]) * strength * len(cal) / 100; pen[-1, -1] = 0; W = np.linalg.solve(A.T @ A + pen, A.T @ (T[cal] - P[cal])); return P[test] + B @ W
    return own


if step == 'folds':
    print(joblib.Parallel(n_jobs=3)(joblib.delayed(one)(k) for k in (0, 1, 2, 3, 4, -1)))
else:
    P, Z = np.zeros((len(F), 2)), np.zeros((len(F), 96))
    for k in ((0, 1, 2, 3, 4) if step == 'choose' else (-1,)):
        z = np.load(work / f'fold_{k}.npz'); P[z['rows']], Z[z['rows']] = z['point'], z['inner']
    people = F.person[dev if step == 'choose' else locked].unique(); wg = lambda tab: tab[tab.data == 'webgazer']
    base = wg(t.both(F, P, people)[2]); W = t.draws(base.person.nunique()); mb = t.macro(base, t.zone_of(base, base.px, base.py), W=W); res = {'calibration of today (shift, stretch and slant of the answer)': {'macro_accuracy': float(t.macro(base, t.zone_of(base, base.px, base.py))), 'interval': [float(v) for v in np.percentile(mb, [2.5, 97.5])],
                                                                                                                                                                 'error_cm': float(np.hypot(base.px - base.x_cm, base.py - base.y_cm).mean()), 'people': int(base.person.nunique()), 'looks': int(len(base))}}
    for s in (STRENGTHS if step == 'choose' else [float(sys.argv[5])]):
        g = wg(t.both(F, P, people, own=personal(P, Z, s))[2]); mg = t.macro(g, t.zone_of(g, g.px, g.py), W=W)
        res[f'ridge on the inner numbers, strength {s:g}'] = {'macro_accuracy': float(t.macro(g, t.zone_of(g, g.px, g.py))), 'interval': [float(v) for v in np.percentile(mg, [2.5, 97.5])], 'error_cm': float(np.hypot(g.px - g.x_cm, g.py - g.y_cm).mean()),
                                                           'gain': float(np.mean(mg - mb)), 'gain_interval': [float(v) for v in np.percentile(mg - mb, [2.5, 97.5])]}
    for k, v in res.items():
        print(k, json.dumps({a: (round(b, 4) if isinstance(b, float) else [round(x, 4) for x in b] if isinstance(b, list) else b) for a, b in v.items()}), flush=True)
    json.dump(res, open(work / f'eye_personal_{step}.json', 'w'), indent=1)
