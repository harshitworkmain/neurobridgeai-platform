"""Refit every model on all development children and save them. Checks that they repeat the tournament's answers on the locked children."""
import json, sys
from pathlib import Path
import joblib, numpy as np, pandas as pd
from sklearn.base import clone
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from prepare import load
from tournament import FLOOR, MODELS
folder = Path(sys.argv[2]); X, y, part = load(Path(sys.argv[1])); dev, lock = (part == 'development').to_numpy(), (part == 'locked_test').to_numpy()
r, d = json.load(open(folder / 'results.json')), pd.read_pickle(folder / 'predictions.pkl')
def one(n, m):
    cols = FLOOR[n][1] if n in FLOOR else list(X.columns); f = clone(m).fit(X[dev][cols], y[dev]); return f, f.predict_proba(X[lock][cols])[:, 1]
done = joblib.Parallel(n_jobs=2)(joblib.delayed(one)(n, m) for n, m in {**MODELS, **{k: v[0] for k, v in FLOOR.items()}}.items())
for n, (_, p) in zip(r['models'], done):
    print(n, 'largest difference from the tournament', float(np.abs(p - d[n][lock.nonzero()[0]].to_numpy()).max()), flush=True)
joblib.dump({'P': {}, 'F': {}, 'C': {}, 'T': {}, 'fitted': {n: f for n, (f, _) in zip(r['models'], done)}}, folder / 'work.joblib', compress=3); print('saved')
