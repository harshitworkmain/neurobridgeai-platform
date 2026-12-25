"""Save the final models so other programs can load them (needs tournament.py on the Python path)."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from tournament import CNN, SEED, SIMPLEST_FIRST, TASKS, build, cnn_predict, fit_cnn, wide

folder, out = Path(sys.argv[1]), Path(sys.argv[2])
res, preds = json.load(open(folder / 'results.json')), pd.read_csv(folder / 'predictions.csv')
table, seqs = pd.read_csv(folder / 'measures_by_task.csv'), np.load(folder / 'sequences.npy')
X, time_only = wide(table), wide(table, keep=['reading_time'])
dev, locked = preds[preds.study == 'development'], preds[preds.study == 'locked_test']
row = {c: i for i, c in enumerate(X.index)}
y, models = dev.dyslexia.to_numpy(), {}
for n in SIMPLEST_FIRST + ['Stopwatch only']:
    if n == CNN:
        models[n] = fit_cnn(seqs[[row[c] for c in dev.child]], y, SEED)
        p = cnn_predict(models[n], seqs[[row[c] for c in locked.child]])
    else:
        data = time_only if n == 'Stopwatch only' else X
        models[n] = build('Logistic regression' if n == 'Stopwatch only' else n).fit(data.loc[dev.child], y).best_estimator_
        p = models[n].predict_proba(data.loc[locked.child])[:, 1]
    assert np.allclose(p, locked[n], atol=1e-5), n  # the same models as in the tournament
measures = list(X[TASKS[0]].columns)
joblib.dump({'winner': res['winner'], 'models': models, 'measures': measures, 'tasks': TASKS}, out / 'models.joblib')


def describe(name):
    tasks, scale, model = models[name]
    m = list(tasks.mean_[TASKS[0]].index)
    return {'model': name, 'inputs': m, 'scaling_per_task': {t: {k: {'mean': float(tasks.mean_[t][k]), 'sd': float(tasks.sd_[t][k])} for k in m} for t in TASKS},
            'second_scaling': {'mean': scale.mean_.tolist(), 'sd': scale.scale_.tolist()}, 'coefficients': model.coef_[0].tolist(), 'intercept': float(model.intercept_[0])}


json.dump({'output': 'score from 0 to 1 on this study; research only, not for screening or diagnosis', 'how_to_compute': 'code/features.py',
           'winner': describe(res['winner']), 'stopwatch': describe('Stopwatch only')}, open(out / 'winner.json', 'w'), indent=1)
print('saved; predictions match the tournament')
