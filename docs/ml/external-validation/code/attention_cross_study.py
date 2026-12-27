"""Attention from play behaviour: does anything carry over between the two public studies, in either direction or pooled?

Round one trained on ds002424 (working-memory task, 79 children) and tested once on ds005899 (stop task, 61 children): guess level.
This adds the reverse direction and a pooled fit, with the measures standardised inside each study (no labels are used for that).

usage: attention_cross_study.py <folder with wm_children.csv and stop_children.csv> <out json>"""
import json, sys
import numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegressionCV
from sklearn.metrics import balanced_accuracy_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold

folder, out = sys.argv[1], sys.argv[2]
MEASURES = [f'{m}_{l}' for l in ('low', 'high') for m in ('median_rt', 'rt_variation', 'missed', 'errors')] + ['load_effect_rt', 'load_effect_errors', 'slow_tail', 'lapses', 'too_fast', 'trial_to_trial', 'drift', 'slowing_after_error']
S = {'ds002424 (working-memory task)': pd.read_csv(folder + '/wm_children.csv'), 'ds005899 (stop task)': pd.read_csv(folder + '/stop_children.csv')}
Z = {k: ((d[MEASURES] - d[MEASURES].mean()) / d[MEASURES].std()).fillna(0).to_numpy() for k, d in S.items()}; Y = {k: d.adhd.to_numpy() for k, d in S.items()}
fit = lambda X, y, seed=0: LogisticRegressionCV(Cs=[.003, .01, .03, .1, .3, 1], cv=StratifiedKFold(5, shuffle=True, random_state=seed), max_iter=2000, scoring='roc_auc').fit(X, y)


def interval(y, p, rng, n=2000):
    a = []
    for _ in range(n):
        i = rng.integers(0, len(y), len(y))
        if len(set(y[i])) == 2: a.append(roc_auc_score(y[i], p[i]))
    return [float(np.quantile(a, .025)), float(np.quantile(a, .975))]


def score(y, p, rng):
    lo, hi = interval(y, p, rng); return dict(children=int(len(y)), adhd=int(y.sum()), auroc=float(roc_auc_score(y, p)), auroc_low=lo, auroc_high=hi, macro_accuracy_at_the_middle=float(balanced_accuracy_score(y, p >= np.median(p))))


rng = np.random.default_rng(2026); res = {}; names = list(S)
for a, b in ((0, 1), (1, 0)):
    m = fit(Z[names[a]], Y[names[a]]); res[f'trained on {names[a]}, tested on {names[b]}'] = score(Y[names[b]], m.predict_proba(Z[names[b]])[:, 1], rng)
# pooled: both studies together, folds by child, 10 repeats
X, y, study = np.concatenate(list(Z.values())), np.concatenate(list(Y.values())), np.concatenate([[i] * len(Y[k]) for i, k in enumerate(names)]); held = np.zeros((10, len(y)))
for rep in range(10):
    for tr, te in StratifiedKFold(5, shuffle=True, random_state=rep).split(X, y * 2 + study):
        held[rep, te] = fit(X[tr], y[tr], rep).predict_proba(X[te])[:, 1]
p = held.mean(0); res['both studies pooled, folds by child'] = score(y, p, rng)
for i, k in enumerate(names):
    res[f'both studies pooled, folds by child: children of {k}'] = score(y[study == i], p[study == i], rng)
json.dump(res, open(out, 'w'), indent=1)
for k, v in res.items(): print(f"{k}: AUROC {v['auroc']:.2f} ({v['auroc_low']:.2f} to {v['auroc_high']:.2f}), n {v['children']}")
