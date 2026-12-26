"""Speech sounds tournament: choose a winner on 125 speakers, then score every model once on 125 locked speakers."""
import json
import os
import sys
import time
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import torch
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, log_loss, precision_recall_curve
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold
from torch import nn

warnings.filterwarnings('ignore')
SEED, REPEATS = 2026, 3
AUDIO, MATCH, BOOST, CNN = 'Logistic regression', 'Recogniser match', 'Gradient boosting', 'Small CNN'
SPEECH = {'wav2vec2': 'wav2vec2', 'WavLM': 'wavlm', 'Whisper': 'whisper'}
SIMPLEST_FIRST = [AUDIO, MATCH, BOOST, CNN, *SPEECH]
NAME_ONLY = 'Sound name only'
SOURCE = {AUDIO: 'audio', MATCH: 'recogniser', BOOST: 'audio', CNN: 'pictures', NAME_ONLY: 'recogniser', **SPEECH}


class Compare:
    """How far each measure is from that sound's usual value among correctly said training sounds."""

    def fit(self, X, sound, y):
        self.mean, self.sd = np.zeros((39, X.shape[1])), np.ones((39, X.shape[1]))
        for s in range(39):
            good = X[(sound == s) & (y == 0)]
            if len(good) > 5:
                self.mean[s], self.sd[s] = good.mean(0), good.std(0) + 1e-6
        return self

    def __call__(self, X, sound):
        z = np.clip((X - self.mean[sound]) / self.sd[sound], -6, 6)
        return np.hstack([z, abs(z), np.eye(39)[sound]]).astype(np.float32)


class Network(nn.Module):
    """Reads one sound (a feature vector or a sound picture) together with the name of the expected sound."""

    def __init__(self, shape):
        super().__init__()
        self.name = nn.Embedding(39, 32)
        if len(shape) == 1:
            self.body, size = nn.Sequential(nn.Dropout(.2), nn.Linear(shape[0], 128), nn.ReLU()), 128
        else:
            layer = lambda a, b: [nn.Conv2d(a, b, 3, padding=1), nn.BatchNorm2d(b), nn.ReLU(), nn.MaxPool2d(2)]
            self.body, size = nn.Sequential(nn.Unflatten(1, (1, shape[0])), *layer(1, 16), *layer(16, 32), *layer(32, 64), nn.Flatten()), 64 * (shape[0] // 8) * (shape[1] // 8)
        self.out = nn.Sequential(nn.Dropout(.3), nn.Linear(size + 32, 64), nn.ReLU(), nn.Dropout(.2), nn.Linear(64, 1))

    def forward(self, x, sound):
        return self.out(torch.cat([self.body(x), self.name(sound)], 1))[:, 0]


def fit_network(X, sound, y, seed, epochs=6, members=2):
    torch.set_num_threads(1)
    mean, sd = X.mean(0, dtype=np.float64).astype(np.float32), X.std(0, dtype=np.float64).astype(np.float32) + 1e-6
    x, s, t, nets = torch.tensor((X - mean) / sd), torch.tensor(sound), torch.tensor(y, dtype=torch.float32), []
    for k in range(members):
        torch.manual_seed(seed * 10 + k)
        net = Network(X.shape[1:])
        opt, steps = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=.05), epochs * (len(x) // 256)
        plan = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=steps + 1)
        for _ in range(epochs):
            for i in torch.randperm(len(x)).split(256)[:len(x) // 256]:
                opt.zero_grad(); nn.functional.binary_cross_entropy_with_logits(net(x[i], s[i]), t[i]).backward(); opt.step(); plan.step()
        nets.append(net.eval())
    return nets, mean, sd


def network_predict(model, X, sound):
    nets, mean, sd = model
    with torch.no_grad():
        return np.mean([np.concatenate([torch.sigmoid(n(torch.tensor((X[i:i + 4096] - mean) / sd), torch.tensor(sound[i:i + 4096]))).numpy() for i in range(0, len(X), 4096)]) for n in nets], 0)


def fit(name, X, sound, y, speaker, seed):
    if name == CNN or name in SPEECH:
        return fit_network(X.astype(np.float32), sound, y, seed)
    if name == NAME_ONLY:
        return LogisticRegression(C=1, max_iter=500).fit(np.eye(39)[sound], y)
    prepare = Compare().fit(X, sound, y)
    model, grid = (HistGradientBoostingClassifier(learning_rate=.05, l2_regularization=1, random_state=seed), {'max_iter': [80, 200], 'max_leaf_nodes': [6, 15]}) if name == BOOST else (LogisticRegression(max_iter=1000), {'C': [.001, .01, .1, 1]})
    return prepare, GridSearchCV(model, grid, scoring='neg_log_loss', cv=StratifiedGroupKFold(3, shuffle=True, random_state=seed)).fit(prepare(X, sound), y, groups=speaker).best_estimator_


def predict(name, model, X, sound):
    if name == CNN or name in SPEECH:
        return network_predict(model, X.astype(np.float32), sound)
    if name == NAME_ONLY:
        return model.predict_proba(np.eye(39)[sound])[:, 1]
    return model[1].predict_proba(model[0](X, sound))[:, 1]


def one_fold(name, X, sound, y, speaker, tr, te, seed):
    return predict(name, fit(name, X[tr], sound[tr], y[tr], speaker[tr], seed), X[te], sound[te])


def cross_validate(name, X, sound, y, speaker, pool, repeats=REPEATS):
    jobs = [(r, tr, te) for r in range(repeats) for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=SEED + r).split(sound, y, speaker)]
    P, fold = np.zeros((repeats, len(y))), np.zeros((repeats, len(y)), dtype=int)
    for k, ((r, _, te), p) in enumerate(zip(jobs, pool(joblib.delayed(one_fold)(name, X, sound, y, speaker, tr, te, SEED + r) for r, tr, te in jobs))):
        P[r, te], fold[r, te] = p, k
    return P, fold


def best_cut(y, p):
    a, b, t = precision_recall_curve(y, p)
    return float(t[np.argmax((2 * a * b / np.maximum(a + b, 1e-9))[:-1])])


def honest_calls(y, P, fold):
    """Right or wrong for each sound, with the cut-off taken from the other folds."""
    out = np.zeros_like(P, dtype=int)
    for r in range(len(P)):
        for k in np.unique(fold[r]):
            here = fold[r] == k
            out[r, here] = P[r, here] >= best_cut(y[~here], P[r, ~here])
    return out


class Auc:
    """AUROC that can be recomputed fast for many sets of speaker weights."""

    def __init__(self, y, p):
        self.order = np.argsort(p, kind='stable'); self.y = y[self.order].astype(bool)
        self.last = np.flatnonzero(np.diff(p[self.order], append=np.inf))

    def __call__(self, w=None):
        w = np.ones(len(self.y)) if w is None else w[self.order]
        good, bad = np.cumsum(w * ~self.y)[self.last], np.diff(np.cumsum(w * self.y)[self.last], prepend=0)
        return float((bad * (good + np.concatenate([[0], good[:-1]])) / 2).sum() / (bad.sum() * good[-1]))


def speaker_weights(speaker, draws=1000):
    names, idx = np.unique(speaker, return_inverse=True)
    rng = np.random.default_rng(SEED)
    return [np.bincount(rng.integers(0, len(names), len(names)), minlength=len(names))[idx].astype(float) for _ in range(draws)]


def interval(v):
    return [float(x) for x in np.percentile(v, [2.5, 97.5])]


def boot_auc(y, P, W):
    parts = [Auc(y, p) for p in np.atleast_2d(P)]
    return np.array([np.mean([a(w) for a in parts]) for w in W])


def same_sound_auc(y, p, sound):
    """AUROC inside each sound, averaged with the number of wrong ones as weight."""
    n = {s: y[sound == s].sum() for s in range(39)}
    keep = [s for s in n if n[s] >= 5 and n[s] < (sound == s).sum()]
    return float(np.average([Auc(y[sound == s], p[sound == s])() for s in keep], weights=[n[s] for s in keep]))


def scores(y, P, calls, speaker, sound, expert):
    P, calls = np.atleast_2d(P), np.atleast_2d(calls)
    low, high = interval(boot_auc(y, P, speaker_weights(speaker)))
    return {'auc': float(np.mean([Auc(y, p)() for p in P])), 'auc_low': low, 'auc_high': high, 'auc_same_sound': float(np.mean([same_sound_auc(y, p, sound) for p in P])),
            'log_loss': float(np.mean([log_loss(y, np.clip(p, 1e-4, 1 - 1e-4)) for p in P])), 'macro_f1': float(np.mean([f1_score(y, c, average='macro') for c in calls])),
            'f1_wrong': float(np.mean([f1_score(y, c) for c in calls])), 'correlation': float(np.mean([np.corrcoef(1 - p, expert)[0, 1] for p in P]))}


def show(name, s):
    print(name, {k: round(v, 3) for k, v in s.items()}, flush=True)


def load(folder):
    d = pd.read_pickle(folder / 'sounds.pkl')
    names = sorted(d.sound.unique()); assert len(names) == 39
    return d, d.sound.map({s: i for i, s in enumerate(names)}).to_numpy(), names


def main(folder):
    d, sound, _ = load(folder)
    y, speaker, expert, child = d.wrong.to_numpy(), d.speaker.to_numpy(), d.score.to_numpy(), d.child.to_numpy().astype(bool)
    dev, locked = (d.part == 'train').to_numpy(), (d.part == 'test').to_numpy()
    assert not set(speaker[dev]) & set(speaker[locked])
    data = lambda n: np.load(folder / f'{SOURCE[n]}.npy')
    names, out = SIMPLEST_FIRST + [NAME_ONLY], {k: {} for k in ('development', 'locked_test', 'seconds', 'gap_to_best', 'cut', 'checks')}
    group = {'all': np.ones(len(d), bool), 'children': child, 'adults': ~child}
    preds, calls, tests, said = {}, {}, {}, {}
    with joblib.Parallel(n_jobs=int(os.environ.get('JOBS', 4))) as pool:
        for n in names:
            t, saved = time.time(), folder / f'cv_{n.replace(" ", "_")}.npz'
            if not saved.exists():
                P, fold = cross_validate(n, data(n)[dev], sound[dev], y[dev], speaker[dev], pool); np.savez(saved, P=P, fold=fold)
            z = np.load(saved); preds[n], calls[n] = z['P'], honest_calls(y[dev], z['P'], z['fold']); out['seconds'][n] = time.time() - t
            out['development'][n] = {g: scores(y[dev][m[dev]], preds[n][:, m[dev]], calls[n][:, m[dev]], speaker[dev][m[dev]], sound[dev][m[dev]], expert[dev][m[dev]]) for g, m in group.items()}
            show(f'{n} {out["seconds"][n]:.0f}s', out['development'][n]['all']); show('    children', out['development'][n]['children'])
        W = speaker_weights(speaker[dev]); boot = {n: boot_auc(y[dev], preds[n], W) for n in names}
        best = max(SIMPLEST_FIRST, key=lambda n: out['development'][n]['all']['auc'])
        out['gap_to_best'] = {n: interval(boot[best] - boot[n]) for n in names}
        winner = next(n for n in SIMPLEST_FIRST if n == best or out['gap_to_best'][n][0] <= 0)
        out |= {'highest_score': best, 'winner': winner}
        print('highest', best, '| winner', winner, out['gap_to_best'], flush=True)

        fits = pool(joblib.delayed(one_fold)(n, data(n), sound, y, speaker, dev, locked, SEED) for n in names)
        for n, p in zip(names, fits):
            tests[n], out['cut'][n] = p, best_cut(y[dev], preds[n].mean(0)); said[n] = (p >= out['cut'][n]).astype(int)
            out['locked_test'][n] = {g: scores(y[locked][m[locked]], p[m[locked]], said[n][m[locked]], speaker[locked][m[locked]], sound[locked][m[locked]], expert[locked][m[locked]]) for g, m in group.items()}
            show('LOCKED ' + n, out['locked_test'][n]['all']); show('    children', out['locked_test'][n]['children'])
        for g, m in group.items():
            k = m[locked]; WL = speaker_weights(speaker[locked][k]); b = {n: boot_auc(y[locked][k], tests[n][k], WL) for n in names}
            out[f'locked_winner_minus_{g}'] = {n: interval(b[winner] - b[n]) for n in names}
        age, sex = d.age.to_numpy(), d.sex.to_numpy()
        for label, m in {'Children aged 6 to 9': age < 10, 'Children aged 10 to 15': (age > 9) & child, 'Girls': child & (sex == 'f'), 'Boys': child & (sex == 'm')}.items():
            k = m[locked]; out['checks'][label] = {'speakers': int(len(set(speaker[locked][k]))), 'wrong': int(y[locked][k].sum()), **scores(y[locked][k], tests[winner][k], said[winner][k], speaker[locked][k], sound[locked][k], expert[locked][k])}; show(label, out['checks'][label])
        frame = d[['part', 'recording', 'speaker', 'age', 'sex', 'child', 'word', 'place', 'sound', 'score', 'wrong', 'start', 'end']].reset_index(drop=True)
        for n in names:
            frame[n] = np.where(dev, 0., 0.); frame.loc[dev, n], frame.loc[locked, n] = preds[n].mean(0), tests[n]
        frame.to_pickle(folder / 'predictions.pkl'); json.dump(out, open(folder / 'results.json', 'w'), indent=1)
        rng, real, shuffled, X = np.random.default_rng(SEED), Auc(y[dev], preds[winner][0])(), [], data(winner)[dev]
        t = time.time()
        while len(shuffled) < 99 and (len(shuffled) < 19 or time.time() - t < 1500):
            yy = y[dev].copy()
            for s in range(39):  # shuffled within each sound, so hard sounds stay hard
                i = np.flatnonzero(sound[dev] == s); yy[i] = yy[rng.permutation(i)]
            shuffled.append(same_sound_auc(yy, cross_validate(winner, X, sound[dev], yy, speaker[dev], pool, 1)[0][0], sound[dev]))
        real = same_sound_auc(y[dev], preds[winner][0], sound[dev])
    out['permutation'] = {'auc_same_sound': real, 'shuffles': len(shuffled), 'p': (1 + sum(v >= real for v in shuffled)) / (1 + len(shuffled)), 'shuffled_mean': float(np.mean(shuffled)), 'shuffled_max': float(max(shuffled))}
    json.dump(out, open(folder / 'results.json', 'w'), indent=1)
    print('finished', out['permutation'], flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
