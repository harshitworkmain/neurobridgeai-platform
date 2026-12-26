"""How much is lost with only one 10-second piece? One round of 5-fold cross-validation, scored on all pieces and on the middle piece."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
from sklearn.model_selection import StratifiedGroupKFold

from tournament import NETWORKS, SEED, fit_network, load, network_predict, per_recording, scores

folder = Path(sys.argv[1]); d, data, y, child, dev, _, _ = load(folder); res = json.load(open(folder / 'results.json')); name = res['winner']
assert name in NETWORKS
rec, x = data['recording'], data['x']; middle = data['rank'] == np.bincount(rec)[rec] // 2


def fold(tr, te):
    a, b = np.isin(rec, dev[tr]), np.isin(rec, dev[te]); p = network_predict(fit_network(name, x[a], y[rec[a]], SEED), x[b])
    return per_recording(p, rec[b]), p[middle[b]]


P = np.zeros((2, len(y), 3)); cv = list(StratifiedGroupKFold(5, shuffle=True, random_state=SEED).split(dev, y[dev], child[dev]))
for (_, te), (a, b) in zip(cv, joblib.Parallel(n_jobs=2)(joblib.delayed(fold)(*f) for f in cv)):
    P[0, dev[te]], P[1, dev[te]] = a, b
out = {k: {'children': len(set(child[dev])), 'recordings': len(dev), **scores(y[dev], p[dev], child[dev], np.array(res['prior']))} for k, p in zip(('Up to six pieces, one round', 'Only one 10-second piece, one round'), P)}
json.dump(out, open(folder / 'one_piece.json', 'w'), indent=1); print(out)
