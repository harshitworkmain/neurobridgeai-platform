"""Finishes the shuffled-label test of tournament.py after it was paused (26 December, 18:31 UTC, after run 1 of 3).

The random stream is advanced through the runs already done, so runs 2 and 3 use the shuffles the tournament would have used.
Every fit saves its own prediction, so a second pause loses at most the fits in progress.

usage: resume_shuffle.py <data folder> <run folder>"""
import json, sys
from pathlib import Path

import joblib
import numpy as np

from tournament import FOLDS, SEED, fit_predict, folds, looks, macro, store, zone_of


def one(data, run, name, i, k, train, test, Ts):
    f = run / f'shuffled_{i + 1}_{k}.npy'
    if not f.exists(): np.save(f, fit_predict(data, name, train, test, SEED, Ts)[0])


def main(data, run):
    S = store(data); F, T = S['F'], S['T']; fold = folds(F); dev_people = F.person[np.flatnonzero(fold >= 0)].unique(); R = json.load(open(run / 'results.json')); w = R['winner']; runs = 3
    assert 'CNN' in w and w != 'Blend of two'
    done = [float(l.split()[2]) for l in open(run / 'log.txt') if l.startswith('shuffled ')]; rng = np.random.default_rng(SEED); shuffles = []
    for i in range(runs):
        Ts = T.copy()
        for p_, x in F.groupby('person'):
            key = x['look'].to_numpy() + 1000 * (x.test == 'first').to_numpy(); u = np.unique(key); first = np.array([np.flatnonzero(key == k)[0] for k in u]); perm = rng.permutation(len(u))
            Ts[x.index] = T[x.index[first[perm]][np.searchsorted(u, key)]]
        shuffles.append(Ts)
    todo = [(i, k) for i in range(len(done), runs) for k in range(FOLDS)]
    joblib.Parallel(n_jobs=4)(joblib.delayed(one)(data, run, w, i, k, np.flatnonzero((fold >= 0) & (fold != k)), np.flatnonzero(fold == k), shuffles[i]) for i, k in todo)
    sh = list(done)
    for i in range(len(done), runs):
        Q = np.zeros((len(F), 2))
        for k in range(FOLDS):
            Q[fold == k] = np.load(run / f'shuffled_{i + 1}_{k}.npy')
        x = looks(F, Q, dev_people); x = x[x.data == 'webgazer']; sh.append(macro(x, zone_of(x, x.px, x.py)))
        with open(run / 'log.txt', 'a') as f: f.write(f'shuffled {i + 1} {round(sh[-1], 3)}\n')
        print('shuffled', i + 1, round(sh[-1], 3), flush=True)
    real = R['development'][w]['webgazer']['macro_accuracy']
    R['shuffled'] = {'runs': runs, 'mean': float(np.mean(sh)), 'max': float(np.max(sh)), 'p': (1 + sum(v >= real for v in sh)) / (runs + 1), 'values': [float(v) for v in sh],
                     'note': f'run 1 to {len(done)} read from the log (three decimals); the rest run after a pause by resume_shuffle.py'}
    json.dump(R, open(run / 'results.json', 'w'), indent=1)
    with open(run / 'log.txt', 'a') as f: f.write('finished\n')
    print('finished', flush=True)


if __name__ == '__main__':
    main(sys.argv[1], Path(sys.argv[2]))
