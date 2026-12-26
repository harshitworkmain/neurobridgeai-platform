"""Movement tournament: choose a winner on 42 children, then score every model once on 14 locked children."""
import json
import os
import sys
import time
import warnings
from pathlib import Path

import joblib
import numba
import numpy as np
import pandas as pd
import torch
from sklearn.decomposition import PCA
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score, f1_score, log_loss
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from torch import nn

from features import ACTIVITIES, MIRROR

warnings.filterwarnings('ignore')
SEED, REPEATS = 2026, 3
LOGISTIC, MATCHING, FOREST, LSTM, TCN, GRAPH, TRANSFORMER = SIMPLEST_FIRST = ['Logistic regression', 'Distance matching', 'Random forest', 'LSTM', 'Temporal CNN', 'Graph network', 'Small transformer']
LENGTH, NETWORKS = 'Recording length only', (LSTM, TCN, GRAPH, TRANSFORMER)
BONES = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (1, 6), (6, 7), (7, 8), (8, 9), (0, 10)]


# distance matching
@numba.njit(parallel=True, fastmath=True)
def warped_distances(A, B, band=3):
    n, m, T, D = len(A), len(B), A.shape[1], A.shape[2]
    out = np.empty((n, m), np.float32)
    for i in numba.prange(n):
        for j in range(m):
            last = np.full(T + 1, np.inf); last[0] = 0
            for a in range(T):
                row = np.full(T + 1, np.inf)
                for b in range(max(0, a - band), min(T, a + band + 1)):
                    c = 0.
                    for d in range(D):
                        c += (A[i, a, d] - B[j, b, d]) ** 2
                    row[b + 1] = c + min(last[b], last[b + 1], row[b])
                last = row
            out[i, j] = np.sqrt(last[T])
    return out


def short_paths(x, dev):
    """Half-second steps and the 8 main directions of posture (found without labels, on development children only)."""
    p = x.reshape(len(x), 25, 4, -1).mean(2)
    pca = PCA(8, random_state=SEED).fit(p[dev].reshape(-1, p.shape[2]))
    return pca.transform(p.reshape(-1, p.shape[2])).reshape(len(p), 25, 8).astype(np.float32)


def neighbours(D, rec_tr, rec_te, y, k):
    """Votes of the k most similar pieces, blended with how common each activity is, averaged over a recording's pieces."""
    labels, near = y[rec_tr], np.argpartition(D, k, axis=1)[:, :k]
    prior = np.bincount(y[np.unique(rec_tr)], minlength=3) / len(np.unique(rec_tr))
    votes = np.eye(3)[labels[near]].sum(1)
    return per_recording((votes + 3 * prior) / (k + 3), rec_te)


# networks
class Recurrent(nn.Module):
    def __init__(self):
        super().__init__()
        self.lstm, self.out = nn.LSTM(33, 48, batch_first=True, bidirectional=True), nn.Sequential(nn.Dropout(.3), nn.Linear(96, 3))

    def forward(self, x):
        return self.out(self.lstm(x[:, ::2].flatten(2))[0].mean(1))


class Convolution(nn.Module):
    def __init__(self):
        super().__init__()
        layer = lambda a, b, d: [nn.Conv1d(a, b, 5, padding=2 * d, dilation=d), nn.BatchNorm1d(b), nn.ReLU(), nn.Dropout(.2)]
        self.body, self.out = nn.Sequential(*layer(33, 64, 1), *layer(64, 64, 2), *layer(64, 64, 4), *layer(64, 64, 8)), nn.Sequential(nn.Dropout(.3), nn.Linear(64, 3))

    def forward(self, x):
        return self.out(self.body(x.flatten(2).transpose(1, 2)).mean(2))


class GraphLayer(nn.Module):
    """Each body point mixes with its neighbours along the skeleton, then with its own past and future."""

    def __init__(self, a, b, stride):
        super().__init__()
        self.own, self.near = nn.Conv2d(a, b, 1), nn.Conv2d(a, b, 1)
        self.time = nn.Sequential(nn.BatchNorm2d(b), nn.ReLU(), nn.Conv2d(b, b, (7, 1), (stride, 1), (3, 0)), nn.BatchNorm2d(b), nn.ReLU(), nn.Dropout(.2))

    def forward(self, x, links):
        return self.time(self.own(x) + self.near(x) @ links)


class Graph(nn.Module):
    def __init__(self):
        super().__init__()
        A = torch.zeros(11, 11)
        for i, j in BONES:
            A[i, j] = A[j, i] = 1
        self.register_buffer('links', A / A.sum(0))
        self.layers, self.out = nn.ModuleList([GraphLayer(3, 24, 2), GraphLayer(24, 48, 2), GraphLayer(48, 48, 1)]), nn.Sequential(nn.Dropout(.3), nn.Linear(48 * 11, 3))

    def forward(self, x):
        x = x.permute(0, 3, 1, 2)
        for layer in self.layers:
            x = layer(x, self.links)
        return self.out(x.mean(2).flatten(1))


class Transformer(nn.Module):
    def __init__(self):
        super().__init__()
        self.read, self.place = nn.Linear(33 * 5, 64), nn.Parameter(torch.randn(20, 64) * .02)
        self.body, self.out = nn.TransformerEncoder(nn.TransformerEncoderLayer(64, 4, 128, .2, batch_first=True, norm_first=True), 2, enable_nested_tensor=False), nn.Sequential(nn.LayerNorm(64), nn.Dropout(.3), nn.Linear(64, 3))

    def forward(self, x):
        return self.out(self.body(self.read(x.reshape(len(x), 20, -1)) + self.place).mean(1))


KINDS = {LSTM: Recurrent, TCN: Convolution, GRAPH: Graph, TRANSFORMER: Transformer}


def mirrored(x):
    return torch.cat([x[:, :, MIRROR], x[:, :, 10:]], 2) * torch.tensor([-1., 1, 1])


def fit_network(name, x, t, seed, epochs=8):
    torch.set_num_threads(1); torch.manual_seed(seed)
    net, x, t = KINDS[name](), torch.tensor(x), torch.tensor(t)
    mean, sd = x.mean((0, 1)), x.std((0, 1)) + 1e-3
    opt, per = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=.05), len(x) // 128
    plan = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=epochs * per + 1)
    for _ in range(epochs):
        for i in torch.randperm(len(x)).split(128)[:per]:
            b, flip = x[i], torch.rand(len(i)) < .5
            b = torch.where(flip[:, None, None, None], mirrored(b), b)
            opt.zero_grad(); nn.functional.cross_entropy(net((b - mean) / sd), t[i]).backward(); opt.step(); plan.step()
    return net.eval(), mean, sd


def network_predict(model, x):
    net, mean, sd = model
    with torch.no_grad():
        return np.concatenate([torch.softmax(net((torch.tensor(x[i:i + 1024]) - mean) / sd), 1).numpy() for i in range(0, len(x), 1024)])


# shared
def per_recording(p, rec):
    names, idx = np.unique(rec, return_inverse=True)
    return np.stack([np.bincount(idx, p[:, k]) for k in range(p.shape[1])], 1) / np.bincount(idx)[:, None]


def averages(M, rec):
    """Measures of a recording: the average over its pieces."""
    return per_recording(M, rec)


def build(name, seed):
    model, grid = (RandomForestClassifier(300, random_state=seed), {'min_samples_leaf': [2, 5, 10], 'max_features': [6, 12]}) if name == FOREST else (make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)), {'logisticregression__C': [.001, .003, .01, .03, .1, 1]})
    return GridSearchCV(model, grid, scoring='neg_log_loss', cv=StratifiedGroupKFold(4, shuffle=True, random_state=seed))


def one_fold(name, data, y, child, tr, te, seed):
    """tr and te are recordings; the answer has one row per recording in te."""
    rec = data['recording']
    a, b = np.isin(rec, tr), np.isin(rec, te)
    if name in NETWORKS:
        return per_recording(network_predict(fit_network(name, data['x'][a], y[rec[a]], seed), data['x'][b]), rec[b])
    if name == MATCHING:
        D, first = data['distances'], data['matched']
        a, b = a & first, b & first
        pos = np.cumsum(first) - 1
        inner = list(StratifiedGroupKFold(4, shuffle=True, random_state=seed).split(tr, y[tr], child[tr]))
        cost = {k: np.mean([log_loss(y[tr[v]], neighbours(D[np.ix_(pos[a & np.isin(rec, tr[v])], pos[a & np.isin(rec, tr[u])])], rec[a & np.isin(rec, tr[u])], rec[a & np.isin(rec, tr[v])], y, k), labels=[0, 1, 2]) for u, v in inner]) for k in (5, 15, 45, 135)}
        return neighbours(D[np.ix_(pos[b], pos[a])], rec[a], rec[b], y, min(cost, key=cost.get))
    M = data['length'] if name == LENGTH else data['averages']
    return build(name, seed).fit(M[tr], y[tr], groups=child[tr]).predict_proba(M[te])


def cross_validate(name, data, y, child, rows, pool, repeats=REPEATS):
    jobs = [(r, rows[tr], rows[te]) for r in range(repeats) for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=SEED + r).split(rows, y[rows], child[rows])]
    P = np.zeros((repeats, len(y), 3))
    for (r, _, te), p in zip(jobs, pool(joblib.delayed(one_fold)(name, data, y, child, tr, te, SEED + r) for r, tr, te in jobs)):
        P[r, te] = p
    return P[:, rows]


class Auc:
    """AUROC that can be recomputed fast for many sets of child weights."""

    def __init__(self, y, p):
        self.order = np.argsort(p, kind='stable'); self.y = y[self.order].astype(bool)
        self.last = np.flatnonzero(np.diff(p[self.order], append=np.inf))

    def __call__(self, w=None):
        w = np.ones(len(self.y)) if w is None else w[self.order]
        good, bad = np.cumsum(w * ~self.y)[self.last], np.diff(np.cumsum(w * self.y)[self.last], prepend=0)
        return float((bad * (good + np.concatenate([[0], good[:-1]])) / 2).sum() / (bad.sum() * good[-1]))


def child_weights(child, draws=1000):
    names, idx = np.unique(child, return_inverse=True)
    rng = np.random.default_rng(SEED)
    return [np.bincount(rng.integers(0, len(names), len(names)), minlength=len(names))[idx].astype(float) for _ in range(draws)]


def interval(v):
    return [float(x) for x in np.percentile(v, [2.5, 97.5])]


def boot_auc(y, P, W):
    parts = [Auc(y == k, p[:, k]) for p in P for k in range(3)]
    return np.array([np.mean([a(w) for a in parts]) for w in W])


def answer(P, prior):
    return np.argmax(P / prior, axis=-1)


def scores(y, P, child, prior):
    P = P[None] if P.ndim == 2 else P
    said = [answer(p, prior) for p in P]
    low, high = interval(boot_auc(y, P, child_weights(child)))
    each = [float(np.mean([Auc(y == k, p[:, k])() for p in P])) for k in range(3)]
    return {'auc': float(np.mean(each)), 'auc_low': low, 'auc_high': high, **{f'auc_{a}': v for a, v in zip(ACTIVITIES, each)}, 'log_loss': float(np.mean([log_loss(y, np.clip(p, 1e-4, 1), labels=[0, 1, 2]) for p in P])),
            'macro_f1': float(np.mean([f1_score(y, s, average='macro') for s in said])), 'balanced_accuracy': float(np.mean([balanced_accuracy_score(y, s) for s in said])), 'accuracy': float(np.mean([(s == y).mean() for s in said]))}


def show(name, s):
    print(name, {k: round(v, 3) for k, v in s.items()}, flush=True)


def load(folder):
    d, z, M = pd.read_csv(folder / 'recordings.csv'), np.load(folder / 'pieces.npz'), pd.read_pickle(folder / 'measures.pkl')
    y, child, x, rec = d.activity.to_numpy(), d.child.to_numpy(), z['x'], z['recording']
    full = np.array([c for c in np.unique(child) if len(set(y[child == c])) == 3])
    test = np.random.default_rng(SEED).choice(full, 14, replace=False)
    locked = np.flatnonzero(np.isin(child, test)); dev = np.flatnonzero(~np.isin(child, test))
    rank = np.arange(len(rec)) - np.searchsorted(rec, rec)  # place of the piece in its recording
    return d, {'x': x, 'recording': rec, 'matched': rank % 2 == 0, 'averages': averages(M.to_numpy(), rec), 'length': np.log(d.seconds.to_numpy())[:, None], 'rank': rank}, y, child, dev, locked, list(M.columns)


def main(folder):
    d, data, y, child, dev, locked, columns = load(folder)
    saved = folder / 'distances.npy'
    if not saved.exists():
        s = short_paths(data['x'], np.isin(data['recording'], dev))[data['matched']]; t = time.time()
        np.save(saved, warped_distances(s, s)); print('distances', time.time() - t, flush=True)
    data['distances'] = np.load(saved, mmap_mode='r')
    names, prior = SIMPLEST_FIRST + [LENGTH], np.bincount(y[dev]) / len(dev)
    out, preds, tests = {k: {} for k in ('development', 'locked_test', 'seconds', 'gap_to_best', 'checks')} | {'prior': prior.tolist(), 'children': [len(set(child[dev])), len(set(child[locked]))]}, {}, {}
    light = lambda n: {k: v for k, v in data.items() if k in {MATCHING: ('recording', 'distances', 'matched'), **{m: ('recording', 'x') for m in NETWORKS}}.get(n, ('recording', 'averages', 'length'))}
    with joblib.Parallel(n_jobs=int(os.environ.get('JOBS', 4))) as pool:
        for n in names:
            t, saved = time.time(), folder / f'cv_{n.replace(" ", "_")}.npy'
            if not saved.exists():
                np.save(saved, cross_validate(n, light(n), y, child, dev, pool))
            preds[n] = np.load(saved); out['seconds'][n] = time.time() - t
            out['development'][n] = scores(y[dev], preds[n], child[dev], prior); show(f'{n} {out["seconds"][n]:.0f}s', out['development'][n])
        W = child_weights(child[dev]); boot = {n: boot_auc(y[dev], preds[n], W) for n in names}
        best = max(SIMPLEST_FIRST, key=lambda n: out['development'][n]['auc'])
        out['gap_to_best'] = {n: interval(boot[best] - boot[n]) for n in names}
        winner = next(n for n in SIMPLEST_FIRST if n == best or out['gap_to_best'][n][0] <= 0)
        out |= {'highest_score': best, 'winner': winner}; print('highest', best, '| winner', winner, out['gap_to_best'], flush=True)

        for n, p in zip(names, pool(joblib.delayed(one_fold)(n, light(n), y, child, dev, locked, SEED) for n in names)):
            tests[n] = p; out['locked_test'][n] = scores(y[locked], p, child[locked], prior); show('LOCKED ' + n, out['locked_test'][n])
        WL = child_weights(child[locked]); b = {n: boot_auc(y[locked], tests[n][None], WL) for n in names}
        out['locked_winner_minus'] = {n: interval(b[winner] - b[n]) for n in names}; print(out['locked_winner_minus'], flush=True)

        def check(label, P, rows):
            out['checks'][label] = {'children': len(set(child[rows])), 'recordings': len(rows), **scores(y[rows], P, child[rows], prior)}; show(label, out['checks'][label])
        whole = np.zeros((REPEATS, len(y), 3)); whole[:, dev] = preds[winner]
        robot, age = (d.condition == 'RET').to_numpy(), d.age_months.to_numpy()
        for label, m in {'Robot sessions': robot, 'Therapist sessions': ~robot, 'Assessment sessions': (d.stage == 'assessment').to_numpy(), 'Intervention sessions': (d.stage != 'assessment').to_numpy(), 'Boys': (d.sex == 'male').to_numpy(), 'Girls': (d.sex == 'female').to_numpy(), 'Under 4 and a half years': age < 54, '4 and a half years or older': age >= 54}.items():
            rows = dev[m[dev]]; check(label, whole[:, rows], rows)
        less = light(winner) | {'recording': data['recording']}
        if winner in NETWORKS:
            less['x'] = data['x'].copy(); less['x'][:, :, 10] = 0
        elif winner == MATCHING:
            s = data['x'].copy(); s[:, :, 10] = 0; s = short_paths(s, np.isin(data['recording'], dev))[data['matched']]; less['distances'] = warped_distances(s, s)
        else:
            less['averages'] = data['averages'][:, [not c.startswith('head direction') for c in columns]]
        check('Without head direction', cross_validate(winner, less, y, child, dev, pool), dev)
        for label, a in (('Trained on robot, tested on therapist sessions', robot), ('Trained on therapist, tested on robot sessions', ~robot)):
            jobs = [(r, dev[tr][a[dev[tr]]], dev[te][~a[dev[te]]]) for r in range(REPEATS) for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=SEED + r).split(dev, y[dev], child[dev])]
            P = np.zeros((REPEATS, len(y), 3))
            for (r, _, te), p in zip(jobs, pool(joblib.delayed(one_fold)(winner, light(winner), y, child, tr, te, SEED + r) for r, tr, te in jobs)):
                P[r, te] = p
            rows = dev[~a[dev]]; check(label, P[:, rows], rows)
        frame = d.reset_index(drop=True).assign(part='')
        frame.loc[dev, 'part'], frame.loc[locked, 'part'] = 'development', 'locked_test'
        P = {}
        for n in names:
            P[n] = np.zeros((len(y), 3)); P[n][dev], P[n][locked] = preds[n].mean(0), tests[n]
        np.savez(folder / 'predictions.npz', **P); frame.to_pickle(folder / 'predictions.pkl'); json.dump(out, open(folder / 'results.json', 'w'), indent=1)

        rng, real, shuffled, t = np.random.default_rng(SEED), np.mean([Auc(y[dev] == k, preds[winner][0][:, k])() for k in range(3)]), [], time.time()
        while len(shuffled) < 99 and (len(shuffled) < 19 or time.time() - t < 1200):
            yy = y.copy()
            for c in np.unique(child):
                i = np.flatnonzero(child == c); yy[i] = yy[rng.permutation(i)]
            p = cross_validate(winner, light(winner), yy, child, dev, pool, 1)[0]; shuffled.append(np.mean([Auc(yy[dev] == k, p[:, k])() for k in range(3)]))
    out['permutation'] = {'auc_one_repeat': float(real), 'shuffles': len(shuffled), 'p': (1 + sum(v >= real for v in shuffled)) / (1 + len(shuffled)), 'shuffled_mean': float(np.mean(shuffled)), 'shuffled_max': float(max(shuffled))}
    json.dump(out, open(folder / 'results.json', 'w'), indent=1); print('finished', out['permutation'], flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
