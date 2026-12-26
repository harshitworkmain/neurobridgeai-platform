"""Story tournament: choose a winner on 330 children, then score every model once on 83 locked children."""
import json
import sys
import time
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import torch
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from torch import nn

from features import ELEMENTS

warnings.filterwarnings('ignore')
SEED, REPEATS, BERT_REPEATS, FLOOR = 2026, 5, 3, .002
BERT, BERT_NAME = 'BERT (fine-tuned)', 'google-bert/bert-base-uncased'
SIMPLEST_FIRST = ['Logistic regression', 'Word counts', 'Random forest', 'Gradient boosting', 'Sentence embeddings', BERT, 'Small language model']
LENGTH = 'Story length only'
CUT = np.array([1 if e == 'Sett' else 2 for e in ELEMENTS])  # "clearly there" for the AUROC


def spread(model, X):
    """Chances for all four scores, also when a score never occurs in the training stories."""
    P = np.full((len(X) if hasattr(X, '__len__') else X.shape[0], 4), 0.)
    P[:, model.classes_] = model.predict_proba(X)
    P = np.maximum(P, FLOOR)
    return P / P.sum(1, keepdims=True)


def neg_log_loss(model, X, y):
    return np.log(spread(model, X)[np.arange(len(y)), y]).mean()


def build(name, seed=SEED):
    logistic = LogisticRegression(max_iter=2000)
    C = {'logisticregression__C': [.003, .01, .03, .1, .3, 1]}
    model, grid = {
        'Logistic regression': (make_pipeline(StandardScaler(), logistic), C),
        LENGTH: (make_pipeline(StandardScaler(), logistic), C),
        'Word counts': (make_pipeline(TfidfVectorizer(ngram_range=(1, 2), min_df=3, sublinear_tf=True), logistic), {'logisticregression__C': [.1, .3, 1, 3, 10, 30]}),
        'Random forest': (RandomForestClassifier(200, random_state=seed), {'min_samples_leaf': [3, 8, 15], 'max_features': [3, 7]}),
        'Gradient boosting': (GradientBoostingClassifier(subsample=.7, learning_rate=.05, min_samples_leaf=5, random_state=seed), {'n_estimators': [30, 80], 'max_depth': [1, 2]}),
        'Sentence embeddings': (logistic, {'C': [.1, .3, 1, 3, 10, 30]}),
        'Small language model': (make_pipeline(StandardScaler(), logistic), C),
    }[name]
    return GridSearchCV(model, grid, scoring=neg_log_loss, cv=StratifiedKFold(4, shuffle=True, random_state=seed))


class Scorer(nn.Module):
    """BERT with one small layer per part of the story. The lower half stays as downloaded."""

    def __init__(self):
        super().__init__()
        from transformers import AutoModel
        self.body = AutoModel.from_pretrained(BERT_NAME, dtype=torch.float32)
        for p in [*self.body.embeddings.parameters(), *self.body.encoder.layer[:6].parameters()]:
            p.requires_grad = False
        self.drop, self.heads = nn.Dropout(.1), nn.Linear(768, 4 * len(ELEMENTS))

    def forward(self, batch):
        h, real = self.body(**batch).last_hidden_state, batch['attention_mask'][..., None]
        return self.heads(self.drop((h * real).sum(1) / real.sum(1))).float().view(-1, len(ELEMENTS), 4)


def batches(stories, size, rng=None):
    from transformers import AutoTokenizer
    tok = AutoTokenizer.from_pretrained(BERT_NAME)
    ids = tok(list(stories), truncation=True, max_length=384).input_ids
    order = np.argsort([len(i) + (rng.normal(0, 25) if rng else 0) for i in ids])
    groups = [order[i:i + size] for i in range(0, len(order), size)]
    for g in rng.permutation(len(groups)) if rng else range(len(groups)):
        yield groups[g], dict(tok.pad({'input_ids': [ids[i] for i in groups[g]]}, return_tensors='pt'))


def fit_bert(stories, Y, seed, epochs=8):
    torch.manual_seed(seed)
    rng, net, Y = np.random.default_rng(seed), Scorer().train(), torch.tensor(Y)
    opt = torch.optim.AdamW([{'params': [p for p in net.body.parameters() if p.requires_grad], 'lr': 5e-5}, {'params': net.heads.parameters(), 'lr': 1e-3}], weight_decay=.01)
    steps = epochs * -(-len(stories) // 8)
    plan = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, (s + 1) / (.1 * steps)) * (1 - s / steps))
    for _ in range(epochs):
        for i, b in batches(stories, 8, rng):
            with torch.autocast('cpu', torch.bfloat16):
                out = net(b)
            opt.zero_grad(); nn.functional.cross_entropy(out.reshape(-1, 4), Y[i].reshape(-1)).backward()
            nn.utils.clip_grad_norm_(net.parameters(), 1); opt.step(); plan.step()
    return net.eval()


def bert_predict(net, stories):
    P = np.zeros((len(stories), len(ELEMENTS), 4))
    with torch.no_grad(), torch.autocast('cpu', torch.bfloat16):
        for i, b in batches(stories, 16):
            P[i] = torch.softmax(net(b), -1).numpy()
    P = np.maximum(P, FLOOR)
    return P / P.sum(-1, keepdims=True)


def one_fold(name, X, Y, tr, te, seed):
    """X holds one input block per part of the story."""
    return np.stack([spread(build(name, seed).fit(X[k][tr], Y[tr, k]), X[k][te]) for k in range(Y.shape[1])], 1)


def splits(Y, seed):
    total = pd.qcut(pd.Series(Y.sum(1)).rank(method='first'), 5, labels=False)
    return StratifiedKFold(5, shuffle=True, random_state=seed).split(total, total)


def cross_validate(name, X, Y, pool, repeats=REPEATS):
    P = np.zeros((repeats, *Y.shape, 4))
    jobs = [(r, tr, te) for r in range(repeats) for tr, te in splits(Y, SEED + r)]
    for (r, _, te), p in zip(jobs, pool(joblib.delayed(one_fold)(name, X, Y, tr, te, SEED + r) for r, tr, te in jobs)):
        P[r, te] = p
    return P


def bert_fold(stories, Y, tr, te, seed, saved):
    torch.set_num_threads(2)
    if not saved.exists():
        t = time.time(); np.save(saved, bert_predict(fit_bert(stories[tr], Y[tr], seed), stories[te])); print(saved.name, round(time.time() - t), 's', flush=True)
    return np.load(saved)


def cross_validate_bert(stories, Y, folder):
    P = np.zeros((BERT_REPEATS, *Y.shape, 4))
    jobs = [(r, k, tr, te) for r in range(BERT_REPEATS) for k, (tr, te) in enumerate(splits(Y, SEED + r))]
    for (r, _, _, te), p in zip(jobs, joblib.Parallel(n_jobs=2)(joblib.delayed(bert_fold)(stories, Y, tr, te, SEED + 10 * r + k, folder / f'bert_{r}_{k}.npy') for r, k, tr, te in jobs)):
        P[r, te] = p
    return P


def final_score(P):
    return np.floor(P @ np.arange(4) + .5).astype(int)


def kappa(a, b, w=None):
    """Quadratic weighted kappa for each part of the story (columns), with optional child weights."""
    w = np.ones(len(a)) if w is None else w
    out = []
    for k in range(a.shape[1]):
        x, y = a[:, k], b[:, k]
        expected = (w @ x ** 2 + w @ y ** 2) / w.sum() - 2 * (w @ x) * (w @ y) / w.sum() ** 2
        out.append(1 - (w @ (x - y) ** 2 / w.sum()) / expected if expected > 0 else 0.)
    return np.array(out)


def mean_kappa(Y, P, w=None):
    return float(np.mean([kappa(Y, s, w).mean() for s in final_score(P)]))


def weights(n, draws=1000):
    rng = np.random.default_rng(SEED)
    return [np.bincount(rng.integers(0, n, n), minlength=n).astype(float) for _ in range(draws)]


def interval(values):
    return [float(v) for v in np.percentile(values, [2.5, 97.5])]


def scores(Y, P):
    low, high = interval([mean_kappa(Y, P, w) for w in weights(len(Y))])
    S = final_score(P)
    auc = [np.mean([roc_auc_score(Y[:, k] >= c, p[:, k, c:].sum(-1)) for p in P]) for k, c in enumerate(CUT)]
    chance = np.take_along_axis(P, np.broadcast_to(Y[None, ..., None], (*P.shape[:-1], 1)), -1)
    return {'kappa': mean_kappa(Y, P), 'kappa_low': low, 'kappa_high': high, 'auroc': float(np.mean(auc)), 'log_loss': float(-np.log(chance).mean()),
            'exact': float((S == Y).mean()), 'within_one': float((abs(S - Y) <= 1).mean()),
            'kappa_by_part': dict(zip(ELEMENTS, np.mean([kappa(Y, s) for s in S], 0).tolist())), 'auroc_by_part': dict(zip(ELEMENTS, map(float, auc)))}


def show(name, s):
    print(name, {k: round(v, 3) for k, v in s.items() if not isinstance(v, dict)}, [round(v, 2) for v in s['kappa_by_part'].values()], flush=True)


def load(folder):
    a, m, n = pd.read_pickle(folder / 'stories.pkl'), pd.read_csv(folder / 'measures.csv').drop(columns='ID').to_numpy(), len(ELEMENTS)
    guided, story = np.load(folder / 'guided.npy').astype(float), a.story.to_numpy()
    X = {'Logistic regression': [m] * n, 'Random forest': [m] * n, 'Gradient boosting': [m] * n, LENGTH: [m[:, :1]] * n, 'Word counts': [story] * n,
         'Sentence embeddings': [np.load(folder / 'embeddings.npy').astype(float) * 10] * n, 'Small language model': [guided[:, k] for k in range(n)]}
    has_expert = a.expert_Char.notna().to_numpy()
    others = np.flatnonzero(~has_expert)
    dev, extra = train_test_split(others, test_size=33, random_state=SEED)
    return a, X, a[list(ELEMENTS)].to_numpy(), np.sort(dev), np.sort(np.concatenate([np.flatnonzero(has_expert), extra]))


def main(folder):
    a, X, Y, dev, locked = load(folder)
    story, y, z = a.story.to_numpy(), Y[dev], Y[locked]
    at = lambda name, rows: [x[rows] for x in X[name]]
    out = {k: {} for k in ('development', 'locked_test', 'seconds', 'gap_to_best', 'checks')}
    preds, tests, names = {}, {}, SIMPLEST_FIRST + [LENGTH]
    with joblib.Parallel(n_jobs=4) as pool:
        for name in sorted(names, key=lambda n: n == BERT):
            t, saved = time.time(), folder / f'cv_{name.split(" (")[0].replace(" ", "_")}.npy'
            if not saved.exists():
                np.save(saved, cross_validate_bert(story[dev], y, folder) if name == BERT else cross_validate(name, at(name, dev), y, pool))
            preds[name] = np.load(saved)
            out['development'][name], out['seconds'][name] = scores(y, preds[name]), time.time() - t
            show(f'{name} {time.time() - t:.0f}s', out['development'][name])
        best = max(SIMPLEST_FIRST, key=lambda n: out['development'][n]['kappa'])
        draws = weights(len(y))
        boot = {n: np.array([mean_kappa(y, preds[n], w) for w in draws]) for n in names}
        out['gap_to_best'] = {n: interval(boot[best] - boot[n]) for n in names}
        winner = next(n for n in SIMPLEST_FIRST if n == best or out['gap_to_best'][n][0] <= 0)
        out |= {'highest_score': best, 'winner': winner, 'winner_minus_length': interval(boot[winner] - boot[LENGTH])}
        print('highest', best, '| winner', winner, out['gap_to_best'], out['winner_minus_length'], flush=True)

        for name in names:
            saved = folder / f'locked_{names.index(name)}.npy'
            if not saved.exists():
                np.save(saved, bert_predict(fit_bert(story[dev], y, SEED), story[locked]) if name == BERT else one_fold(name, X[name], Y, dev, locked, SEED))
            tests[name] = np.load(saved)
            out['locked_test'][name] = scores(z, tests[name][None]); show('LOCKED ' + name, out['locked_test'][name])

        both = a.expert_Char.notna().to_numpy()[locked]
        first, expert, w50 = z[both], a[['expert_' + e for e in ELEMENTS]].to_numpy()[locked][both].astype(int), weights(50)
        pair = lambda p, q: {'kappa': float(kappa(p, q).mean()), 'interval': interval([kappa(p, q, w).mean() for w in w50]), 'by_part': dict(zip(ELEMENTS, kappa(p, q).tolist())), 'exact': float((p == q).mean()), 'within_one': float((abs(p - q) <= 1).mean())}
        out['expert_50'] = {'first rater vs expert': pair(first, expert)}
        for n in names:
            s = final_score(tests[n][both])
            out['expert_50'][n] = {'vs first rater': pair(first, s), 'vs expert': pair(expert, s), 'model minus human': interval([kappa(first, s, w).mean() - kappa(first, expert, w).mean() for w in w50])}
        print(json.dumps(out['expert_50'].get(winner)), out['expert_50']['first rater vs expert'], flush=True)

        coh = a.loc[:, 'DESPC':'RDL2'].astype(float).to_numpy()
        for name in ('Logistic regression', 'Gradient boosting'):
            saved = folder / f'coh_{name[0]}.npy'
            if not saved.exists():
                np.save(saved, cross_validate(name, [coh[dev]] * len(ELEMENTS), y, pool, 3))
            out['checks'][f'Coh-Metrix measures, {name.lower()}'] = scores(y, np.load(saved))
        raw = np.exp(np.load(folder / 'guided.npy').astype(float))[dev]
        out['checks']['Small language model without adjustment'] = scores(y, np.maximum(raw / raw.sum(-1, keepdims=True), FLOOR)[None])
        words = a.story.str.split().str.len().to_numpy()[dev]
        for label, keep in (('Shorter half of stories', words <= np.median(words)), ('Longer half of stories', words > np.median(words))):
            out['checks'][f'{label}, winner'] = scores(y[keep], preds[winner][:, keep])
        for k, v in out['checks'].items():
            show(k, v)
        np.savez(folder / 'predictions.npz', dev=dev, locked=locked, **{'dev_' + n: p for n, p in preds.items()}, **{'locked_' + n: p for n, p in tests.items()})
        json.dump(out, open(folder / 'results.json', 'w'), indent=1)

        if winner != BERT:
            rng, real, shuffled = np.random.default_rng(SEED), mean_kappa(y, preds[winner][:1]), []
            for _ in range(99 if out['seconds'][winner] < 300 else 19):
                shuffled.append(mean_kappa(y_ := y[rng.permutation(len(y))], cross_validate(winner, at(winner, dev), y_, pool, 1)))
            out['permutation'] = {'kappa_one_repeat': real, 'shuffles': len(shuffled), 'p': (1 + sum(v >= real for v in shuffled)) / (1 + len(shuffled)), 'shuffled_mean': float(np.mean(shuffled)), 'shuffled_max': float(max(shuffled))}
    json.dump(out, open(folder / 'results.json', 'w'), indent=1)
    print('finished', out.get('permutation'), flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
