"""Checks added after the tournament: how much of the score comes from who was recruited, not from the game answers.
In the desktop study 25% of the Spanish-only children have a diagnosis but only 6% of the bilingual children, so the language answer alone separates the classes."""
import json, sys
from pathlib import Path
import joblib, numpy as np
from sklearn.base import clone
from sklearn.metrics import roc_auc_score
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from prepare import load
from tab import best_cut, cross_validate, draws, honest_calls, scores
from tournament import MODELS
folder = Path(sys.argv[2]); X, y, part = load(Path(sys.argv[1])); dev, lock = (part == 'development').to_numpy(), (part == 'locked_test').to_numpy()
r = json.load(open(folder / 'results.json')); w = r['winner']; out = {}
games = [c for c in X.columns if c not in ('boy', 'spanish_first', 'other_language', 'age')]
pool = joblib.Parallel(n_jobs=2)
def run(name, cols, d, l):
    """Winner's model family on these columns: fitted on development children d, cut-off from their cross-validation, scored on locked children l."""
    P, F = cross_validate(MODELS[w], X[d][cols], y[d], pool, 3); cut = float(np.median([best_cut(y[d], p) for p in P]))
    p = clone(MODELS[w]).fit(X[d][cols], y[d]).predict_proba(X[l][cols])[:, 1]
    out[name] = scores(y[l], p, (p >= cut).astype(int), draws(l.sum())); print(name, int(l.sum()), int(y[l].sum()), round(out[name]['macro_accuracy'], 3), round(out[name]['auroc'], 3), flush=True)
run('Game answers only, no age, sex or language answers', games, dev, lock)
run('Game answers and age, no sex or language answers', games + ['age'], dev, lock)
for name, v in {'Spanish-only children: trained and tested within this group': 1, 'Bilingual children: trained and tested within this group': 0}.items():
    g = (X.spanish_first == v).to_numpy(); run(name, games + ['age', 'boy'], dev & g, lock & g)
for old, new in {'Spanish is the first language': 'Spanish-only children (winner, shared cut-off)', 'Spanish is not the first language': 'Bilingual children (winner, shared cut-off)'}.items():
    if old in r['checks']:
        r['checks'] = {new if k == old else k: v for k, v in r['checks'].items()}
r['checks'].update(out); json.dump(r, open(folder / 'results.json', 'w'), indent=1)
