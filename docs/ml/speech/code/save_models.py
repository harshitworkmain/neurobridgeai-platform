"""Refit and save the final speech models (all trained on the 125 development speakers)."""
import json
import os
import sys
from pathlib import Path

# The tournament used one thread per model. More threads change the rounding and shift some chances slightly.
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[k] = '1'

import joblib
import numpy as np
import pandas as pd

from extract import RECOGNISER, WAV2VEC, WAVLM, WHISPER
from tournament import CNN, NAME_ONLY, SEED, SIMPLEST_FIRST, SOURCE, SPEECH, fit, load, predict


def one(n, folder, sound, y, speaker, dev, locked):
    X = np.load(folder / f'{SOURCE[n]}.npy')
    m = fit(n, X[dev], sound[dev], y[dev], speaker[dev], SEED)
    p = predict(n, m, X[locked], sound[locked])
    if n == CNN or n in SPEECH:
        nets, mean, sd = m; m = {'weights': [k.state_dict() for k in nets], 'mean': mean, 'sd': sd}
    elif n != NAME_ONLY:
        m = {'usual_mean': m[0].mean, 'usual_sd': m[0].sd, 'model': m[1]}
    return m, p


def main(folder, out):
    res = json.load(open(folder / 'results.json')); d, sound, names = load(folder); frame = pd.read_pickle(folder / 'predictions.pkl')
    dev, locked, every = (d.part == 'train').to_numpy(), (d.part == 'test').to_numpy(), SIMPLEST_FIRST + [NAME_ONLY]
    done = joblib.Parallel(n_jobs=4)(joblib.delayed(one)(n, folder, sound, d.wrong.to_numpy(), d.speaker.to_numpy(), dev, locked) for n in every)
    for n, (_, p) in zip(every, done):
        assert np.allclose(p, frame[n][locked], atol=1e-4), n  # the same models as in the tournament
    joblib.dump({'winner': res['winner'], 'models': {n: m for n, (m, _) in zip(every, done)}, 'sounds': names, 'cut': res['cut']}, out / 'models.joblib', compress=3)
    json.dump({'winner': res['winner'], 'cut': res['cut'][res['winner']], 'sounds': names, 'finds_the_sounds': RECOGNISER, 'speech_models': {'wav2vec2': WAV2VEC, 'WavLM': WAVLM, 'Whisper': WHISPER}, 'input': 'a 16 kHz recording of a known word or sentence, and its list of expected sounds (extract.py)',
               'output': 'chance that each sound was said wrongly; at or above the cut-off it is flagged', 'use': 'practice feedback that a person can check; not a diagnosis and not tested on children with a speech sound disorder'}, open(out / 'winner.json', 'w'), indent=1)
    print('saved; predictions match the tournament')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
