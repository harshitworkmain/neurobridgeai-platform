"""Round 5, part A: the training score of each model file in the app, that is, the file scored on the same people it was fitted on, at its own cut-off (macro accuracy).
The other three numbers of the table (cross-validation, locked test, outside dataset) come from the earlier reports.
Usage: overfit_training_scores.py <portable folder> <folder with the portable code as it was run (port/)> <out csv>"""
import json, sys, traceback
from pathlib import Path

import numpy as np
import pandas as pd

portable, port, out = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]; W = port.parent.parent; rows = []
macro = lambda y, c: float(((c[y == 1] == 1).mean() + (c[y == 0] == 0).mean()) / 2)


def chances(m, X):
    """The Node server's sum for a two-class file. X: DataFrame with the file's inputs (NaN where missing)."""
    x = X[m['inputs']].to_numpy(float); x = np.where(np.isnan(x), np.array(m['fill']), x); s = ((x - np.array(m['mean'])) / np.array(m['scale'])) @ np.array(m['coef'])[0] + m['intercept'][0]; return 1 / (1 + np.exp(-s))


def add(head, file, y, p, cut, n):
    rows.append(dict(head=head, file=file, people=n, training_macro_accuracy=round(macro(y, (p >= cut).astype(int)), 4))); print(rows[-1], flush=True)


def touch():
    for k in [k for k in sys.modules if k in ('tournament', 'features', 'prepare')]: del sys.modules[k]
    sys.path[:0] = [str(port), str(W / 'r2' / 'to'), str(W / 'r2')]
    import touch as T
    X0, y, part, age = T.load(W / 'to'); dev = (part == 'development').to_numpy()
    for d, tag in (('Smartphone', 'phone'), ('Tablet', 'tablet')):
        t = pd.DataFrame([T.person(Path('/tmp/ds/to/x/Dataset') / d / str(i), d) for i in X0.index], index=X0.index)
        for name in ('taps', 'drags', 'taps-and-drags'):
            m = json.load(open(portable / 'touch' / f'{tag}-{name}.json')); add('touch', f'{tag}-{name}', y[dev], chances(m, t[dev]), m['cut'], int(dev.sum()))


def dyslexia():
    for k in [k for k in sys.modules if k in ('tournament', 'features', 'prepare')]: del sys.modules[k]
    sys.path[:0] = [str(port), str(W / 'r3' / 'round2'), str(W / 'r3' / 'dyt')]
    from prepare import load as load_all
    import tournament as tablet
    data = '/tmp/ds/dy2/x'
    X, y, part = load_all(Path(data)); dev = (part == 'development').to_numpy()
    for f in ('desktop-all-answers', 'desktop-games-only', 'desktop-games-and-age'):
        m = json.load(open(portable / 'dyslexia' / f'{f}.json')); add('dyslexia', f, np.asarray(y)[dev], chances(m, X[dev]), m['cut'], int(dev.sum()))
    X, y, part, _, _ = tablet.load(data); dev = (part == 'development').to_numpy()
    for f in ('tablet-all-answers', 'tablet-games-only', 'tablet-games-and-age'):
        m = json.load(open(portable / 'dyslexia' / f'{f}.json')); add('dyslexia', f, np.asarray(y)[dev], chances(m, X[dev]), m['cut'], int(dev.sum()))


def story():
    for k in [k for k in sys.modules if k in ('tournament', 'features', 'prepare')]: del sys.modules[k]
    code = portable.parent / 'story' / 'code'; sys.path[:0] = [str(code), str(portable.parent / 'round-2' / 'speech-in-context')]
    import joblib
    from features import ELEMENTS
    from tournament import CUT, load, spread
    a, X, Y, dev, locked = load(W / 'st'); M = X['Logistic regression'][0]; small = joblib.load(code.parent / 'model' / 'small_models.joblib')['Logistic regression']; each = []
    for k, e in enumerate(ELEMENTS):
        m = json.load(open(portable / 'story' / f'{e.lower()}.json')); c = int(CUT[k]); p = spread(small[e], M[dev])[:, c:].sum(1); each.append(macro((Y[dev, k] >= c).astype(int), (p >= m['cut']).astype(int)))
    rows.append(dict(head='story', file='the seven part files, averaged', people=len(dev), training_macro_accuracy=round(float(np.mean(each)), 4))); print(rows[-1], [round(v, 3) for v in each], flush=True)


def attention():
    for k in [k for k in sys.modules if k in ('tournament', 'features', 'prepare')]: del sys.modules[k]
    sys.argv[3:] = [str(W / 'at')]; sys.path[:0] = [str(port), str(W / 'at')]
    import attention as A
    import features as F
    w1, _ = A.table(*F.load_wm(Path('/tmp/ds/at/ds002424'))); m = json.load(open(portable / 'attention' / 'one-load.json')); add('attention', 'one-load', w1.adhd.to_numpy(), chances(m, w1), m['cut'], len(w1))
    wm = pd.read_csv(W / 'at' / 'wm_children.csv').set_index('child'); m = json.load(open(portable / 'attention' / 'two-loads.json')); add('attention', 'two-loads', wm.adhd.to_numpy(), chances(m, wm), m['cut'], len(wm))


for f in ([touch] if len(sys.argv) > 4 else (story, dyslexia, attention)):
    try:
        f()
    except Exception:
        print(f.__name__, 'failed'); traceback.print_exc(limit=3)
pd.DataFrame(rows).to_csv(out, index=False)
