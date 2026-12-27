"""Round-4 gaze tournament, one job per call so that jobs can run side by side and a stopped run can pick up where it was.

usage: gaze2.py <store folder> <run folder> <job> [threads]

jobs: measures | net:<small|wide|three> | tune:<small|wide|three>:<plain|mixed> | shuffle:<shape>:<plain|mixed> | current"""
import json, sys, time, warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import torch
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import RidgeCV
from sklearn.multioutput import MultiOutputRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nets2 import Deep
from tournament_r3 import Clip, FOLDS, HEAD, SEED, folds

warnings.filterwarnings('ignore')
SHAPES = {'small': dict(face=False, width=1), 'wide': dict(face=False, width=2), 'three': dict(face=True, width=1)}
_s = {}


def store(data):
    if not _s:
        data = Path(data); names = list(pd.read_csv(data / 'measure_names.csv', header=None)[0]); M = np.load(data / 'measures.npy'); F = pd.read_pickle(data / 'frames.pkl')
        _s.update(F=F, M=M, names=names, head=M[:, [names.index(n) for n in HEAD[:10]]], T=F[['x_cm', 'y_cm']].to_numpy(), **{k: np.load(data / f'{k}.npy', mmap_mode='r') for k in ('right', 'left', 'face')})
    return _s


def rows(F):
    """Row numbers of each part. Webcam development people keep their round-3 folds."""
    web = F.data.isin(['webgazer', 'mpiifacegaze']).to_numpy(); fold = np.full(len(F), -1); fold[web] = folds(F[web])
    return dict(web=web, fold=fold, dev=web & (fold >= 0), locked=web & (fold < 0), gc_train=(F.part == 'gc_train').to_numpy(), gc_choose=(F.part == 'gc_choose').to_numpy(), gc_test=(F.part == 'gc_locked_test').to_numpy())


def say(run, job, text):
    line = f'{time.strftime("%H:%M:%S")} {job}: {text}'; print(line, flush=True); open(run / 'log.txt', 'a').write(line + '\n')


def save_deep(m, path):
    torch.save(dict(state=m.net.state_dict(), low=m.low, high=m.high, mean=m.mean, scale=m.scale, centre=m.centre, face=m.face, width=m.width), path)


def load_deep(path):
    d = torch.load(path, weights_only=False); m = Deep(face=d['face'], width=d['width']); m.low, m.high, m.mean, m.scale, m.centre = (d[k] for k in ('low', 'high', 'mean', 'scale', 'centre'))
    from nets2 import GazeNet
    m.net = GazeNet(len(m.mean), m.face, m.width); m.net.load_state_dict(d['state']); m.net.eval(); return m


def measures(data, run):
    """Floor, ridge and gradient boosting on the measures. gc: fitted on GazeCapture training people only. both: GazeCapture training people and the webcam development people of the other folds."""
    S = store(data); F, T = S['F'], S['T']; R = rows(F); n = len(F)
    kinds = {'floor': lambda: make_pipeline(Clip(), StandardScaler(), RidgeCV(alphas=[.1, 1, 10, 100, 1000])), 'ridge': lambda: make_pipeline(Clip(), StandardScaler(), RidgeCV(alphas=[.1, 1, 10, 100, 1000])),
             'boost': lambda: make_pipeline(Clip(), MultiOutputRegressor(HistGradientBoostingRegressor(max_iter=300, learning_rate=.06, max_leaf_nodes=15, min_samples_leaf=40, l2_regularization=1, random_state=SEED)))}
    for kind, make in kinds.items():
        X = S['M'][:, [S['names'].index(c) for c in HEAD]] if kind == 'floor' else S['M']
        if not (run / f'pred_{kind}_gc.npy').exists():
            t0 = time.time(); m = make().fit(X[R['gc_train']], T[R['gc_train']]); P = np.full((n, 2), np.nan, np.float32); rest = ~R['gc_train']; P[rest] = m.predict(X[rest]); np.save(run / f'pred_{kind}_gc.npy', P); say(run, 'measures', f'{kind} on GazeCapture, {time.time() - t0:.0f} s')
        if not (run / f'pred_{kind}_both.npy').exists():
            t0 = time.time(); P = np.full((n, 2), np.nan, np.float32)
            for k in list(range(FOLDS)) + [-1]:
                tr = R['gc_train'] | (R['dev'] & (R['fold'] != k)); te = (R['fold'] == k) & R['web'] if k >= 0 else R['locked'] | R['gc_choose'] | R['gc_test']
                w = np.where(R['gc_train'][tr], 1., R['gc_train'].sum() / max((R['dev'] & (R['fold'] != k)).sum(), 1) / 2)  # the webcam rows together weigh half as much as GazeCapture
                m = make(); last = m.steps[-1][0]; m.fit(X[tr], T[tr], **{f'{last}__sample_weight': w}); P[te] = m.predict(X[te])
            np.save(run / f'pred_{kind}_both.npy', P); say(run, 'measures', f'{kind} on both, {time.time() - t0:.0f} s')


def net(data, run, shape, threads):
    """One network trained on GazeCapture training people only; its points for every other picture."""
    S = store(data); F, T = S['F'], S['T']; R = rows(F); tr = np.flatnonzero(R['gc_train']); t0 = time.time()
    stats = np.flatnonzero(R['gc_train'] | R['dev'])  # the head numbers of the webcam development people (inputs only) widen the clipping range, as webcam users sit further away than phone users
    m = Deep(epochs=8, threads=threads, log=lambda s: say(run, f'net:{shape}', s), **SHAPES[shape]).fit(S, tr, T[tr], stats_rows=stats); save_deep(m, run / f'net_{shape}_gc.pt')
    P = np.full((len(F), 2), np.nan, np.float32); rest = np.flatnonzero(~R['gc_train']); P[rest] = m.predict(S, rest); np.save(run / f'pred_{shape}_gc.npy', P); say(run, f'net:{shape}', f'done in {time.time() - t0:.0f} s')


def tune(data, run, shape, how, threads, only=None):
    """Starts from the GazeCapture network and trains on the webcam development people of the other folds. mixed: as many GazeCapture training pictures again are kept in, so that phones are not forgotten."""
    S = store(data); F, T = S['F'], S['T']; R = rows(F); base = load_deep(run / f'net_{shape}_gc.pt'); P = np.full((len(F), 2), np.nan, np.float32); rng = np.random.default_rng(SEED); gc = np.flatnonzero(R['gc_train'])
    for k in (list(range(FOLDS)) + [-1] if only is None else only):  # only: some folds, so that folds can run side by side; merge_parts joins them
        t0 = time.time(); tr = np.flatnonzero(R['dev'] & (R['fold'] != k)); te = np.flatnonzero((R['fold'] == k) & R['web']) if k >= 0 else np.flatnonzero(R['locked'] | R['gc_choose'] | R['gc_test'])
        if how == 'mixed':
            tr = np.concatenate([tr, rng.choice(gc, len(tr), replace=False)])
        m = Deep(epochs=4, lr=1e-3, batch=128, threads=threads, **SHAPES[shape]).fit(S, tr, T[tr], start=base); P[te] = m.predict(S, te); say(run, f'tune:{shape}:{how}', f'fold {k} in {time.time() - t0:.0f} s')
        if k < 0:
            save_deep(m, run / f'net_{shape}_{how}.pt')
    np.save(run / (f'pred_{shape}_{how}.npy' if only is None else f'part_{shape}_{how}_{"_".join(str(k) for k in only)}.npy'), P)


def merge_parts(data, run, shape, how):
    parts = [np.load(f) for f in sorted(run.glob(f'part_{shape}_{how}_*.npy'))]; P = parts[0]
    for q in parts[1:]:
        P = np.where(np.isnan(P), q, P)
    np.save(run / f'pred_{shape}_{how}.npy', P); say(run, f'tune:{shape}:{how}', f'{len(parts)} parts joined, {int((~np.isnan(P[:, 0])).sum())} points')


def shuffle(data, run, shape, how, threads, runs=3):
    """Shuffled-label test of the tuning step: the screen targets of the webcam people are shuffled among each person's looks before tuning; scoring is unchanged."""
    S = store(data); F, T = S['F'], S['T']; R = rows(F); base = load_deep(run / f'net_{shape}_gc.pt'); rng = np.random.default_rng(SEED); gc = np.flatnonzero(R['gc_train'])
    for i in range(runs):
        Ts = T.copy()
        for p_, x in F[R['web']].groupby('person'):
            key = x['look'].to_numpy() + 1000 * (x.test == 'first').to_numpy(); u = np.unique(key); first = np.array([np.flatnonzero(key == k)[0] for k in u]); perm = rng.permutation(len(u)); Ts[x.index] = T[x.index[first[perm]][np.searchsorted(u, key)]]
        Q = np.full((len(F), 2), np.nan, np.float32)
        for k in range(FOLDS):
            tr = np.flatnonzero(R['dev'] & (R['fold'] != k)); te = np.flatnonzero((R['fold'] == k) & R['web'])
            if how == 'mixed':
                tr = np.concatenate([tr, rng.choice(gc, len(tr), replace=False)])
            Q[te] = Deep(epochs=4, lr=1e-3, batch=128, threads=threads, **SHAPES[shape]).fit(S, tr, Ts[tr], start=base).predict(S, te)
        np.save(run / f'shuffled_{shape}_{how}_{i}.npy', Q); say(run, f'shuffle:{shape}:{how}', f'run {i + 1} of {runs} done')


def current(data, run, r3_run, onnx):
    """The model that is in the app now (round 3, webcam data only): its round-3 points for the webcam people, and its points for GazeCapture through the ONNX file the app loads."""
    import onnxruntime as ort
    S = store(data); F = S['F']; R = rows(F); P = np.full((len(F), 2), np.nan, np.float32); n_w = int(R['web'].sum()); f3 = folds(F[R['web']])
    for k in range(FOLDS):
        P[:n_w][f3 == k] = np.load(r3_run / f'pred_Small_CNN_on_{k}.npy')
    P[:n_w][f3 < 0] = np.load(r3_run / 'pred_Small_CNN_on_-1.npy')
    s = ort.InferenceSession(str(onnx)); gc = np.flatnonzero(R['gc_choose'] | R['gc_test'])
    for i in range(0, len(gc), 2048):
        j = gc[i:i + 2048]; P[j] = s.run(None, {'eye_a': np.asarray(S['right'][j], dtype=np.float32)[:, None], 'eye_b': np.asarray(S['left'][j], dtype=np.float32)[:, None], 'head': S['head'][j].astype(np.float32)})[0]
    np.save(run / 'pred_small_webcam.npy', P)
    for kind, name in (('ridge', 'Ridge_on_eye'), ('boost', 'Gradient_boo'), ('floor', 'Head_and_fac'), ('three', 'Three-stream')):
        Q = np.full((len(F), 2), np.nan, np.float32)
        for k in range(FOLDS):
            Q[:n_w][f3 == k] = np.load(r3_run / f'pred_{name}_{k}.npy')
        Q[:n_w][f3 < 0] = np.load(r3_run / f'pred_{name}_-1.npy'); np.save(run / f'pred_{kind}_webcam.npy', Q)
    say(run, 'current', 'done')


if __name__ == '__main__':
    data, run, job = sys.argv[1], Path(sys.argv[2]), sys.argv[3].split(':'); threads = int(sys.argv[4]) if len(sys.argv) > 4 else 1; run.mkdir(parents=True, exist_ok=True)
    if job[0] == 'measures':
        measures(data, run)
    elif job[0] == 'net':
        net(data, run, job[1], threads)
    elif job[0] == 'tune':
        tune(data, run, job[1], job[2], threads, [int(k) for k in job[3].split(',')] if len(job) > 3 else None)
    elif job[0] == 'merge':
        merge_parts(data, run, job[1], job[2])
    elif job[0] == 'shuffle':
        shuffle(data, run, job[1], job[2], threads)
    elif job[0] == 'current':
        current(data, run, Path('/tmp/w/r3/gz/run'), Path('/mnt/project-files/ml-results/round-3/gaze-webcam/model/eyes_cnn.onnx'))
