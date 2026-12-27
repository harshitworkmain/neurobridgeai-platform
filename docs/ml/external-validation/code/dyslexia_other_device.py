"""Dyslexia game test: each device's model on the children of the other device (a separately collected study with another version of the test).

Uses the model files the app loads (portable/dyslexia/*.json). The tablet models never saw a desktop child and the other way round.
usage: dyslexia_other_device.py <folder with Dyt-desktop.csv and Dyt-tablet.csv> <portable dyslexia folder> <round-3 code folder> <out csv>"""
import json, sys
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.metrics import balanced_accuracy_score, roc_auc_score

data, portable, code, out = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], sys.argv[4]
sys.path.insert(0, code)
from prepare import load

X, y, part = load(data); rng = np.random.default_rng(2026); rows = []
for f in sorted(portable.glob('*.json')):
    m = json.load(open(f)); own = f.stem.split('-')[0]; other = part.eq('tablet').to_numpy() if own == 'desktop' else ~part.eq('tablet').to_numpy()
    for name, who in (('children of the other device (never seen)', other), ('own locked test, as a check of this script', part.eq('locked_test').to_numpy() if own == 'desktop' else None)):
        if who is None:
            continue
        missing = [c for c in m['inputs'] if c not in X.columns]; assert not missing, missing
        x = X.loc[who, m['inputs']].to_numpy(float); z = (np.where(np.isnan(x), np.array(m['fill']), x) - np.array(m['mean'])) / np.array(m['scale'])
        p = 1 / (1 + np.exp(-(z @ np.array(m['coef']).T + np.array(m['intercept']))[:, 0])); t = y[who]
        if m['classes'][1] in (0, 'no', 'No', 'not dyslexia'): p = 1 - p
        boot = [(roc_auc_score(t[i], p[i]), balanced_accuracy_score(t[i], p[i] >= m['cut'])) for i in (rng.integers(0, len(t), len(t)) for _ in range(1000)) if len(set(t[i])) == 2]
        a, b = np.array(boot).T
        rows.append(dict(model=f.stem, tested_on=name, children=int(who.sum()), with_dyslexia=int(t.sum()), auroc=roc_auc_score(t, p), auroc_low=np.quantile(a, .025), auroc_high=np.quantile(a, .975),
                         macro_accuracy_at_the_models_cut=balanced_accuracy_score(t, p >= m['cut']), macro_accuracy_low=np.quantile(b, .025), macro_accuracy_high=np.quantile(b, .975),
                         macro_accuracy_at_best_cut_on_these_children=max(balanced_accuracy_score(t, p >= c) for c in np.quantile(p, np.linspace(.02, .98, 97)))))
r = pd.DataFrame(rows).round(4); r.to_csv(out, index=False); pd.set_option('display.width', 250); print(r.to_string())
