"""Luck check for BERT. One full 5-fold round trained on shuffled scores, plus 999 shuffles of the finished predictions."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np

from features import ELEMENTS
from tournament import BERT, LENGTH, SEED, SIMPLEST_FIRST, bert_fold, interval, load, mean_kappa, splits, weights

folder = Path(sys.argv[1])
a, _, Y, dev, locked = load(folder)
res, z, story, rng = json.load(open(folder / 'results.json')), np.load(folder / 'predictions.npz'), a.story.to_numpy()[dev], np.random.default_rng(SEED)
null = {}
for key, rows in (('dev', dev), ('locked', locked)):
    P = z[f'{key}_{BERT}'][:1] if key == 'dev' else z[f'{key}_{BERT}'][None]
    real, shuffled = mean_kappa(Y[rows], P), [mean_kappa(Y[rng.permutation(rows)], P) for _ in range(999)]
    null[key] = {'kappa': real, 'shuffles': 999, 'p': (1 + sum(v >= real for v in shuffled)) / 1000, 'shuffled_max': max(shuffled)}
y, w = Y[locked], weights(len(locked))
boot = {n: np.array([mean_kappa(y, z[f'locked_{n}'][None], i) for i in w]) for n in SIMPLEST_FIRST + [LENGTH]}
res['locked_winner_minus'] = {n: interval(boot[BERT] - boot[n]) for n in boot if n != BERT}
wrong = Y[dev][rng.permutation(len(dev))]
P = np.zeros((1, *wrong.shape, 4))
jobs = list(enumerate(splits(wrong, SEED)))
for (k, (_, te)), p in zip(jobs, joblib.Parallel(n_jobs=2)(joblib.delayed(bert_fold)(story, wrong, tr, te, SEED + k, folder / f'shuffled_{k}.npy') for k, (tr, te) in jobs)):
    P[0, te] = p
res['permutation'] = {'finished_predictions': null, 'retrained_on_shuffled_scores': mean_kappa(wrong, P)}
json.dump(res, open(folder / 'results.json', 'w'), indent=1)
print(json.dumps({k: res[k] for k in ('permutation', 'locked_winner_minus')}), flush=True)
