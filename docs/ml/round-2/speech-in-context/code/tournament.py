"""Speech sounds, second round: the same question (was this sound said wrongly?) with models that see the whole sentence.

Round one judged every sound on its own. Here each model also sees the neighbouring sounds, the word and the sentence,
and what the public recogniser heard instead of the expected sound."""
import json
import os
import sys
import time
from pathlib import Path

for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[k] = '1'  # one thread per model, so that a rerun gives the same numbers

import joblib
import numpy as np
import pandas as pd
import torch
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.compose import ColumnTransformer
from torch import nn

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tab import best_cut, boot_auc, boot_macro, honest_calls, interval, scores

SEED, REPEATS = 2026, 3
OLD, LOGIT, FOREST, BOOST, GRU, TRANS, FUSION, BLEND, FLOOR = ('Round-one winner (each sound alone)', 'Logistic regression', 'Extra trees', 'Gradient boosting', 'Sequence network (GRU)',
                                                               'Sentence transformer', 'Sentence transformer with speech models', 'Blend of boosting and transformer', 'Sound name only')
SIMPLEST_FIRST = [OLD, LOGIT, FOREST, BOOST, GRU, TRANS, FUSION, BLEND]
TABLE, SEQUENCE = (LOGIT, FOREST, BOOST), (GRU, TRANS, FUSION)


def load(folder):
    d = pd.read_pickle(folder / 'sounds.pkl'); names = sorted(d.sound.unique())
    d['s'] = d.sound.map({n: i for i, n in enumerate(names)})
    A = {k: np.load(folder / f'{k}.npy', mmap_mode='r') for k in ('recogniser', 'heard', 'last', 'wavlm')}
    return d, {k: np.asarray(v, dtype=np.float32) for k, v in A.items()}, names


def context_table(d, A, word_only=False):
    """One row per sound: its own measures, its neighbours', and the range in its word and sentence. Nothing here uses the answers."""
    R = pd.DataFrame(A['recogniser'], columns=[f'r{i}' for i in range(9)])
    H = A['heard']; own = np.take_along_axis(H[:, 1:40], d.s.to_numpy()[:, None], 1)[:, 0]
    rest = H[:, 1:40].copy(); rest[np.arange(len(H)), d.s.to_numpy()] = -1e9
    F = R.copy(); F['sound'] = d.s.to_numpy(); F['place'] = d.place.to_numpy(); F['sounds_in_word'] = d.sounds_in_word.to_numpy(); F['length'] = (d.end - d.start).to_numpy()
    F['heard_instead'] = rest.argmax(1); F['heard_margin'] = own - rest.max(1); F['silence'] = H[:, 0]
    for i in range(40):
        F[f'h{i}'] = H[:, i]
    base = F[[f'r{i}' for i in range(9)] + ['heard_margin', 'length']]
    rec, word = d.recording.to_numpy(), (d.recording.astype(str) + '_' + d.word_number.astype(str)).to_numpy()
    group = word if word_only else rec
    for shift, name in ((1, 'before'), (-1, 'after'), (2, 'two_before'), (-2, 'two_after')):
        t = base.groupby(group).shift(shift); t.columns = [f'{name}_{c}' for c in t.columns]; F = pd.concat([F, t], axis=1)
        if abs(shift) == 1:
            F[f'{name}_sound'] = pd.Series(d.s.to_numpy()).groupby(group).shift(shift).fillna(39).to_numpy()
    for level, k in (('word', word),) + (() if word_only else (('sentence', rec),)):
        g = base.groupby(k)
        for st in ('mean', 'min', 'std'):
            t = g.transform(st); t.columns = [f'{level}_{st}_{c}' for c in t.columns]; F = pd.concat([F, t], axis=1)
    if not word_only:
        F['sounds_in_sentence'] = base.groupby(rec).r0.transform('size')
    return F


def table_model(name, cols, seed):
    cat = [i for i, c in enumerate(cols) if c.endswith('sound') or c == 'heard_instead']
    if name == BOOST:
        return HistGradientBoostingClassifier(max_iter=400, learning_rate=.05, max_leaf_nodes=15, l2_regularization=1, categorical_features=cat, random_state=seed)
    num = [i for i in range(len(cols)) if i not in cat]
    prep = ColumnTransformer([('n', make_pipeline(StandardScaler(), SimpleImputer(strategy='constant', fill_value=0, add_indicator=True)), num), ('c', OneHotEncoder(handle_unknown='ignore', sparse_output=False), cat)])
    if name == LOGIT:
        return make_pipeline(prep, LogisticRegression(C=.1, max_iter=2000))
    return make_pipeline(prep, ExtraTreesClassifier(300, min_samples_leaf=5, max_features=.2, n_jobs=1, random_state=seed))


class Tagger(nn.Module):
    """Reads all the sounds of one sentence in order and gives every sound a chance of being wrong."""

    def __init__(self, small, big, kind, width=96):
        super().__init__()
        self.name, self.small = nn.Embedding(40, 24), nn.Linear(small, width - 24)
        self.big = nn.ModuleList([nn.Sequential(nn.Dropout(.3), nn.Linear(b, width), nn.GELU()) for b in big])
        self.kind = kind
        if kind == 'gru':
            self.body, out = nn.GRU(width, width // 2, 2, batch_first=True, bidirectional=True, dropout=.2), width
        else:
            self.where = nn.Parameter(torch.zeros(64, width)); out = width
            self.body = nn.TransformerEncoder(nn.TransformerEncoderLayer(width, 4, 2 * width, .2, batch_first=True, norm_first=True), 3, enable_nested_tensor=False)
        self.out = nn.Sequential(nn.LayerNorm(out), nn.Dropout(.2), nn.Linear(out, 1))

    def forward(self, s, x, big, pad):
        h = torch.cat([self.name(s), self.small(x)], 2)
        for layer, b in zip(self.big, big):
            h = h + layer(b)
        if self.kind == 'gru':
            h = self.body(h)[0]
        else:
            h = self.body(h + self.where[:h.shape[1]], src_key_padding_mask=pad)
        return self.out(h)[..., 0]


def sentences(d, rows):
    """Row numbers of each sentence, in the order the sounds were said (rows: the sounds to use)."""
    return [g for _, g in pd.Series(rows).groupby(d.recording.to_numpy()[rows], sort=False).groups.items()]


def pack(idx, rows, s, small, big, y=None):
    n, L = len(idx), max(len(i) for i in idx)
    S, X, P = torch.zeros(n, L, dtype=torch.long), torch.zeros(n, L, small.shape[1]), torch.ones(n, L, dtype=torch.bool)
    B, Y = [torch.zeros(n, L, b.shape[1]) for b in big], torch.zeros(n, L)
    for k, i in enumerate(idx):
        r = rows[np.asarray(i)]; m = len(r)
        S[k, :m], X[k, :m], P[k, :m] = torch.tensor(s[r]), torch.tensor(small[r]), False
        for b, src in zip(B, big):
            b[k, :m] = torch.tensor(src[r])
        if y is not None:
            Y[k, :m] = torch.tensor(y[r], dtype=torch.float32)
    return S, X, B, P, Y


def fit_sequence(name, d, A, small, rows, y, seed, epochs=14, members=2):
    torch.set_num_threads(1)
    big = [A['last'], A['wavlm']] if name == FUSION else []
    stats = [(small[rows].mean(0), small[rows].std(0) + 1e-6)] + [(b[rows].mean(0), b[rows].std(0) + 1e-6) for b in big]
    sm, bg = (small - stats[0][0]) / stats[0][1], [(b - m) / v for b, (m, v) in zip(big, stats[1:])]
    idx = sentences(d, rows); S, X, B, P, Y = pack(idx, rows, d.s.to_numpy(), sm, bg, y); nets = []
    for k in range(members):
        torch.manual_seed(seed * 10 + k)
        net = Tagger(small.shape[1], [b.shape[1] for b in big], 'gru' if name == GRU else 'transformer'); steps = epochs * (len(idx) // 32)
        opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=.05); plan = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=steps + 1)
        net.train()
        for _ in range(epochs):
            for i in torch.randperm(len(idx)).split(32)[:len(idx) // 32]:
                opt.zero_grad(); loss = nn.functional.binary_cross_entropy_with_logits(net(S[i], X[i], [b[i] for b in B], P[i])[~P[i]], Y[i][~P[i]])
                loss.backward(); nn.utils.clip_grad_norm_(net.parameters(), 1); opt.step(); plan.step()
        nets.append(net.eval())
    return nets, stats


def predict_sequence(name, model, d, A, small, rows):
    nets, stats = model; big = [A['last'], A['wavlm']] if name == FUSION else []
    sm, bg = (small - stats[0][0]) / stats[0][1], [(b - m) / v for b, (m, v) in zip(big, stats[1:])]
    idx = sentences(d, rows); out = np.zeros(len(rows))
    with torch.no_grad():
        for a in range(0, len(idx), 256):
            part = idx[a:a + 256]; S, X, B, P, _ = pack(part, rows, d.s.to_numpy(), sm, bg)
            p = np.mean([torch.sigmoid(n(S, X, B, P)).numpy() for n in nets], 0)
            for k, i in enumerate(part):
                out[np.asarray(i)] = p[k, :len(i)]
    return out


def round_one():
    import importlib.util
    spec = importlib.util.spec_from_file_location('round_one', os.environ.get('ROUND_ONE', '/tmp/w/so/tournament.py'))
    module = importlib.util.module_from_spec(spec); sys.modules['round_one'] = module; spec.loader.exec_module(module)
    return module


def fit_predict(name, d, A, F, tr, te, y, seed, keep=False):
    """Fit on the sounds in rows tr and give the chance of 'wrong' for the sounds in rows te."""
    if name == OLD:
        one = round_one()  # the first round's code, unchanged
        m = one.fit(one.MATCH, A['recogniser'][tr], d.s.to_numpy()[tr], y[tr], d.speaker.to_numpy()[tr], seed)
        p = one.predict(one.MATCH, m, A['recogniser'][te], d.s.to_numpy()[te])
    elif name == FLOOR:
        m = LogisticRegression(C=1, max_iter=500).fit(np.eye(39)[d.s.to_numpy()[tr]], y[tr]); p = m.predict_proba(np.eye(39)[d.s.to_numpy()[te]])[:, 1]
    elif name in TABLE:
        cols = list(F.columns); m = table_model(name, cols, seed).fit(F.to_numpy()[tr], y[tr]); p = m.predict_proba(F.to_numpy()[te])[:, 1]
    elif name in SEQUENCE:
        small = np.c_[A['recogniser'], A['heard'], (d.place / d.sounds_in_word).to_numpy(), (d.place == 0).to_numpy(), np.log(d.end - d.start + .01).to_numpy()].astype(np.float32)
        m = fit_sequence(name, d, A, small, tr, y, seed); p = predict_sequence(name, m, d, A, small, te)
    return (p, m) if keep else p


def cross_validate(name, d, A, F, dev, y, pool, repeats=REPEATS, answers=None):
    yd = y if answers is None else answers
    jobs = [(r, tr, te) for r in range(repeats) for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=SEED + r).split(dev, y[dev], d.speaker.to_numpy()[dev])]
    P, fold = np.zeros((repeats, len(dev))), np.zeros((repeats, len(dev)), dtype=int)
    for k, ((r, _, te), p) in enumerate(zip(jobs, pool(joblib.delayed(fit_predict)(name, d, A, F, dev[tr], dev[te], yd, SEED + r) for r, tr, te in jobs))):
        P[r, te], fold[r, te] = p, k
    return P, fold


def speaker_draws(speaker, B=300):
    names, idx = np.unique(speaker, return_inverse=True); rng = np.random.default_rng(SEED)
    return np.stack([np.bincount(rng.integers(0, len(names), len(names)), minlength=len(names))[idx] for _ in range(B)]).astype(np.float32)


def main(folder, out_folder, jobs):
    d, A, names = load(folder); F = context_table(d, A); y = d.wrong.to_numpy()
    round_one()  # so that the first round's fitted model can be passed back from a worker
    dev, locked = np.flatnonzero(d.part == 'train'), np.flatnonzero(d.part == 'test')
    child = d.child.to_numpy().astype(bool); out = {'models': SIMPLEST_FIRST + [FLOOR], 'development': {}, 'locked_test': {}, 'cut': {}, 'seconds': {}, 'measures_per_sound': F.shape[1]}
    W = speaker_draws(d.speaker.to_numpy()[dev]); P, Fo, C, T = {}, {}, {}, {}
    with joblib.Parallel(n_jobs=jobs) as pool:
        for n in out['models']:
            t, saved = time.time(), out_folder / f"cv_{n.split(' (')[0].replace(' ', '_')}.npz"
            if saved.exists():
                P[n], Fo[n] = np.load(saved)['P'], np.load(saved)['F']
            elif n == BLEND:
                P[n], Fo[n] = (P[BOOST] + P[FUSION]) / 2, Fo[BOOST]
            else:
                P[n], Fo[n] = cross_validate(n, d, A, F, dev, y, pool)
            np.savez(saved, P=P[n], F=Fo[n]); C[n] = honest_calls(y[dev], P[n], Fo[n]); out['seconds'][n] = round(time.time() - t)
            out['development'][n] = {'all': scores(y[dev], P[n], C[n], W), 'children': scores(y[dev][child[dev]], P[n][:, child[dev]], C[n][:, child[dev]], W[:, child[dev]])}
            print(n, out['seconds'][n], 's', {g: {k: round(v[k], 3) for k in ('macro_accuracy', 'auroc', 'macro_f1')} for g, v in out['development'][n].items()}, flush=True)
            json.dump(out, open(out_folder / 'partial.json', 'w'), indent=1)
        b = {n: boot_macro(y[dev], C[n], W) for n in out['models']}
        best = max(SIMPLEST_FIRST, key=lambda n: out['development'][n]['all']['macro_accuracy'])
        out['gap_to_best'] = {n: interval(b[best] - b[n]) for n in out['models']}
        winner = next(n for n in SIMPLEST_FIRST if out['gap_to_best'][n][0] <= 0); out['highest'], out['winner'] = best, winner
        print('highest', best, '| winner', winner, out['gap_to_best'], flush=True)
        # every model fitted once on all development speakers, then the locked speakers
        single = [n for n in out['models'] if n != BLEND]
        fits = dict(zip(single, pool(joblib.delayed(fit_predict)(n, d, A, F, dev, locked, y, SEED, True) for n in single)))
        T = {n: fits[n][0] for n in single}; T[BLEND] = (T[BOOST] + T[FUSION]) / 2
        WL = speaker_draws(d.speaker.to_numpy()[locked]); cl = child[locked]
        for n in out['models']:
            out['cut'][n] = best_cut(np.tile(y[dev], REPEATS), P[n].ravel()); c = (T[n] >= out['cut'][n]).astype(int)
            out['locked_test'][n] = {'all': scores(y[locked], T[n], c, WL), 'children': scores(y[locked][cl], T[n][cl], c[cl], WL[:, cl])}
            print('LOCKED', n, {g: {k: round(v[k], 3) for k in ('macro_accuracy', 'auroc', 'macro_f1')} for g, v in out['locked_test'][n].items()}, flush=True)
        bl = {n: boot_macro(y[locked], (T[n] >= out['cut'][n]).astype(int), WL) for n in out['models']}
        out['locked_winner_minus'] = {n: interval(bl[winner] - bl[n]) for n in out['models']}
        c = (T[winner] >= out['cut'][winner]).astype(int); out['checks'] = {}
        groups = {'Children aged 6 to 9': d.age < 10, 'Children aged 10 to 15': (d.age >= 10) & (d.age < 16), 'Adults': d.age >= 16, 'Girls under 16': (d.age < 16) & (d.sex == 'f'), 'Boys under 16': (d.age < 16) & (d.sex == 'm')}
        for g, m in groups.items():
            k = m.to_numpy()[locked]; out['checks'][g] = {'speakers': int(d.speaker[locked][k].nunique()), **scores(y[locked][k], T[winner][k], c[k], WL[:, k])}
        # what the app's single-word recordings allow: context from the word only (gradient boosting), cross-validated
        Fw = context_table(d, A, word_only=True); Pw, Fw_ = cross_validate(BOOST, d, A, Fw, dev, y, pool, 1); Cw = honest_calls(y[dev], Pw, Fw_)
        out['checks']['Gradient boosting that sees only the word (development)'] = {'speakers': 125, **scores(y[dev], Pw, Cw, W)}
        out['checks']['The same, children only (development)'] = {'speakers': int(d.speaker[dev][child[dev]].nunique()), **scores(y[dev][child[dev]], Pw[:, child[dev]], Cw[:, child[dev]], W[:, child[dev]])}
        # children have more wrong sounds than adults, so a cut-off of their own may suit them better: chosen from development children only
        kd = child[dev]
        for n in dict.fromkeys([winner, OLD]):
            Ck = honest_calls(y[dev][kd], P[n][:, kd], Fo[n][:, kd]); cut = best_cut(np.tile(y[dev][kd], REPEATS), P[n][:, kd].ravel())
            out['checks'][f"Children with their own cut-off, {n} (development)"] = {'speakers': int(d.speaker[dev][kd].nunique()), **scores(y[dev][kd], P[n][:, kd], Ck, W[:, kd])}
            out['checks'][f"Children with their own cut-off, {n} (locked)"] = {'speakers': int(d.speaker[locked][cl].nunique()), 'cut': float(cut), **scores(y[locked][cl], T[n][cl], (T[n][cl] >= cut).astype(int), WL[:, cl])}
        # better than luck: answers shuffled among the same sound
        rng, fake = np.random.default_rng(SEED), []
        base = BOOST if winner == BLEND else winner
        for _ in range(9):
            ys = y.copy()
            for s_ in range(39):
                k = dev[d.s.to_numpy()[dev] == s_]; ys[k] = rng.permutation(ys[k])
            p, f = cross_validate(base, d, A, F, dev, y, pool, 1, answers=ys); fake.append(float(scores(ys[dev], p, honest_calls(ys[dev], p, f), W[:2])['macro_accuracy']))
        out['shuffled_labels'] = {'model': base, 'runs': 9, 'mean': float(np.mean(fake)), 'max': float(np.max(fake)), 'p': float((1 + sum(f >= out['development'][base]['all']['macro_accuracy'] for f in fake)) / 10)}
    json.dump(out, open(out_folder / 'results.json', 'w'), indent=1)
    frame = d[['part', 'recording', 'speaker', 'age', 'sex', 'word', 'place', 'sound', 'wrong', 'start', 'end']].copy()
    for n in out['models']:
        frame[n] = 0.; frame.loc[dev, n] = P[n].mean(0); frame.loc[locked, n] = T[n]
    frame.to_pickle(out_folder / 'predictions.pkl')
    joblib.dump({n: fits[n][1] for n in single if n != OLD}, out_folder / 'models.joblib', compress=3)
    print('finished', out['shuffled_labels'], flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 4)
