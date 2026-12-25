"""Dyslexia reading tournament: choose a winner on 52 children, then score every model once on 18 locked children."""
import json
import sys
import time
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import torch
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, log_loss, roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from torch import nn

warnings.filterwarnings('ignore')
CNN = 'Sequence network (CNN)'
SIMPLEST_FIRST = ['Logistic regression', 'Support vector machine', 'Random forest', 'Gradient boosting', 'Small neural network', CNN]
TASKS, REPEATS, SEED = ('syllables', 'text', 'made_up_words'), 10, 2026


class AverageTasks(BaseEstimator, TransformerMixin):
    """Scale each measure within each reading task using the training children, then average over the tasks."""

    def fit(self, X, y=None):
        self.mean_, self.sd_ = X.mean(), X.std().replace(0, 1)
        return self

    def transform(self, X):
        z = (X - self.mean_) / self.sd_
        return z.T.groupby(level=1, sort=False).mean().T.to_numpy()


GRIDS = {
    'Logistic regression': (LogisticRegression(max_iter=3000), {'C': [.003, .01, .03, .1, .3, 1]}),
    'Support vector machine': (SVC(probability=True, random_state=SEED), {'C': [.1, .3, 1, 3, 10], 'gamma': [.003, .01, .03, .1]}),
    'Random forest': (RandomForestClassifier(200, random_state=SEED), {'min_samples_leaf': [2, 5, 10], 'max_features': [2, 5]}),
    'Gradient boosting': (GradientBoostingClassifier(subsample=.7, random_state=SEED), {'n_estimators': [25, 60], 'max_depth': [1, 2], 'learning_rate': [.03, .1]}),
    'Small neural network': (MLPClassifier(solver='lbfgs', max_iter=300, random_state=SEED), {'hidden_layer_sizes': [(8,), (16,)], 'alpha': [1, 10, 30]}),
}


def build(name, seed=SEED):
    model, grid = GRIDS[name]
    pipe = Pipeline([('tasks', AverageTasks()), ('scale', StandardScaler()), ('model', model)])
    return GridSearchCV(pipe, {f'model__{k}': v for k, v in grid.items()}, scoring='neg_log_loss', cv=StratifiedKFold(4, shuffle=True, random_state=seed))


class Net(nn.Module):
    """Two convolutions over the fixations of one task, averaged over real fixations; a child's score is the mean over tasks."""

    def __init__(self):
        super().__init__()
        self.layers = nn.Sequential(nn.Conv1d(4, 16, 7, padding=3), nn.BatchNorm1d(16), nn.ReLU(), nn.Dropout(.3), nn.Conv1d(16, 16, 7, padding=3), nn.BatchNorm1d(16), nn.ReLU())
        self.out = nn.Linear(16, 1)

    def forward(self, x):
        n, t, c, length = x.shape
        x = x.reshape(n * t, c, length)
        real = x[:, 3:4]
        h = (self.layers(x) * real).sum(2) / real.sum(2)
        return self.out(h).reshape(n, t).mean(1)


def fit_cnn(S, y, seed, members=3):
    torch.set_num_threads(1)
    nets, x, t = [], torch.tensor(S), torch.tensor(y, dtype=torch.float32)
    for k in range(members):
        torch.manual_seed(seed * 10 + k)
        net = Net()
        opt = torch.optim.AdamW(net.parameters(), lr=.005, weight_decay=.05)
        for _ in range(40):
            for i in torch.randperm(len(x)).split(16):
                if len(i) > 1:
                    opt.zero_grad(); nn.functional.binary_cross_entropy_with_logits(net(x[i]), t[i]).backward(); opt.step()
        nets.append(net.eval())
    return nets


def cnn_predict(nets, S):
    with torch.no_grad():
        return np.mean([torch.sigmoid(n(torch.tensor(S))).numpy() for n in nets], axis=0)


def one_fold(name, X, S, y, tr, te, seed):
    if name == CNN:
        return cnn_predict(fit_cnn(S[tr], y[tr], seed), S[te])
    return build(name, seed).fit(X.iloc[tr], y[tr]).predict_proba(X.iloc[te])[:, 1]


def cross_validate(name, X, S, y, pool, repeats=REPEATS):
    jobs = [(r, tr, te) for r in range(repeats) for tr, te in StratifiedKFold(5, shuffle=True, random_state=SEED + r).split(y, y)]
    P = np.zeros((repeats, len(y)))
    for (r, _, te), p in zip(jobs, pool(joblib.delayed(one_fold)(name, X, S, y, tr, te, SEED + r) for r, tr, te in jobs)):
        P[r, te] = p
    return P


def mean_auc(y, P):
    return float(np.mean([roc_auc_score(y, p) for p in P]))


def resamples(y, n=1000):
    rng, groups = np.random.default_rng(SEED), [np.flatnonzero(y == c) for c in (0, 1)]
    return [np.concatenate([rng.choice(g, len(g)) for g in groups]) for _ in range(n)]


def scores(y, P):
    P = np.atleast_2d(P)
    low, high = np.percentile([mean_auc(y[i], P[:, i]) for i in resamples(y)], [2.5, 97.5])
    return {'auc': mean_auc(y, P), 'auc_low': float(low), 'auc_high': float(high), 'accuracy': float(((P >= .5) == y).mean()),
            'macro_f1': float(np.mean([f1_score(y, p >= .5, average='macro') for p in P])), 'log_loss': float(np.mean([log_loss(y, p) for p in P]))}


def wide(table, tasks=TASKS, keep=None):
    cols = keep or [c for c in table.columns if c not in ('child', 'dyslexia', 'task')]
    return pd.concat({t: table[table.task == t].set_index('child')[cols] for t in tasks}, axis=1)


def show(name, s):
    print(name, {k: round(v, 3) for k, v in s.items()}, flush=True)


def main(folder):
    out = {k: {} for k in ('development', 'locked_test', 'seconds', 'gap_to_best', 'checks')}
    table, seqs = pd.read_csv(folder / 'measures_by_task.csv'), np.load(folder / 'sequences.npy')
    everything = wide(table)
    label = table.drop_duplicates('child').set_index('child').dyslexia
    dev, locked = (np.sort(a) for a in train_test_split(everything.index.to_numpy(), test_size=18, stratify=label[everything.index], random_state=SEED))
    where = {c: i for i, c in enumerate(everything.index)}
    S, SZ = seqs[[where[c] for c in dev]], seqs[[where[c] for c in locked]]
    X, y, Z, z = everything.loc[dev], label[dev].to_numpy(), everything.loc[locked], label[locked].to_numpy()
    preds, final, tests = {}, {}, {}
    with joblib.Parallel(n_jobs=4) as pool:
        for name in SIMPLEST_FIRST:
            t, saved = time.time(), folder / f"cv_{SIMPLEST_FIRST.index(name)}.npy"
            preds[name] = np.load(saved) if saved.exists() else cross_validate(name, X, S, y, pool)
            np.save(saved, preds[name])
            out['development'][name], out['seconds'][name] = scores(y, preds[name]), time.time() - t
            show(f'{name} {time.time() - t:.0f}s', out['development'][name])
        best = max(SIMPLEST_FIRST, key=lambda n: out['development'][n]['auc'])
        draws = resamples(y)
        for name in SIMPLEST_FIRST:
            out['gap_to_best'][name] = [float(v) for v in np.percentile([mean_auc(y[i], preds[best][:, i]) - mean_auc(y[i], preds[name][:, i]) for i in draws], [2.5, 97.5])]
        winner = next(n for n in SIMPLEST_FIRST if n == best or out['gap_to_best'][n][0] <= 0)
        out |= {'highest_score': best, 'winner': winner}
        print('highest', best, '| winner', winner, flush=True)

        for name in SIMPLEST_FIRST:
            if name == CNN:
                final[name] = fit_cnn(S, y, SEED); tests[name] = cnn_predict(final[name], SZ)
            else:
                final[name] = build(name).fit(X, y).best_estimator_; tests[name] = final[name].predict_proba(Z)[:, 1]
            out['locked_test'][name] = scores(z, tests[name]); show('LOCKED ' + name, out['locked_test'][name])

        time_only = wide(table, keep=['reading_time'])
        watch = {'development': cross_validate('Logistic regression', time_only.loc[dev], S, y, pool), 'locked': build('Logistic regression').fit(time_only.loc[dev], y).predict_proba(time_only.loc[locked])[:, 1]}
        out['stopwatch'] = {'development': scores(y, watch['development']), 'locked_test': scores(z, watch['locked']),
                            'winner_minus_stopwatch': [float(v) for v in np.percentile([mean_auc(y[i], preds[winner][:, i]) - mean_auc(y[i], watch['development'][:, i]) for i in draws], [2.5, 97.5])]}
        show('stopwatch', out['stopwatch']['development']); show('stopwatch LOCKED', out['stopwatch']['locked_test']); print(out['stopwatch']['winner_minus_stopwatch'])
        family = winner if winner != CNN else 'Logistic regression'
        for t in TASKS:
            out['checks'][f'Only {t.replace("_", " ")}'] = scores(y, cross_validate(family, wide(table, (t,)).loc[dev], S, y, pool, 5))
        out['checks']['Without reading time and number of fixations'] = scores(y, cross_validate(family, wide(table, keep=[c for c in table.columns[3:] if c not in ('reading_time', 'fixations', 'fixations_per_word')]).loc[dev], S, y, pool, 5))
        for k, v in out['checks'].items():
            show(k, v)
        last = max(label.index[label == 0])
        p = preds[winner].mean(0)
        out['recording_order'] = {'late_dyslexia': [int(((y == 1) & (dev > last)).sum()), float((p[(y == 1) & (dev > last)] >= .5).mean()), float(p[(y == 1) & (dev > last)].mean())],
                                  'early_dyslexia': [int(((y == 1) & (dev < last)).sum()), float((p[(y == 1) & (dev < last)] >= .5).mean()), float(p[(y == 1) & (dev < last)].mean())],
                                  'early_children_only': scores(y[dev <= last], preds[winner][:, dev <= last])}
        print(out['recording_order'], flush=True)
        pd.concat([pd.DataFrame({'study': 'development', 'child': dev, 'dyslexia': y, **{n: preds[n].mean(0) for n in preds}, 'Stopwatch only': watch['development'].mean(0)}),
                   pd.DataFrame({'study': 'locked_test', 'child': locked, 'dyslexia': z, **tests, 'Stopwatch only': watch['locked']})]).to_csv(folder / 'predictions.csv', index=False)
        json.dump(out, open(folder / 'results.json', 'w'), indent=1)
        print('saved results', flush=True)
        rng, real, shuffled = np.random.default_rng(SEED), mean_auc(y, preds[winner][:1]), []
        for i in range(99):
            yy = rng.permutation(y); shuffled.append(mean_auc(yy, cross_validate(winner, X, S, yy, pool, 1)))
    out['permutation'] = {'auc_one_repeat': real, 'shuffles': 99, 'p': (1 + sum(v >= real for v in shuffled)) / 100, 'shuffled_mean': float(np.mean(shuffled)), 'shuffled_max': float(max(shuffled))}
    json.dump(out, open(folder / 'results.json', 'w'), indent=1)
    print('finished', out['permutation'], flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
