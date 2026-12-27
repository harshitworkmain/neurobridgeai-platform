"""Scores every contender of the round-4 gaze tournament from its saved points, picks the winner by the tie rule on the WebGazer development people, and (with --locked) scores the locked tests.

usage: score2.py <store folder> <run folder> [--locked]"""
import json, sys, warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tournament_r3 as t3
from gaze2 import rows, store

warnings.filterwarnings('ignore')
FLOOR = 'Head and face position only'
FAMILIES = {FLOOR: 'floor', 'Ridge on eye and head measures': 'ridge', 'Gradient boosting on measures': 'boost', 'Small CNN on the eyes': 'small', 'Wider CNN on the eyes': 'wide', 'Three-stream CNN (eyes and face)': 'three', 'iTracker (published model)': 'itracker'}
VARIANTS = {'webcam': 'webcam data only (round 3)', 'gc': 'GazeCapture only', 'both': 'GazeCapture and webcam together', 'plain': 'GazeCapture, then tuned on webcam', 'mixed': 'GazeCapture, then tuned on webcam with GazeCapture kept in',
            'published': 'as published', 'last': 'new last layer fitted on webcam'}
MEASURE, IMAGE = ['Ridge on eye and head measures', 'Gradient boosting on measures'], ['Small CNN on the eyes', 'Wider CNN on the eyes', 'Three-stream CNN (eyes and face)', 'iTracker (published model)']
SIMPLEST_FIRST = MEASURE + IMAGE + ['Blend of two']
COLS = ['person', 'data', 'setting', 'vision', 'distance', 'x_cm', 'y_cm', 'zone', 'left', 'right', 'top', 'bottom', 'look']


def gc_looks(F, T, P, people, calibrate=True):
    """One row per scored dot of each GazeCapture person: the true zone and the model's point (the middle of the dot's pictures) after the personal correction fitted on the person's 9 calibration dots."""
    out = []
    for p, g in F[F.person.isin(people)].groupby('person'):
        cal = g.index[(g.test == 'first').to_numpy() & ~np.isnan(P[g.index, 0])].to_numpy(); te = g[(g.test == 'final').to_numpy() & ~np.isnan(P[g.index, 0])]
        if len(te) == 0 or len(cal) < 5:
            continue
        Q = t3.correction(P[cal], T[cal])(P[te.index]) if calibrate else P[te.index]; x = te[COLS].assign(px=Q[:, 0], py=Q[:, 1], frames=1)
        out.append(x.groupby('look').agg({**{c: 'first' for c in COLS if c != 'look'}, 'px': 'median', 'py': 'median', 'frames': 'sum'}).reset_index())
    return pd.concat(out, ignore_index=True)


def web_looks(F, P, people, **kw):
    ok = F.person.isin(people).to_numpy() & ~np.isnan(P[:, 0]); return t3.looks(F[ok], P, people, **kw)


def itracker(S, R, run):
    """The published model's points, and the variant with a new last layer (ridge on its last 128 numbers) fitted on the webcam development people of the other folds."""
    F, T = S['F'], S['T']; n = len(F); P = np.full((n, 2), np.nan, np.float32); X = np.full((n, 128), np.nan, np.float32); files = sorted(run.glob('itracker_*_*.npz'))
    if not files or len(list(run.glob('itracker_wg_*.npz'))) < 2:
        return {}  # scored only when its points for the webcam people are all in
    for f in files:
        z = np.load(f); P[z['rows']] = z['point']; X[z['rows']] = z['feat']
    L = np.full((n, 2), np.nan, np.float32); have = ~np.isnan(X[:, 0]); wg = (F.data == 'webgazer').to_numpy() & have
    for k in list(range(t3.FOLDS)) + [-1]:
        tr = wg & R['dev'] & (R['fold'] != k); te = wg & ((R['fold'] == k) if k >= 0 else R['locked'])
        if tr.sum() and te.sum():
            L[te] = make_pipeline(StandardScaler(), RidgeCV(alphas=[10, 100, 1000, 10000])).fit(X[tr], T[tr]).predict(X[te])
    return {'published': P, 'last': L}


def main(data, run, locked):
    S = store(data); F, T = S['F'], S['T']; R = rows(F); who = lambda mask, d=None: F.person[mask & ((F.data == d).to_numpy() if d else True)].unique()
    wg_dev, wg_locked = who(R['dev'], 'webgazer'), who(R['locked'], 'webgazer'); web_dev, web_locked = who(R['dev']), who(R['locked']); gc_dev, gc_test = who(R['gc_choose']), who(R['gc_test'])
    P = {}
    for fam, tag in FAMILIES.items():
        if tag == 'itracker':
            for v, p in itracker(S, R, run).items():
                P[(fam, v)] = p
        else:
            for v in VARIANTS:
                f = run / f'pred_{tag}_{v}.npy'
                if f.exists():
                    P[(fam, v)] = np.load(f)
    res = {'development': {}, 'no_calibration': {}, 'phones_tablets_choose': {}, 'phones_tablets_choose_no_calibration': {}, 'locked_test': {}, 'phones_tablets_locked': {}}; spread, gspread, tables = {}, {}, {}

    def dev_scores(key, p):
        out = {}; tb = {}
        t = web_looks(F, p, wg_dev if key[0].startswith('iTracker') else web_dev); spread[key] = {}
        for d, g in t.groupby('data'):
            spread[key][d] = t3.spread_of(g); out[d] = t3.scores(g, spread[key][d]); tb[d] = g
        u = web_looks(F, p, wg_dev, calibrate=False); res['no_calibration']['|'.join(key)] = t3.scores(u, t3.spread_of(u)); out_gc = {}
        if not np.isnan(p[R['gc_choose'], 0]).all():
            g = gc_looks(F, T, p, gc_dev); gspread[key] = {}
            for s_, x in list(g.groupby('setting')) + [('All', g)]:
                gspread[key][s_] = t3.spread_of(x); out_gc[s_] = t3.scores(x, gspread[key][s_])
            u = gc_looks(F, T, p, gc_dev, calibrate=False); res['phones_tablets_choose_no_calibration']['|'.join(key)] = {s_: t3.scores(x, t3.spread_of(x)) for s_, x in list(u.groupby('setting')) + [('All', u)]}; tb['gazecapture'] = g
        res['development']['|'.join(key)] = out; res['phones_tablets_choose']['|'.join(key)] = out_gc; tables[key] = tb
        m = lambda d, k='macro_accuracy': round(d.get(k, float('nan')), 3) if d else None
        print(f'{key[0][:34]:34s} {VARIANTS[key[1]][:44]:44s} | WebGazer dev {m(out.get("webgazer"))} cm {m(out.get("webgazer"), "error_cm")} no cal {m(res["no_calibration"]["|".join(key)])} | MPII {m(out.get("mpiifacegaze"))} | phone {m(out_gc.get("Phone"))} cm {m(out_gc.get("Phone"), "error_cm")} tablet {m(out_gc.get("Tablet"))} cm {m(out_gc.get("Tablet"), "error_cm")}', flush=True)

    for key, p in P.items():
        dev_scores(key, p)
    main_score = lambda key: res['development']['|'.join(key)]['webgazer']['macro_accuracy']
    stand = {fam: max((k for k in P if k[0] == fam), key=main_score) for fam in FAMILIES if any(k[0] == fam for k in P)}  # the variant that stands for each contender
    a = max((stand[f] for f in MEASURE if f in stand), key=main_score); b = max((stand[f] for f in IMAGE if f in stand), key=main_score); blend = ('Blend of two', 'both')
    P[blend] = (P[a] + P[b]) / 2; VARIANTS_B = f'{a[0]} ({VARIANTS[a[1]]}) and {b[0]} ({VARIANTS[b[1]]})'; res['blend_of'] = ['|'.join(a), '|'.join(b)]; dev_scores(blend, P[blend]); stand['Blend of two'] = blend
    res['stands_for'] = {f: k[1] for f, k in stand.items()}
    best = max((f for f in SIMPLEST_FIRST if f in stand), key=lambda f: main_score(stand[f])); wgt = lambda f: tables[stand[f]]['webgazer']; W = t3.draws(wgt(best).person.nunique()); res['gap_to_best'] = {}
    for f in SIMPLEST_FIRST:
        if f in stand and wgt(f).person.nunique() == wgt(best).person.nunique():
            g = t3.macro(wgt(best), t3.zone_of(wgt(best), wgt(best).px, wgt(best).py), W=W) - t3.macro(wgt(f), t3.zone_of(wgt(f), wgt(f).px, wgt(f).py), W=W); res['gap_to_best'][f] = [float(v) for v in np.percentile(g, [2.5, 97.5])]
    winner = next(f for f in SIMPLEST_FIRST if f in stand and (f == best or res['gap_to_best'].get(f, [1])[0] <= 0)); res |= {'highest_score': best, 'winner': winner, 'winner_variant': stand[winner][1]}
    print('highest', best, stand[best][1], '| winner', winner, stand[winner][1], '| gaps', {f: [round(v, 3) for v in g] for f, g in res['gap_to_best'].items()}, flush=True)
    locked_tables = {}
    if locked:
        for key, p in P.items():
            out = {}; tb = {}; t = web_looks(F, p, wg_locked if key[0].startswith('iTracker') else web_locked)
            for d, g in t.groupby('data'):
                out[d] = t3.scores(g, spread[key][d]); tb[d] = g
            res['locked_test']['|'.join(key)] = out; og = {}
            if not np.isnan(p[R['gc_test'], 0]).all():
                g = gc_looks(F, T, p, gc_test); tb['gazecapture'] = g
                for s_, x in list(g.groupby('setting')) + [('All', g)]:
                    og[s_] = t3.scores(x, gspread[key][s_])
                u = gc_looks(F, T, p, gc_test, calibrate=False); og['All, no calibration'] = t3.scores(u, t3.spread_of(u))
            res['phones_tablets_locked']['|'.join(key)] = og; locked_tables[key] = tb; m = lambda d, k='macro_accuracy': round(d.get(k, float('nan')), 3) if d else None
            print(f'LOCKED {key[0][:34]:34s} {VARIANTS[key[1]][:40]:40s} | WebGazer {m(out.get("webgazer"))} cm {m(out.get("webgazer"), "error_cm")} | MPII {m(out.get("mpiifacegaze"))} | phone {m(og.get("Phone"))} cm {m(og.get("Phone"), "error_cm")} tablet {m(og.get("Tablet"))} cm {m(og.get("Tablet"), "error_cm")} | all, no calibration, cm {m(og.get("All, no calibration"), "error_cm")}', flush=True)
    res['spread_cm'] = {'|'.join(k): v for k, v in spread.items()}; res['spread_cm_phones_tablets'] = {'|'.join(k): v for k, v in gspread.items()}
    json.dump(res, open(run / ('results.json' if locked else 'results_development.json'), 'w'), indent=1)
    joblib.dump({'development': tables, 'locked_test': locked_tables, 'stand': stand}, run / ('looks.joblib' if locked else 'looks_development.joblib'))
    if locked:
        np.savez_compressed(run / 'points_webcam.npz', **{'|'.join(k): v[R['web']] for k, v in P.items()})


if __name__ == '__main__':
    main(sys.argv[1], Path(sys.argv[2]), '--locked' in sys.argv)
