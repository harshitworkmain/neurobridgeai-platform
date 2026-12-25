"""Exploratory, after the locked test: the winning family with only the measures the app's games could supply."""
import json
import sys
from pathlib import Path

import joblib
import pandas as pd

from tournament import cross_validate, scores, wide

IN_APP = ['tap_miss', 'tap_miss_spread', 'drag_time', 'drag_extra_path', 'drag_wobble', 'drag_uneven_speed', 'drag_pauses', 'drag_time_spread']
folder = Path(sys.argv[1])
res = json.load(open(folder / 'results.json'))
table, dev = pd.read_csv(folder / 'measures_by_device.csv'), pd.read_csv(folder / 'predictions.csv').query("study == 'development'")
X = wide(table, drop=[c for c in table.columns[4:] if c not in IN_APP]).loc[dev.child]
with joblib.Parallel(n_jobs=4) as pool:
    res['checks']['Only measures the app could supply'] = scores(dev.age.to_numpy(), cross_validate(res['winner'], X, dev.age.to_numpy(), pool, 5))
json.dump(res, open(folder / 'results.json', 'w'), indent=1)
print(res['checks']['Only measures the app could supply'])
