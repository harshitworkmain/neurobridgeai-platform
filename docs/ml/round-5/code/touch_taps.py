"""Round 5, touch from taps alone (child or adult): more measures of the taps and other model families, on the 88 development people only.
Sets: A = what the bubble game supplies today (average miss, spread of the misses); B = A plus more about where the taps land (needs the direction of each miss);
C = B plus how long the finger stays down and how far it slides (needs the lift-off). All lengths in screen widths, times in ln(ms).
Usage: touch_taps.py <Children's Touch Input folder with Smartphone/ and Tablet/> <folder with measures_by_device.csv> <round-2 folder with tab.py and to/tournament.py> <out folder>"""
import json, sys
import xml.etree.ElementTree as ET
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures

data, work, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[4]); sys.path[:0] = [sys.argv[3], str(Path(sys.argv[3]) / 'to')]; out.mkdir(parents=True, exist_ok=True)
from tab import boot_macro, cross_validate, draws, honest_calls, interval, scores
from tournament import SEED, forest, load, logistic, tune

WIDTH = {'Smartphone': 330, 'Tablet': 810}; HEIGHT = {'Smartphone': 580, 'Tablet': 1290}
A = ['tap_miss_w', 'tap_miss_spread_w']; B = A + ['tap_miss_median_w', 'tap_miss_far_w', 'tap_miss_ln', 'tap_right_w', 'tap_down_w', 'tap_spread_sideways_w', 'tap_spread_updown_w']; C = B + ['tap_hold_ln', 'tap_hold_spread', 'tap_slide_w']


def person(folder, device):
    w, rows = WIDTH[device], []
    for t in ET.parse(folder / 'tap.xml').getroot().findall('Touch'):
        p = np.array([[float(q.get(k)) for k in 'XYT'] for q in t.find('Stroke').findall('Point')]).reshape(-1, 3); p = p[(p[:, 0] <= w) & (p[:, 1] <= HEIGHT[device]) & (p[:, 0] >= 0) & (p[:, 1] >= 0)]
        if len(p):
            d = (p[0, :2] - np.array([float(t.get('TargetX')), float(t.get('TargetY'))])) / w
            rows.append((np.hypot(*d), d[0], d[1], np.log1p(p[-1, 2] - p[0, 2]), np.hypot(*np.diff(p[:, :2], axis=0).T).sum() / w if len(p) > 1 else 0.))
    r = np.array(rows)
    return {'tap_miss_w': r[:, 0].mean(), 'tap_miss_spread_w': r[:, 0].std(), 'tap_miss_median_w': np.median(r[:, 0]), 'tap_miss_far_w': np.quantile(r[:, 0], .9), 'tap_miss_ln': np.log(r[:, 0] + 1e-3).mean(), 'tap_right_w': r[:, 1].mean(), 'tap_down_w': r[:, 2].mean(),
            'tap_spread_sideways_w': r[:, 1].std(), 'tap_spread_updown_w': r[:, 2].std(), 'tap_hold_ln': r[:, 3].mean(), 'tap_hold_spread': r[:, 3].std(), 'tap_slide_w': np.log1p(100 * r[:, 4]).mean(), 'taps': len(r)}


X0, y, part, age = load(work); dev = (part == 'development').to_numpy(); yd = y[dev]; W = draws(dev.sum())
squares = lambda: make_pipeline(SimpleImputer(strategy='median'), PolynomialFeatures(2, include_bias=False), logistic())
MODELS = {'Logistic regression': logistic, 'Logistic regression with squares and products': squares, 'Random forest': forest,
          'Gradient boosting': lambda: make_pipeline(SimpleImputer(strategy='median'), tune(GradientBoostingClassifier(subsample=.7, random_state=SEED), {'n_estimators': [30, 80], 'max_depth': [1, 2]}))}
rows, saved = [], {}
with joblib.Parallel(n_jobs=int(sys.argv[5]) if len(sys.argv) > 5 else 2) as pool:
    for device in WIDTH:
        t = pd.DataFrame([person(data / device / str(i), device) for i in X0.index], index=X0.index); t.to_csv(out / f'tap_measures_{device.lower()}.csv'); base = None
        for cols_name, cols in (('A: the two measures of today', A), ('B: more about where the taps land', B), ('C: B and the lift-off (hold time, slide)', C)):
            for name, make in MODELS.items():
                P, F = cross_validate(make(), t[dev][cols], yd, pool, 10); Cc = honest_calls(yd, P, F); s = scores(yd, P, Cc, W); bm = boot_macro(yd, Cc, W)
                if base is None:
                    base = bm
                lo, hi = interval(bm - base); saved[f'{device}|{cols_name}|{name}'] = P
                rows.append(dict(device=device, measures=cols_name, model=name, macro_accuracy=s['macro_accuracy'], low=s['macro_accuracy_low'], high=s['macro_accuracy_high'], auroc=s['auroc'], macro_f1=s['macro_f1'],
                                 gain_over_todays_file=s['macro_accuracy'] - rows[[r['device'] for r in rows].index(device)]['macro_accuracy'] if any(r['device'] == device for r in rows) else 0., gain_low=lo, gain_high=hi))
                print(json.dumps({k: (round(v, 3) if isinstance(v, float) else v) for k, v in rows[-1].items()}), flush=True)
pd.DataFrame(rows).round(4).to_csv(out / 'touch_taps_cross_validation.csv', index=False); np.savez_compressed(out / 'touch_taps_cv_chances.npz', y=yd, **saved)
