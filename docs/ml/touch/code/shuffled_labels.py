"""Shuffled-label test for the winning model: 99 shuffles, one cross-validation repeat each."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from tournament import SEED, cross_validate, mean_auc, wide

folder = Path(sys.argv[1])
res = json.load(open(folder / 'results.json'))
table, dev = pd.read_csv(folder / 'measures_by_device.csv'), pd.read_csv(folder / 'predictions.csv').query("study == 'development'")
X, y, rng, shuffled = wide(table).loc[dev.child], dev.age.to_numpy(), np.random.default_rng(SEED), []
real = mean_auc(y, np.load(folder / f"cv_{res['winner'].replace(' ', '_')}.npy")[:1])
with joblib.Parallel(n_jobs=4) as pool:
    for i in range(99):
        yy = rng.permutation(y)
        shuffled.append(mean_auc(yy, cross_validate(res['winner'], X, yy, pool, 1)))
        print(i + 1, round(shuffled[-1], 3), flush=True)
res['permutation'] = {'auc_one_repeat': real, 'shuffles': 99, 'p': (1 + sum(v >= real for v in shuffled)) / 100, 'shuffled_mean': float(np.mean(shuffled)), 'shuffled_max': float(max(shuffled))}
json.dump(res, open(folder / 'results.json', 'w'), indent=1)
print('finished', res['permutation'])
