"""Round 5, touch from taps alone: the gain of a set of tap measures over today's two, averaged over phone and tablet, with an interval from resampling the 88 development people (the same people used both devices).
Usage: touch_taps_pooled.py <folder with measures_by_device.csv> <round-2 folder> <folder with tap_measures_*.csv>"""
import json, sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

work, out = Path(sys.argv[1]), Path(sys.argv[3]); sys.path[:0] = [sys.argv[2], str(Path(sys.argv[2]) / 'to')]
from tab import boot_macro, cross_validate, draws, honest_calls, interval
from tournament import load, logistic

X0, y, part, age = load(work); dev = (part == 'development').to_numpy(); yd = y[dev]; W = draws(dev.sum())
A = ['tap_miss_w', 'tap_miss_spread_w']; B = A + ['tap_miss_median_w', 'tap_miss_far_w', 'tap_miss_ln', 'tap_right_w', 'tap_down_w', 'tap_spread_sideways_w', 'tap_spread_updown_w']
SETS = {'A: the two measures of today': A, 'C: 12 measures (where the taps land, hold time, slide)': B + ['tap_hold_ln', 'tap_hold_spread', 'tap_slide_w'], 'E: A, hold time, its spread and slide (5)': A + ['tap_hold_ln', 'tap_hold_spread', 'tap_slide_w'],
        'F: A, hold time and its spread (4)': A + ['tap_hold_ln', 'tap_hold_spread']}
bm = {}
with joblib.Parallel(n_jobs=3) as pool:
    for name, cols in SETS.items():
        both = []
        for device in ('Smartphone', 'Tablet'):
            t = pd.read_csv(out / f'tap_measures_{device.lower()}.csv', index_col=0); P, F = cross_validate(logistic(), t[dev][cols], yd, pool, 10); both.append(boot_macro(yd, honest_calls(yd, P, F), W))
        bm[name] = np.mean(both, 0)
rows = [dict(measures=n, inputs=len(SETS[n]), macro_accuracy_both_devices=float(np.mean(v)), gain=float(np.mean(v - bm[next(iter(SETS))])), gain_low=interval(v - bm[next(iter(SETS))])[0], gain_high=interval(v - bm[next(iter(SETS))])[1]) for n, v in bm.items()]
for a, b in (('E: A, hold time, its spread and slide (5)', 'C: 12 measures (where the taps land, hold time, slide)'), ('F: A, hold time and its spread (4)', 'E: A, hold time, its spread and slide (5)')):
    rows.append(dict(measures=f'{a[:1]} minus {b[:1]}', gain=float(np.mean(bm[a] - bm[b])), gain_low=interval(bm[a] - bm[b])[0], gain_high=interval(bm[a] - bm[b])[1]))
t = pd.DataFrame(rows).round(4); t.to_csv(out / 'touch_taps_both_devices.csv', index=False); print(t.to_string(index=False))
