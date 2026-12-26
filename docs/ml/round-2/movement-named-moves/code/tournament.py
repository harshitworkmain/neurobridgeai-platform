"""Movement, second round: which of 11 named moves is being done? MMASD, 32 autistic children aged 5 to 12.

A clip holds the child and one or more therapists doing the move together, and the files do not say who is who.
Every model scores each person it can follow; a clip's answer is the average over its people."""
import json
import os
import sys
import time
import warnings
from pathlib import Path

for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[k] = '1'

import joblib
import numpy as np
import pandas as pd
import torch
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, log_loss, roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from torch import nn

warnings.filterwarnings('ignore')
SEED, REPEATS = 2026, 3
LOGISTIC, FOREST, BOOST, GRU, TCN, GRAPH, TRANSFORMER = SIMPLEST_FIRST = ['Logistic regression', 'Random forest', 'Gradient boosting', 'GRU network', 'Temporal CNN', 'Graph network', 'Small transformer']
FLOOR, NETWORKS = 'Clip length and number of people only', (GRU, TCN, GRAPH, TRANSFORMER)
ACTIVITIES = ['Arm swing', 'Body swing', 'Chest expansion', 'Squat', 'Drumming', 'Maracas forward shaking', 'Maracas shaking', 'Sing and clap', 'Frog pose', 'Tree pose', 'Twist pose']
SETS = {'Robot': [0, 1, 2, 3, 4], 'Rhythm': [4, 5, 6, 7], 'Yoga': [8, 9, 10]}  # the moves each group of children did
K, J = len(ACTIVITIES), 24
BONES = [(0, 1), (0, 2), (0, 3), (1, 4), (2, 5), (3, 6), (4, 7), (5, 8), (6, 9), (7, 10), (8, 11), (9, 12), (9, 13), (9, 14), (12, 15), (13, 16), (14, 17), (16, 18), (17, 19), (18, 20), (19, 21), (20, 22), (21, 23)]
SWAP = [0, 2, 1, 3, 5, 4, 6, 8, 7, 9, 11, 10, 12, 14, 13, 15, 17, 16, 19, 18, 21, 20, 23, 22]  # left and right body points exchanged


def load(folder):
    d = pd.read_csv(folder / 'people.csv', dtype={'child': str}); d = d[d.person >= 0].reset_index(drop=True)
    z = np.load(folder / 'poses.npz'); x = np.concatenate([z['pose'].reshape(len(d), 64, -1), z['move']], 2).astype(np.float32)
    clips = d.drop_duplicates('clip').reset_index(drop=True); clips['y'] = clips.activity.map({a: i for i, a in enumerate(ACTIVITIES)})
    home = clips.groupby('child').activity.agg(lambda s: 'Yoga' if 'Tree pose' in set(s) else 'Rhythm' if 'Sing and clap' in set(s) else 'Robot')
    clips['group'] = clips.child.map(home)
    rng, locked = np.random.default_rng(SEED), []
    for g, n in (('Robot', 3), ('Rhythm', 3), ('Yoga', 2)):
        locked += list(rng.choice(sorted(home[home == g].index), n, replace=False))
    clips['part'] = np.where(clips.child.isin(locked), 'locked_test', 'development')
    d['c'] = d['clip'].map({c: i for i, c in enumerate(clips['clip'])})
    return d, x, clips


def measures(x):
    """For each person: average pose, how much each body point moves, how fast, and how regular the hands and knees are."""
    pose, speed = x[:, :, :72], np.abs(np.diff(x, axis=1))
    spec = np.abs(np.fft.rfft(x[:, :, [61, 64, 55, 58, 13, 16, 46, 73]] - x[:, :, [61, 64, 55, 58, 13, 16, 46, 73]].mean(1, keepdims=True), axis=1))[:, 1:17]  # wrists, elbows, knees, head and whole-body height
    tone = (spec * np.arange(1, 17)[None, :, None]).sum(1) / (spec.sum(1) + 1e-6)
    return np.concatenate([pose.mean(1), pose.std(1), speed.mean(1), x[:, :, 72:].std(1), tone, spec.max(1) / (spec.sum(1) + 1e-6)], 1).astype(np.float32)


class Recurrent(nn.Module):
    def __init__(self):
        super().__init__()
        self.gru, self.out = nn.GRU(75, 64, 2, batch_first=True, bidirectional=True, dropout=.2), nn.Sequential(nn.Dropout(.3), nn.Linear(128, K))

    def forward(self, x):
        return self.out(self.gru(x)[0].mean(1))


class Convolution(nn.Module):
    def __init__(self):
        super().__init__()
        layer = lambda a, b, d: [nn.Conv1d(a, b, 5, padding=2 * d, dilation=d), nn.BatchNorm1d(b), nn.ReLU(), nn.Dropout(.2)]
        self.body, self.out = nn.Sequential(*layer(75, 96, 1), *layer(96, 96, 2), *layer(96, 96, 4), *layer(96, 96, 8)), nn.Sequential(nn.Dropout(.3), nn.Linear(192, K))

    def forward(self, x):
        h = self.body(x.transpose(1, 2))
        return self.out(torch.cat([h.mean(2), h.amax(2)], 1))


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
        A = torch.zeros(J, J)
        for i, j in BONES:
            A[i, j] = A[j, i] = 1
        self.register_buffer('links', A / A.sum(0))
        self.layers, self.out = nn.ModuleList([GraphLayer(3, 32, 2), GraphLayer(32, 64, 2), GraphLayer(64, 64, 1)]), nn.Sequential(nn.Dropout(.3), nn.Linear(64 * 2, K))

    def forward(self, x):
        h = x[:, :, :72].reshape(len(x), 64, J, 3).permute(0, 3, 1, 2)
        for layer in self.layers:
            h = layer(h, self.links)
        return self.out(torch.cat([h.mean((2, 3)), h.amax((2, 3))], 1))


class Transformer(nn.Module):
    def __init__(self):
        super().__init__()
        self.read, self.place = nn.Linear(75 * 4, 96), nn.Parameter(torch.randn(16, 96) * .02)
        self.body = nn.TransformerEncoder(nn.TransformerEncoderLayer(96, 4, 192, .2, batch_first=True, norm_first=True), 3, enable_nested_tensor=False)
        self.out = nn.Sequential(nn.LayerNorm(96), nn.Dropout(.3), nn.Linear(96, K))

    def forward(self, x):
        return self.out(self.body(self.read(x.reshape(len(x), 16, -1)) + self.place).mean(1))


KINDS = {GRU: Recurrent, TCN: Convolution, GRAPH: Graph, TRANSFORMER: Transformer}


def mirrored(x):
    p = x[:, :, :72].reshape(len(x), 64, J, 3)[:, :, SWAP] * torch.tensor([-1., 1, 1])
    return torch.cat([p.reshape(len(x), 64, 72), x[:, :, 72:] * torch.tensor([-1., 1, 1])], 2)


def fit_network(name, x, t, seed, epochs=30):
    torch.set_num_threads(1); torch.manual_seed(seed)
    net, x, t = KINDS[name](), torch.tensor(x), torch.tensor(t)
    mean, sd = x.mean((0, 1)), x.std((0, 1)) + 1e-3
    weight = (len(t) / (K * torch.bincount(t, minlength=K).clamp(min=1))).float()
    opt, per = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=.05), max(len(x) // 64, 1)
    plan = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=epochs * per + 1)
    net.train()
    for _ in range(epochs):
        for i in torch.randperm(len(x)).split(64)[:per]:
            b, flip = x[i], torch.rand(len(i)) < .5
            b = torch.where(flip[:, None, None], mirrored(b), b)
            b = b[:, torch.clamp(torch.arange(64) + torch.randint(-3, 4, (1,)), 0, 63)]  # a small shift in time
            opt.zero_grad(); nn.functional.cross_entropy(net((b - mean) / sd), t[i], weight=weight, label_smoothing=.05).backward(); opt.step(); plan.step()
    return net.eval(), mean, sd


def network_predict(model, x):
    net, mean, sd = model
    with torch.no_grad():
        return np.concatenate([torch.softmax(net((torch.tensor(x[i:i + 512]) - mean) / sd), 1).numpy() for i in range(0, len(x), 512)])


def per_clip(p, c, n):
    out = np.stack([np.bincount(c, p[:, k], minlength=n) for k in range(p.shape[1])], 1)
    return out / np.maximum(np.bincount(c, minlength=n), 1)[:, None]


def full(p, classes):
    out = np.zeros((len(p), K)); out[:, classes] = p
    return out


def fit_predict(name, data, y, tr, te, seed, keep=False):
    """tr and te are clip numbers. Returns one row of chances per clip in te."""
    c, n = data['c'], len(y); a, b = np.isin(c, tr), np.isin(c, te)
    if name in NETWORKS:
        m = fit_network(name, data['x'][a], y[c[a]], seed); p = network_predict(m, data['x'][b])
    else:
        X = data['floor'] if name == FLOOR else data['measures']
        m = {LOGISTIC: make_pipeline(StandardScaler(), LogisticRegression(C=.05, class_weight='balanced', max_iter=3000)), FLOOR: make_pipeline(StandardScaler(), LogisticRegression(class_weight='balanced', max_iter=3000)),
             FOREST: RandomForestClassifier(400, min_samples_leaf=2, class_weight='balanced_subsample', n_jobs=1, random_state=seed),
             BOOST: HistGradientBoostingClassifier(max_iter=200, learning_rate=.08, max_leaf_nodes=8, l2_regularization=1, class_weight='balanced', random_state=seed)}[name].fit(X[a], y[c[a]])
        p = full(m.predict_proba(X[b]), m.classes_)
    out = per_clip(p, c[b], n)[te]
    return (out, m) if keep else out


def cross_validate(name, data, y, child, rows, pool, repeats=REPEATS, answers=None, by_child=True):
    t = y if answers is None else answers
    split = lambda r: StratifiedGroupKFold(5, shuffle=True, random_state=SEED + r).split(rows, y[rows], child[rows]) if by_child else StratifiedKFold(5, shuffle=True, random_state=SEED + r).split(rows, y[rows])
    jobs = [(r, rows[tr], rows[te]) for r in range(repeats) for tr, te in split(r)]
    P = np.zeros((repeats, len(y), K))
    for (r, _, te), p in zip(jobs, pool(joblib.delayed(fit_predict)(name, data, t, tr, te, SEED + r) for r, tr, te in jobs)):
        P[r, te] = p
    return P[:, rows]


def within(P, sets):
    """Chances limited to the moves of the clip's own group (the app knows which game is on)."""
    out = np.zeros_like(P)
    for g, cls in SETS.items():
        m = sets == g; out[..., m, :][..., cls] = 0  # no-op, keeps shapes clear
        q = np.zeros_like(P[..., m, :]); q[..., cls] = P[..., m, :][..., cls]; out[..., m, :] = q
    return out / np.maximum(out.sum(-1, keepdims=True), 1e-9)


def macro(y, call, w=None):
    w = np.ones(len(y)) if w is None else w
    return float(np.mean([w[(y == k) & (call == k)].sum() / w[y == k].sum() for k in np.unique(y) if w[y == k].sum() > 0]))


def child_draws(child, B=1000):
    names, idx = np.unique(child, return_inverse=True); rng = np.random.default_rng(SEED)
    return [np.bincount(rng.integers(0, len(names), len(names)), minlength=len(names))[idx].astype(float) for _ in range(B)]


def interval(v):
    return [float(a) for a in np.percentile(v, [2.5, 97.5])]


def scores(y, P, sets, W):
    P = P[None] if P.ndim == 2 else P; call = P.argmax(2); inside = within(P, sets).argmax(2)
    lo, hi = interval([np.mean([macro(y, c, w) for c in call]) for w in W[:300]]); ilo, ihi = interval([np.mean([macro(y, c, w) for c in inside]) for w in W[:300]])
    present = np.unique(y); Q = P[:, :, present] / P[:, :, present].sum(2, keepdims=True)
    return {'clips': int(len(y)), 'macro_accuracy': float(np.mean([macro(y, c) for c in call])), 'macro_accuracy_low': lo, 'macro_accuracy_high': hi,
            'macro_accuracy_within_group': float(np.mean([macro(y, c) for c in inside])), 'within_low': ilo, 'within_high': ihi, 'accuracy': float((call == y).mean()),
            'accuracy_within_group': float((inside == y).mean()), 'macro_f1': float(np.mean([f1_score(y, c, average='macro') for c in call])),
            'auroc': float(np.mean([roc_auc_score(y, q, multi_class='ovr', average='macro', labels=present) for q in Q])), 'log_loss': float(np.mean([log_loss(y, np.clip(q, 1e-4, 1), labels=present) for q in Q])),
            'by_activity': {ACTIVITIES[k]: float(np.mean([(c[y == k] == k).mean() for c in call])) for k in present},
            'by_activity_within_group': {ACTIVITIES[k]: float(np.mean([(c[y == k] == k).mean() for c in inside])) for k in present}}


def show(n, s):
    print(n, {k: round(s[k], 3) for k in ('macro_accuracy', 'macro_accuracy_within_group', 'accuracy', 'auroc', 'macro_f1', 'log_loss')}, flush=True)


def main(folder):
    d, x, clips = load(folder); y, child, sets = clips.y.to_numpy(), clips.child.to_numpy(), clips.group.to_numpy()
    data = {'x': x, 'c': d.c.to_numpy(), 'measures': measures(x), 'floor': np.c_[np.log(d.frames), d.people, d.person].astype(np.float32)}
    dev, locked = np.flatnonzero(clips.part == 'development'), np.flatnonzero(clips.part == 'locked_test')
    names = SIMPLEST_FIRST + [FLOOR]; out = {'models': names, 'development': {}, 'locked_test': {}, 'seconds': {}}
    out['split'] = {p: {'clips': int((clips.part == p).sum()), 'children': int(clips.child[clips.part == p].nunique()), 'people_followed': int(np.isin(data['c'], np.flatnonzero(clips.part == p)).sum()),
                        'by_group': clips[clips.part == p].groupby('group').child.nunique().to_dict()} for p in ('development', 'locked_test')}
    print(out['split'], data['measures'].shape, flush=True)
    W, P = child_draws(child[dev]), {}
    with joblib.Parallel(n_jobs=int(os.environ.get('JOBS', 4))) as pool:
        for n in names:
            t, saved = time.time(), folder / f"cv_{n.replace(' ', '_')}.npy"
            P[n] = np.load(saved) if saved.exists() else cross_validate(n, data, y, child, dev, pool); np.save(saved, P[n])
            out['development'][n] = scores(y[dev], P[n], sets[dev], W); out['seconds'][n] = round(time.time() - t); show(n, out['development'][n])
        b = {n: np.array([np.mean([macro(y[dev], c, w) for c in P[n].argmax(2)]) for w in W]) for n in names}
        best = max(SIMPLEST_FIRST, key=lambda n: out['development'][n]['macro_accuracy'])
        out['gap_to_best'] = {n: interval(b[best] - b[n]) for n in names}
        winner = next(n for n in SIMPLEST_FIRST if out['gap_to_best'][n][0] <= 0); out['highest'], out['winner'] = best, winner
        print('highest', best, '| winner', winner, out['gap_to_best'], flush=True)
        fits = dict(zip(names, pool(joblib.delayed(fit_predict)(n, data, y, dev, locked, SEED, True) for n in names)))
        T, WL = {n: fits[n][0] for n in names}, child_draws(child[locked])
        for n in names:
            out['locked_test'][n] = scores(y[locked], T[n], sets[locked], WL); show('LOCKED ' + n, out['locked_test'][n])
        bl = {n: np.array([macro(y[locked], T[n].argmax(1), w) for w in WL]) for n in names}
        out['locked_winner_minus'] = {n: interval(bl[winner] - bl[n]) for n in names}
        # checks with the winner on the development children
        out['checks'] = {}
        for g in SETS:
            k = sets[dev] == g; out['checks'][f'{g} group'] = {'children': int(len(set(child[dev][k]))), **scores(y[dev][k], P[winner][:, k], sets[dev][k], child_draws(child[dev][k]))}
        for mark, label in (('y', 'Clips marked y'), ('n', 'Clips marked n'), ('i', 'Clips marked i')):
            k = (clips.mark[dev] == mark).to_numpy(); out['checks'][label] = {'children': int(len(set(child[dev][k]))), **scores(y[dev][k], P[winner][:, k], sets[dev][k], child_draws(child[dev][k]))}
        first = {**data, 'x': x[d.person == 0], 'c': data['c'][d.person == 0], 'measures': data['measures'][d.person == 0], 'floor': data['floor'][d.person == 0]}
        out['checks']['Only the person seen longest in each clip'] = {'children': int(len(set(child[dev]))), **scores(y[dev], cross_validate(winner, first, y, child, dev, pool, 1), sets[dev], W)}
        out['checks']['Clips split at random, so the same children are in training and test (inflated on purpose)'] = {'children': int(len(set(child[dev]))), **scores(y[dev], cross_validate(winner, data, y, child, dev, pool, 1, by_child=False), sets[dev], W)}
        rng, fake = np.random.default_rng(SEED), []
        for _ in range(9):
            ys = y.copy()
            for c in np.unique(child[dev]):
                k = dev[child[dev] == c]; ys[k] = rng.permutation(ys[k])
            fake.append(macro(ys[dev], cross_validate(winner, data, y, child, dev, pool, 1, answers=ys)[0].argmax(1)))
        out['shuffled_labels'] = {'runs': 9, 'mean': float(np.mean(fake)), 'max': float(np.max(fake)), 'p': float((1 + sum(f >= out['development'][winner]['macro_accuracy'] for f in fake)) / 10)}
        for k_, v in out['checks'].items():
            show(k_, v)
    json.dump(out, open(folder / 'results.json', 'w'), indent=1)
    np.savez(folder / 'predictions.npz', dev=dev, locked=locked, **{f'dev_{n}': P[n].mean(0) for n in names}, **{f'locked_{n}': T[n] for n in names})
    clips.to_csv(folder / 'clips.csv', index=False)
    joblib.dump({n: (fits[n][1] if n not in NETWORKS else {'weights': fits[n][1][0].state_dict(), 'mean': fits[n][1][1], 'sd': fits[n][1][2]}) for n in names}, folder / 'models.joblib', compress=3)
    print('finished', out['shuffled_labels'], flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
