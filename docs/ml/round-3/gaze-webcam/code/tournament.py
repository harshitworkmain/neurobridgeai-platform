"""Webcam gaze tournament: where on the screen is a person looking, from one webcam picture? Scored as naming one of 9 screen zones, on people the models never saw.

usage: tournament.py <data folder> <run folder>"""
import json, sys, time, warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.stats import norm
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import RidgeCV
from sklearn.metrics import f1_score, log_loss, roc_auc_score
from sklearn.multioutput import MultiOutputRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nets import Clip, Deep

warnings.filterwarnings('ignore')
SEED, FOLDS, CAL_PHOTOS = 2026, 5, 27
HEAD = ['head_turn', 'head_nod', 'head_tilt', 'head_x', 'head_y', 'head_z', 'face_x', 'face_y', 'eye_distance', 'nearness', 'head_turn_by_nearness', 'head_nod_by_nearness', 'face_x_by_nearness', 'face_y_by_nearness']
MEASURE_MODELS = ['Ridge on eye and head measures', 'Gradient boosting on measures', 'Small neural network on measures']
IMAGE_MODELS = ['Ridge on image-network features', 'Small CNN on the eyes', 'Three-stream CNN (eyes and face)']
SIMPLEST_FIRST = MEASURE_MODELS + IMAGE_MODELS + ['Blend of two']
FLOOR = 'Head and face position only'
_store = {}


def store(data):
    """Loaded once per process."""
    if not _store:
        data = Path(data); names = list(pd.read_csv(data / 'measure_names.csv', header=None)[0]); M = np.load(data / 'measures.npy')
        _store.update(F=pd.read_pickle(data / 'frames.pkl'), M=M, names=names, head=M[:, [names.index(n) for n in HEAD[:10]]], net=np.load(data / 'net.npy', mmap_mode='r'),
                      **{k: np.load(data / f'{k}.npy', mmap_mode='r') for k in ('right', 'left', 'face')})
        _store['T'] = _store['F'][['x_cm', 'y_cm']].to_numpy()
    return _store


def fit_predict(data, name, train, test, seed=SEED, target=None, keep=False):
    """Fits one model on the frames in train and gives its screen point (cm) for the frames in test."""
    S = store(data); T = S['T'] if target is None else target; t0 = time.time()
    if name in ('Small CNN on the eyes', 'Three-stream CNN (eyes and face)'):
        m = Deep(face=name.startswith('Three'), epochs=12, seed=seed).fit(S, train, T[train]); p = m.predict(S, test)
    else:
        if name == 'Ridge on image-network features':
            X = S['net']; m = make_pipeline(StandardScaler(), RidgeCV(alphas=[300, 1000, 3000, 10000, 30000]))
        else:
            X = S['M'][:, [S['names'].index(n) for n in HEAD]] if name == FLOOR else S['M']
            if name in ('Ridge on eye and head measures', FLOOR):
                m = make_pipeline(Clip(), StandardScaler(), RidgeCV(alphas=[.1, 1, 10, 100, 1000]))
            elif name.startswith('Gradient'):
                m = make_pipeline(Clip(), MultiOutputRegressor(HistGradientBoostingRegressor(max_iter=300, learning_rate=.06, max_leaf_nodes=15, min_samples_leaf=40, l2_regularization=1, random_state=seed)))
            else:
                m = make_pipeline(Clip(), StandardScaler(), MLPRegressor(hidden_layer_sizes=(64, 32), alpha=1e-3, early_stopping=True, max_iter=80, random_state=seed))
        m.fit(np.asarray(X[np.sort(train)], dtype=np.float32), T[np.sort(train)]); p = m.predict(np.asarray(X[test], dtype=np.float32))
    return (p, time.time() - t0, m) if keep else (p, time.time() - t0)


def job(data, run, n, k, train, test):
    """One fit, saved by the worker itself so that a stopped run can pick up where it was."""
    p, s = fit_predict(data, n, train, test); tag = f'{n[:12].replace(" ", "_")}_{k}'; np.save(run / f'seconds_{tag}.npy', s); np.save(run / f'pred_{tag}.npy', p); print('fitted', n, k, round(s), 's', flush=True)


def folds(F):
    """Development people in 5 folds, each dataset spread evenly."""
    rng, out = np.random.default_rng(SEED), {}
    for _, g in F[F.part == 'development'].drop_duplicates('person').groupby('data'):
        out |= {p: i % FOLDS for i, p in enumerate(rng.permutation(np.sort(g.person.to_numpy())))}
    return F.person.map(out).fillna(-1).astype(int).to_numpy()


def correction(P, T, pull=.05):
    """The personal correction: shift, stretch and slant of the model's point, fitted on calibration frames and pulled slightly towards no change."""
    X = np.c_[P, np.ones(len(P))]; A = np.linalg.solve(X.T @ X + np.diag([1, 1, 0]) * pull * len(P) * P.var(0).mean() + 1e-9 * np.eye(3), X.T @ (T - P))
    return lambda Q: Q + np.c_[Q, np.ones(len(Q))] @ A


def calibration_rows(g, clicks='all'):
    """Which frames of a person calibrate. WebGazer: the first dot test (all clicks, the first click on each dot, or on 5 dots). MPIIFaceGaze: 27 random photos."""
    if g.data.iloc[0] == 'webgazer':
        c = g[g.test == 'first']
        if clicks != 'all':
            c = c[c['look'].isin(c.groupby('dot')['look'].min())]
            if clicks == 'five dots':
                c = c[c['dot'].isin([0, 2, 4, 6, 8])]
        return c.index.to_numpy()
    return np.random.default_rng(SEED + int(g.person.iloc[0][-2:])).choice(g.index.to_numpy(), CAL_PHOTOS, replace=False)


def looks(F, P, people, clicks='all', calibrate=True, own=None):
    """One row per one-second look (WebGazer) or photo (MPIIFaceGaze) of the test frames: the true zone and the model's point after the personal correction."""
    out = []
    for p, g in F[F.person.isin(people)].groupby('person'):
        cal = calibration_rows(g, clicks); test = g[g.test == 'final'] if g.data.iloc[0] == 'webgazer' else g.drop(cal)
        if not len(test) or not len(cal):
            continue
        if own is not None:
            Q = own(cal, test.index.to_numpy())
        else:
            Q = correction(P[cal], F.loc[cal, ['x_cm', 'y_cm']].to_numpy())(P[test.index]) if calibrate else P[test.index]
        t = test[['person', 'data', 'setting', 'vision', 'distance', 'x_cm', 'y_cm', 'zone', 'left', 'right', 'top', 'bottom', 'look', 'time']].assign(px=Q[:, 0], py=Q[:, 1], frames=1)
        if g.data.iloc[0] == 'webgazer':
            t['piece'] = np.floor(t.time - t.groupby('look').time.transform('min')).astype(int)
            t = t.groupby(['look', 'piece']).agg({**{c: 'first' for c in t.columns if c not in ('px', 'py', 'frames', 'time', 'look', 'piece')}, 'px': 'median', 'py': 'median', 'frames': 'sum'}).reset_index()
            t = t[t.frames >= 8]
        out.append(t)
    return pd.concat(out, ignore_index=True)


def zone_of(t, x, y):
    return (np.clip(np.floor(3 * (y - t.top) / (t.bottom - t.top)), 0, 2) * 3 + np.clip(np.floor(3 * (x - t.left) / (t.right - t.left)), 0, 2)).astype(int).to_numpy()


def chances(t, spread):
    """Chance of each zone: a bell curve around the model's point, cut by the zone borders."""
    def axis(v, lo, hi, s):
        b = np.stack([np.full(len(t), -np.inf), lo + (hi - lo) / 3, lo + 2 * (hi - lo) / 3, np.full(len(t), np.inf)], 1); c = norm.cdf((b - v[:, None]) / s)
        return np.diff(c, axis=1)
    cx, cy = axis(t.px.to_numpy(), t.left.to_numpy(), t.right.to_numpy(), spread[0]), axis(t.py.to_numpy(), t.top.to_numpy(), t.bottom.to_numpy(), spread[1])
    return (cy[:, :, None] * cx[:, None, :]).reshape(len(t), 9)


def draws(n, B=1000):
    rng = np.random.default_rng(SEED); return np.stack([np.bincount(rng.integers(0, n, n), minlength=n) for _ in range(B)]).astype(float)


def macro(t, call, classes=9, W=None, truth=None):
    """Macro accuracy: the average over zones of the share of looks named correctly. With W, the same for every bootstrap draw of people."""
    truth = t.zone.to_numpy() if truth is None else truth; hit = (call == truth).astype(float)
    if W is None:
        return float(np.mean([hit[truth == z].mean() for z in range(classes) if (truth == z).any()]))
    who = pd.factorize(t.person)[0]; n = who.max() + 1
    H, N = (np.stack([np.bincount(who[truth == z], weights=w[truth == z], minlength=n) for z in range(classes)], 1) for w in (hit, np.ones(len(hit))))
    with np.errstate(invalid='ignore', divide='ignore'):
        return np.nanmean((W @ H) / (W @ N), 1)


def scores(t, spread, W=None):
    """Everything reported for one set of looks."""
    call = zone_of(t, t.px, t.py); truth = t.zone.to_numpy(); err = np.hypot(t.px - t.x_cm, t.py - t.y_cm).to_numpy(); C = chances(t, spread); C = np.clip(C, 1e-6, None); C /= C.sum(1, keepdims=True)
    W = draws(t.person.nunique()) if W is None else W; b = macro(t, call, W=W); present = np.unique(truth)
    out = dict(macro_accuracy=macro(t, call), macro_accuracy_low=float(np.nanpercentile(b, 2.5)), macro_accuracy_high=float(np.nanpercentile(b, 97.5)), accuracy=float((call == truth).mean()),
               macro_f1=float(f1_score(truth, call, average='macro', labels=present)), columns_only=macro(t, call % 3, 3, truth=truth % 3), rows_only=macro(t, call // 3, 3, truth=truth // 3),
               error_cm=float(err.mean()), error_cm_median=float(np.median(err)), error_degrees=float(np.degrees(np.arctan(err / t.distance.to_numpy())).mean()),
               log_loss=float(log_loss(truth, C[:, present] / C[:, present].sum(1, keepdims=True), labels=present)), looks=int(len(t)), people=int(t.person.nunique()))
    try:
        out['auroc'] = float(roc_auc_score(truth, C[:, present] / C[:, present].sum(1, keepdims=True), multi_class='ovr', average='macro', labels=present))
    except ValueError:
        out['auroc'] = None
    return out


def spread_of(t):
    return [float(np.std(t.px - t.x_cm)), float(np.std(t.py - t.y_cm))]


def both(F, P, people, spread=None, **kw):
    """Scores on the WebGazer final dot test (main) and on MPIIFaceGaze photos, with the bell-curve widths used."""
    t = looks(F, P, people, **kw); out, used = {}, {}
    for d, g in t.groupby('data'):
        used[d] = spread[d] if spread else spread_of(g); out[d] = scores(g, used[d])
    return out, used, t


def main(data, run):
    S = store(data); F, T = S['F'], S['T']; fold = folds(F); dev = np.flatnonzero(fold >= 0); locked = np.flatnonzero(fold < 0); run.mkdir(exist_ok=True, parents=True)
    dev_people, locked_people = F.person[dev].unique(), F.person[locked].unique(); R = {'development': {}, 'locked_test': {}, 'seconds': {}, 'no_calibration': {}, 'single_frames': {}}
    P, L, spread, tables = {}, {}, {}, {}
    trained = [FLOOR] + MEASURE_MODELS + IMAGE_MODELS
    with joblib.Parallel(n_jobs=3) as pool:
        # development: 5 folds over people; locked: one fit on all development people. Fast models first.
        jobs = [(n, k) for n in trained for k in list(range(FOLDS)) + [-1]]
        todo = [(n, k) for n, k in jobs if not (run / f'pred_{n[:12].replace(" ", "_")}_{k}.npy').exists()]
        pool(joblib.delayed(job)(data, run, n, k, np.flatnonzero((fold >= 0) & (fold != k)), np.flatnonzero(fold == k) if k >= 0 else locked) for n, k in todo)
        R['seconds'] = {f'{n} {k}': float(np.load(run / f'seconds_{n[:12].replace(" ", "_")}_{k}.npy')) for n, k in jobs}
        for n in trained:
            P[n] = np.zeros((len(F), 2)); L[n] = np.zeros((len(F), 2))
            for k in range(FOLDS):
                P[n][fold == k] = np.load(run / f'pred_{n[:12].replace(" ", "_")}_{k}.npy')
            L[n][locked] = np.load(run / f'pred_{n[:12].replace(" ", "_")}_-1.npy')
        main_score = lambda n: both(F, P[n], dev_people)[0]['webgazer']['macro_accuracy']
        a, b = max(MEASURE_MODELS, key=main_score), max(IMAGE_MODELS, key=main_score); R['blend_of'] = [a, b]
        P['Blend of two'], L['Blend of two'] = (P[a] + P[b]) / 2, (L[a] + L[b]) / 2
        for n in [FLOOR] + SIMPLEST_FIRST:
            R['development'][n], spread[n], tables[n] = both(F, P[n], dev_people)
            R['no_calibration'][n] = both(F, P[n], dev_people, calibrate=False)[0]
            print(n, '| dev WebGazer', round(R['development'][n]['webgazer']['macro_accuracy'], 3), 'MPII', round(R['development'][n]['mpiifacegaze']['macro_accuracy'], 3), '| no calibration', round(R['no_calibration'][n]['webgazer']['macro_accuracy'], 3),
                  round(R['no_calibration'][n]['mpiifacegaze']['macro_accuracy'], 3), '| cm', round(R['development'][n]['webgazer']['error_cm'], 2), round(R['development'][n]['mpiifacegaze']['error_cm'], 2), flush=True)
        # winner: the simplest model whose gap to the highest main score has a 95% interval that includes 0 (paired bootstrap over WebGazer development people)
        best = max(SIMPLEST_FIRST, key=lambda n: R['development'][n]['webgazer']['macro_accuracy']); R['gap_to_best'] = {}
        wg = lambda n: tables[n][tables[n].data == 'webgazer']; W = draws(wg(best).person.nunique())
        for n in SIMPLEST_FIRST:
            g = macro(wg(best), zone_of(wg(best), wg(best).px, wg(best).py), W=W) - macro(wg(n), zone_of(wg(n), wg(n).px, wg(n).py), W=W); R['gap_to_best'][n] = [float(v) for v in np.percentile(g, [2.5, 97.5])]
        winner = next(n for n in SIMPLEST_FIRST if n == best or R['gap_to_best'][n][0] <= 0); R |= {'highest_score': best, 'winner': winner}; print('highest', best, '| winner', winner, flush=True)
        # locked test, once
        locked_tables = {}
        for n in [FLOOR] + SIMPLEST_FIRST:
            R['locked_test'][n], _, locked_tables[n] = both(F, L[n], locked_people, spread=spread[n])
            print('LOCKED', n, round(R['locked_test'][n]['webgazer']['macro_accuracy'], 3), round(R['locked_test'][n]['mpiifacegaze']['macro_accuracy'], 3), flush=True)
        R['spread_cm'] = spread; json.dump(R, open(run / 'results.json', 'w'), indent=1)
        joblib.dump({'development': tables, 'locked_test': locked_tables}, run / 'looks.joblib'); np.savez_compressed(run / 'points.npz', **{f'dev {n}': P[n].astype(np.float32) for n in P}, **{f'locked {n}': L[n].astype(np.float32) for n in L})

        # checks on development people, for the winner
        w, C = winner, {}; t = tables[w]; g = t[t.data == 'webgazer']; m = t[t.data != 'webgazer']; sw = spread[w]
        for col in ('setting', 'vision'):
            for v, x in g.groupby(col):
                C[f'WebGazer, {v.lower()}'] = scores(x, sw['webgazer'])
        for name, kw in (('calibration: the first click on each dot', dict(clicks='first')), ('calibration: the first click on 5 dots', dict(clicks='five dots')), ('no calibration', dict(calibrate=False))):
            x = looks(F, P[w], dev_people, **kw); C[f'WebGazer, {name}'] = scores(x[x.data == 'webgazer'], sw['webgazer'])
        # single frames, without joining them into one-second looks
        fr = []
        for p_, x in F[F.person.isin(dev_people) & (F.data == 'webgazer')].groupby('person'):
            cal, te = calibration_rows(x), x[x.test == 'final']
            if len(te):
                Q = correction(P[w][cal], T[cal])(P[w][te.index]); fr.append(te.assign(px=Q[:, 0], py=Q[:, 1]))
        fr = pd.concat(fr); C['WebGazer, single frames'] = scores(fr, spread_of(fr))
        # nearest dot instead of thirds of the window
        dots = lambda x: np.stack([np.stack([x.left + 40 / 1440 * 33.17, (x.left + x.right) / 2, x.right - 40 / 1440 * 33.17], 1)[:, [0, 1, 2] * 3], np.stack([x.top + .92, (x.top + x.bottom) / 2, x.bottom - .92], 1)[:, [0, 0, 0, 1, 1, 1, 2, 2, 2]]], 2)
        near = np.argmin(np.hypot(dots(g)[:, :, 0] - g.px.to_numpy()[:, None], dots(g)[:, :, 1] - g.py.to_numpy()[:, None]), 1); C['WebGazer, scored by the nearest dot'] = {'macro_accuracy': macro(g, near), 'looks': len(g), 'people': g.person.nunique()}
        # MPIIFaceGaze by how far the target is from a zone border
        bx = np.minimum(np.abs(m.x_cm - (m.left + (m.right - m.left) / 3)), np.abs(m.x_cm - (m.left + 2 * (m.right - m.left) / 3))); by = np.minimum(np.abs(m.y_cm - (m.top + (m.bottom - m.top) / 3)), np.abs(m.y_cm - (m.top + 2 * (m.bottom - m.top) / 3)))
        d = np.minimum(bx, by).to_numpy()
        for lo, hi in ((0, 1), (1, 2), (2, 3), (3, 99)):
            C[f'MPIIFaceGaze, target {lo} to {hi} cm from a zone border' if hi < 99 else 'MPIIFaceGaze, target more than 3 cm from a zone border'] = scores(m[(d >= lo) & (d < hi)], sw['mpiifacegaze'])
        # trained on one dataset, tested on the other
        is_wg = (F.data == 'webgazer').to_numpy(); devmask = fold >= 0
        for name, tr, te in (('trained on MPIIFaceGaze only, tested on WebGazer', devmask & ~is_wg, devmask & is_wg), ('trained on WebGazer only, tested on MPIIFaceGaze', devmask & is_wg, devmask & ~is_wg)):
            src = w if w != 'Blend of two' else R['blend_of'][0]; Q = np.zeros((len(F), 2)); Q[te] = fit_predict(data, src, np.flatnonzero(tr), np.flatnonzero(te))[0]
            x = looks(F, Q, F.person[te].unique()); C[name] = scores(x, spread_of(x))
        # the WebGazer way: a model fitted only on the person's own calibration clicks
        def own(cal, test):
            mm = make_pipeline(Clip(), StandardScaler(), RidgeCV(alphas=[1, 10, 100, 1000])).fit(S['M'][cal], T[cal]); return mm.predict(S['M'][test])
        x = looks(F, None, dev_people[np.isin(dev_people, F.person[is_wg].unique())], own=own); C['WebGazer, a model from the person\'s own clicks only'] = scores(x, spread_of(x))
        for k, v in C.items():
            print(k, round(v['macro_accuracy'], 3), v.get('looks'), flush=True)
        R['checks'] = C; json.dump(R, open(run / 'results.json', 'w'), indent=1)

        # shuffled-label test for the winner: targets shuffled among the looks of each person, in training only
        src = [w] if w != 'Blend of two' else R['blend_of']; slow = any('CNN' in n for n in src); runs = 3 if slow else 19; rng = np.random.default_rng(SEED); real = R['development'][w]['webgazer']['macro_accuracy']; sh = []
        for i in range(runs):
            Ts = T.copy()
            for p_, x in F.groupby('person'):
                key = x['look'].to_numpy() + 1000 * (x.test == 'first').to_numpy(); u = np.unique(key); first = np.array([np.flatnonzero(key == k)[0] for k in u]); perm = rng.permutation(len(u))
                Ts[x.index] = T[x.index[first[perm]][np.searchsorted(u, key)]]
            Q = np.zeros((len(F), 2)); parts = pool(joblib.delayed(fit_predict)(data, n, np.flatnonzero((fold >= 0) & (fold != k)), np.flatnonzero(fold == k), SEED, Ts) for n in src for k in range(FOLDS))
            for j, n in enumerate(src):
                for k in range(FOLDS):
                    Q[fold == k] += parts[j * FOLDS + k][0] / len(src)
            x = looks(F, Q, dev_people); x = x[x.data == 'webgazer']; sh.append(macro(x, zone_of(x, x.px, x.py))); print('shuffled', i + 1, round(sh[-1], 3), flush=True)
        R['shuffled'] = {'runs': runs, 'mean': float(np.mean(sh)), 'max': float(np.max(sh)), 'p': (1 + sum(v >= real for v in sh)) / (runs + 1), 'values': [float(v) for v in sh]}
        json.dump(R, open(run / 'results.json', 'w'), indent=1); print('finished', flush=True)


if __name__ == '__main__':
    main(sys.argv[1], Path(sys.argv[2]))
