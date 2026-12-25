"""Save the final models so other programs can load them (needs tournament.py on the Python path), and describe the winner's inputs."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from tournament import AGES, DEVICES, SIMPLEST_FIRST, build, wide

folder, out = Path(sys.argv[1]), Path(sys.argv[2])
res, preds = json.load(open(folder / 'results.json')), pd.read_csv(folder / 'predictions.csv')
X = wide(pd.read_csv(folder / 'measures_by_device.csv'))
dev, locked = preds[preds.study == 'development'], preds[preds.study == 'locked_test']
models = {n: build(n).fit(X.loc[dev.child], dev.age.to_numpy()).best_estimator_ for n in SIMPLEST_FIRST}
for n, m in models.items():  # the same models as in the tournament
    assert np.allclose(m.predict_proba(X.loc[locked.child]), locked[[f'{n}|{a}' for a in AGES]], atol=1e-6), n
measures = list(X[DEVICES[0]].columns)
joblib.dump({'winner': res['winner'], 'models': models, 'measures': measures}, out / 'models.joblib')
first = models[res['winner']][0]
json.dump({'model': res['winner'], 'file': 'models.joblib (needs code/tournament.py on the Python path)',
           'output': 'chance of age group 3, 4 and 5-6, in that order; not a sign of any difficulty', 'inputs': measures, 'how_to_compute': 'code/features.py',
           'scaling': {d: {k: {'mean': float(first.mean_[d][k]), 'sd': float(first.sd_[d][k])} for k in measures} for d in DEVICES},
           'settings': str(models[res['winner']][-1])}, open(out / 'winner.json', 'w'), indent=1)
print('saved; predictions match the tournament')
