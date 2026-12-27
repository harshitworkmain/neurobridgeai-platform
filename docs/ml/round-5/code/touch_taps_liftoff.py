"""Round 5, touch from taps alone, second step on the development people: which of the lift-off measures carry the gain?
D = today's two measures + how far the finger slides (the plan's list). E = today's two + how long the finger stays down (average and spread) + slide. F = E without slide.
Deviation from the plan, stated in the report: the plan left timing measures out because the study and the game pace taps differently; how long the finger stays down is the length of one touch, not the pace, so it was tried.
Usage: touch_taps_liftoff.py <folder with measures_by_device.csv> <round-2 folder with tab.py and to/tournament.py> <out folder with tap_measures_*.csv>"""
import json, sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

work, out = Path(sys.argv[1]), Path(sys.argv[3]); sys.path[:0] = [sys.argv[2], str(Path(sys.argv[2]) / 'to')]
from tab import boot_macro, cross_validate, draws, honest_calls, interval, scores
from tournament import load, logistic

X0, y, part, age = load(work); dev = (part == 'development').to_numpy(); yd = y[dev]; W = draws(dev.sum()); rows = []
A = ['tap_miss_w', 'tap_miss_spread_w']; SETS = {'A: the two measures of today': A, 'D: A and slide': A + ['tap_slide_w'], 'E: A, hold time, its spread and slide': A + ['tap_hold_ln', 'tap_hold_spread', 'tap_slide_w'], 'F: A, hold time and its spread': A + ['tap_hold_ln', 'tap_hold_spread'],
                                                 'G: hold time and its spread only': ['tap_hold_ln', 'tap_hold_spread']}
with joblib.Parallel(n_jobs=3) as pool:
    for device in ('Smartphone', 'Tablet'):
        t = pd.read_csv(out / f'tap_measures_{device.lower()}.csv', index_col=0); base = None
        for name, cols in SETS.items():
            P, F = cross_validate(logistic(), t[dev][cols], yd, pool, 10); C = honest_calls(yd, P, F); s = scores(yd, P, C, W); bm = boot_macro(yd, C, W); base = bm if base is None else base; lo, hi = interval(bm - base)
            rows.append(dict(device=device, measures=name, model='Logistic regression', macro_accuracy=s['macro_accuracy'], low=s['macro_accuracy_low'], high=s['macro_accuracy_high'], auroc=s['auroc'], gain_over_todays_file=float(np.mean(bm - base)), gain_low=lo, gain_high=hi))
            print({k: (round(v, 3) if isinstance(v, float) else v) for k, v in rows[-1].items()}, flush=True)
pd.DataFrame(rows).round(4).to_csv(out / 'touch_taps_liftoff_cross_validation.csv', index=False)
