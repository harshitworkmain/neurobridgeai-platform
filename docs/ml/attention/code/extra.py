"""After the locked test: is there any signal inside the second study? Exploratory, does not change the winner."""
import json
import sys
from pathlib import Path

import joblib
import pandas as pd

from tournament import MEASURES, SIMPLEST_FIRST, cross_validate, long_runs, scores, standardise

folder = Path(sys.argv[1])
d = pd.read_csv(folder / 'stop_children.csv').set_index('child')
runs, y, out = long_runs(pd.read_csv(folder / 'stop_runs.csv')), d.adhd.to_numpy(), {}
with joblib.Parallel(n_jobs=4) as pool:
    for name in SIMPLEST_FIRST:
        out[name] = scores(y, cross_validate(name, standardise(d, MEASURES), y, runs, pool, repeats=3))
json.dump(out, open(folder / 'within_second_study.json', 'w'), indent=1)
print({k: [round(float(v[c]), 2) for c in ('auc', 'auc_low', 'auc_high')] for k, v in out.items()})
