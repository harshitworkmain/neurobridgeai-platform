"""Round 5, story: does combining the chances of several model families beat the logistic regression that is in the app? Development stories only.
Uses the out-of-fold chances saved by the first tournament (cv_<family>.npy: repeats x stories x 7 parts x 4 scores). "Clearly there" = score at or above CUT.
The second-level model (logistic regression on the families' chances, in logits) and every cut-off are fitted on other stories than the ones scored (5 folds, 3 repeats).
Usage: story_stack.py <story code folder> <story work folder> <out folder>"""
import json, sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import StratifiedKFold

code, work, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]); sys.path[:0] = [str(code), str(code.parent.parent / 'round-2' / 'speech-in-context')]; out.mkdir(parents=True, exist_ok=True)
from features import ELEMENTS
from tournament import CUT, load

a, X, Y, dev, locked = load(work); parts = list(ELEMENTS); n = len(dev)
FAM = ['Logistic regression', 'Word counts', 'Sentence embeddings', 'Gradient boosting', 'Random forest', 'BERT', 'Small language model']
cv = {f: np.load(work / f"cv_{f.replace(' ', '_')}.npy") for f in FAM}; print({f: v.shape for f, v in cv.items()}, flush=True)
there = lambda P, k: np.clip(P[..., k, int(CUT[k]):].sum(-1).mean(0) if P.ndim == 4 else P[..., k, int(CUT[k]):].sum(-1), 1e-4, 1 - 1e-4)  # average over the tournament's repeats
logit = lambda p: np.log(p / (1 - p)); macro = lambda y, c: ((c[y == 1] == 1).mean() + (c[y == 0] == 0).mean()) / 2
best = lambda y, p: float((lambda f, t, th: th[np.argmax(t - f)])(*roc_curve(y, p)))
SETS = {'Logistic regression alone (in the app)': FAM[:1], 'Word counts alone': FAM[1:2], 'Logistic regression + word counts (could run in the app)': FAM[:2], 'The three small models + sentence embeddings + trees': FAM[:5], 'All seven, with BERT and the small language model (paper only)': FAM}
rng = np.random.default_rng(2026); W = [np.bincount(rng.integers(0, n, n), minlength=n).astype(float) for _ in range(1000)]
calls, aucs = {s: np.zeros((3, 7, n), int) for s in SETS}, {s: np.zeros((3, 7)) for s in SETS}
for k in range(7):
    y = (Y[dev, k] >= CUT[k]).astype(int)
    for s, fams in SETS.items():
        Z = np.stack([logit(there(cv[f], k)) for f in fams], 1)
        for r in range(3):
            p = np.zeros(n); cut = np.zeros(n)
            for tr, te in StratifiedKFold(5, shuffle=True, random_state=100 + r).split(Z, y):
                if len(fams) == 1:
                    p[te], q = Z[te, 0], Z[tr, 0]
                else:
                    m = LogisticRegression(C=1., class_weight='balanced', max_iter=1000).fit(Z[tr], y[tr]); p[te], q = m.decision_function(Z[te]), m.decision_function(Z[tr])
                cut[te] = best(y[tr], q)
            calls[s][r, k] = p >= cut; aucs[s][r, k] = roc_auc_score(y, p)
YY = np.stack([(Y[dev, k] >= CUT[k]).astype(int) for k in range(7)])


def score(C, w=None):
    """Macro accuracy averaged over repeats and the 7 parts; w: weights per story."""
    w = np.ones(n) if w is None else w
    return float(np.mean([[((w * YY[k] * c[k]).sum() / (w * YY[k]).sum() + (w * (1 - YY[k]) * (1 - c[k])).sum() / (w * (1 - YY[k])).sum()) / 2 for k in range(7)] for c in C]))


base = [score(calls[next(iter(SETS))], w) for w in W[:500]]; rows = []
for s in SETS:
    b = [score(calls[s], w) for w in W[:500]]; d = np.array(b) - np.array(base)
    rows.append(dict(combination=s, macro_accuracy=score(calls[s]), low=np.quantile(b, .025), high=np.quantile(b, .975), auroc=aucs[s].mean(), gain_over_the_apps_model=score(calls[s]) - score(calls[next(iter(SETS))]), gain_low=np.quantile(d, .025), gain_high=np.quantile(d, .975),
                     **{f'part_{parts[k]}': float(np.mean([macro(YY[k], c[k]) for c in calls[s]])) for k in range(7)}))
t = pd.DataFrame(rows).round(4); t.to_csv(out / 'story_combinations_cross_validation.csv', index=False); pd.set_option('display.width', 250); print(t.iloc[:, :8].to_string(index=False))
