"""Refit and save the final models: BERT's trained half (the lower half is the public download) and the small models."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import torch
from safetensors.torch import load_file, save_file

from features import ELEMENTS
from tournament import BERT, BERT_NAME, CUT, LENGTH, SEED, SIMPLEST_FIRST, Scorer, bert_predict, build, final_score, fit_bert, load, one_fold, spread


def load_bert(file):
    net = Scorer().eval()
    missing = net.load_state_dict({k: v.float() for k, v in load_file(file).items()}, strict=False)
    assert not missing.unexpected_keys
    return net


def main(folder, out):
    a, X, Y, dev, locked = load(folder)
    z, story, models = np.load(folder / 'predictions.npz'), a.story.to_numpy(), {}
    for n in [m for m in SIMPLEST_FIRST if m != BERT] + [LENGTH]:
        models[n] = {e: build(n).fit(X[n][k][dev], Y[dev, k]).best_estimator_ for k, e in enumerate(ELEMENTS)}
        p = np.stack([spread(models[n][e], X[n][k][locked]) for k, e in enumerate(ELEMENTS)], 1)
        assert np.allclose(p, z[f'locked_{n}'], atol=1e-5), n  # the same models as in the tournament
    joblib.dump(models, out / 'small_models.joblib', compress=3)
    print('small models saved', flush=True)
    net = fit_bert(story[dev], Y[dev], SEED)
    trained = {k: v.half().contiguous() for k, v in net.state_dict().items() if not k.startswith('body.embeddings') and k.split('.')[3:4] not in [[str(i)] for i in range(6)]}
    save_file(trained, out / 'bert_trained_half.safetensors')
    p, q = bert_predict(load_bert(out / 'bert_trained_half.safetensors'), story[locked]), z[f'locked_{BERT}']
    print('largest change in a chance', abs(p - q).max(), '| same scores', (final_score(p) == final_score(q)).mean(), flush=True)
    json.dump({'winner': BERT, 'base_model': BERT_NAME, 'input': 'one English transcript, cleaned with features.clean, cut at 384 tokens', 'parts': ELEMENTS, 'clearly_there_from_score': dict(zip(ELEMENTS, CUT.tolist())),
               'output': 'chance of each score 0 to 3 for each part; final score is their average, rounded', 'use': 'draft for a person to check; not a diagnosis', 'load_with': 'save_models.load_bert, tournament.bert_predict',
               'simpler_option': 'small_models.joblib, "Logistic regression", inputs from features.measures'}, open(out / 'winner.json', 'w'), indent=1)


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
