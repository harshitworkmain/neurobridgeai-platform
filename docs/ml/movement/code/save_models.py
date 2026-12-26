"""Refit and save the final movement models (all trained on the 42 development children)."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np

from features import ACTIVITIES, FPS, JOINTS, PIECES, SECONDS
from tournament import LENGTH, MATCHING, NETWORKS, SEED, SIMPLEST_FIRST, build, fit_network, load, network_predict, per_recording


def one(n, data, y, child, dev, locked):
    rec = data['recording']; a, b = np.isin(rec, dev), np.isin(rec, locked)
    if n in NETWORKS:
        net, mean, sd = fit_network(n, data['x'][a], y[rec[a]], SEED)
        return {'weights': net.state_dict(), 'mean': mean, 'sd': sd}, per_recording(network_predict((net, mean, sd), data['x'][b]), rec[b])
    M = data['length'] if n == LENGTH else data['averages']
    m = build(n, SEED).fit(M[dev], y[dev], groups=child[dev]).best_estimator_
    return m, m.predict_proba(M[locked])


def main(folder, out):
    res, z = json.load(open(folder / 'results.json')), np.load(folder / 'predictions.npz')
    _, data, y, child, dev, locked, columns = load(folder)
    names = [n for n in SIMPLEST_FIRST + [LENGTH] if n != MATCHING]  # distance matching has no model, only the children's own recordings
    done = joblib.Parallel(n_jobs=2)(joblib.delayed(one)(n, data, y, child, dev, locked) for n in names)
    for n, (_, p) in zip(names, done):
        assert np.allclose(p, z[n][locked], atol=1e-4), n  # the same models as in the tournament
    joblib.dump({'winner': res['winner'], 'models': {n: m for n, (m, _) in zip(names, done)}, 'measures': columns}, out / 'models.joblib', compress=3)
    json.dump({'winner': res['winner'], 'answers': list(ACTIVITIES.values()), 'how_common_in_training': res['prior'], 'final_answer': 'chance divided by how common the activity is, then the largest', 'body_points': JOINTS + ['head direction'],
               'input': f'3D body points at {FPS} frames a second, up to {PIECES} pieces of {SECONDS} seconds, measured from the neck and divided by shoulder width (features.pieces)', 'use': 'research only: the data licence is non-commercial, and the model names the activity, not how well it was done'}, open(out / 'winner.json', 'w'), indent=1)
    print('saved; predictions match the tournament')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
