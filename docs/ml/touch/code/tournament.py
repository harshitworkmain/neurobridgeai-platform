"""Touch tournament: choose a winner on 66 children, then score every model once on 23 locked children."""
import json
import sys
import time
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, log_loss, roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

warnings.filterwarnings('ignore')
SIMPLEST_FIRST = ['Linear model', 'Support vector machine', 'Random forest', 'Gradient boosting', 'Small neural network']
AGES, REPEATS, SEED = np.array([3, 4, 5]), 10, 2026
DEVICES = ('Smartphone', 'Tablet')


class AverageDevices(BaseEstimator, TransformerMixin):
    """Scale each measure within each device using the training children, then average the devices a child used."""

    def fit(self, X, y=None):
        self.mean_, self.sd_ = X.mean(), X.std().replace(0, 1)
        return self

    def transform(self, X):
        z = (X - self.mean_) / self.sd_
        return z.T.groupby(level=1, sort=False).mean().T.fillna(0).to_numpy()


GRIDS = {
    'Linear model': (LogisticRegression(max_iter=3000), {'C': [.01, .03, .1, .3, 1, 3]}),
    'Support vector machine': (SVC(probability=True, random_state=SEED), {'C': [.1, .3, 1, 3, 10], 'gamma': [.003, .01, .03, .1]}),
    'Random forest': (RandomForestClassifier(200, random_state=SEED), {'min_samples_leaf': [2, 5, 10], 'max_features': [2, 5]}),
    'Gradient boosting': (GradientBoostingClassifier(subsample=.7, random_state=SEED), {'n_estimators': [25, 60], 'max_depth': [1, 2], 'learning_rate': [.03, .1]}),
    'Small neural network': (MLPClassifier(solver='lbfgs', max_iter=300, random_state=SEED), {'hidden_layer_sizes': [(8,), (16,)], 'alpha': [1, 10, 30]}),
}


def build(name, seed=SEED):
    model, grid = GRIDS[name]
    pipe = Pipeline([('devices', AverageDevices()), ('scale', StandardScaler()), ('model', model)])
    return GridSearchCV(pipe, {f'model__{k}': v for k, v in grid.items()}, scoring='neg_log_loss', cv=StratifiedKFold(4, shuffle=True, random_state=seed))


def one_fold(name, X, y, tr, te, seed):
    return build(name, seed).fit(X.iloc[tr], y[tr]).predict_proba(X.iloc[te])


def cross_validate(name, X, y, pool, repeats=REPEATS):
    jobs = [(r, tr, te) for r in range(repeats) for tr, te in StratifiedKFold(5, shuffle=True, random_state=SEED + r).split(X, y)]
    P = np.zeros((repeats, len(y), len(np.unique(y))))
    for (r, _, te), p in zip(jobs, pool(joblib.delayed(one_fold)(name, X, y, tr, te, SEED + r) for r, tr, te in jobs)):
        P[r, te] = p
    return P


def auc(y, p):
    return roc_auc_score(y, p[:, 1]) if p.shape[1] == 2 else roc_auc_score(y, p, multi_class='ovr', average='macro')


def mean_auc(y, P):
    return float(np.mean([auc(y, p) for p in P]))


def resamples(y, n=1000):
    rng, groups = np.random.default_rng(SEED), [np.flatnonzero(y == c) for c in np.unique(y)]
    return [np.concatenate([rng.choice(g, len(g)) for g in groups]) for _ in range(n)]


def scores(y, P, n=1000):
    P = P if P.ndim == 3 else P[None]
    low, high = np.percentile([mean_auc(y[i], P[:, i]) for i in resamples(y, n)], [2.5, 97.5])
    labels = np.unique(y)
    guess = labels[P.argmax(2)]
    return {'auc': mean_auc(y, P), 'auc_low': low, 'auc_high': high, 'accuracy': float((guess == y).mean()),
            'macro_f1': float(np.mean([f1_score(y, g, average='macro') for g in guess])), 'log_loss': float(np.mean([log_loss(y, p, labels=labels) for p in P]))}


def wide(table, devices=DEVICES, drop=()):
    cols = [c for c in table.columns if c not in ('person', 'gender', 'age', 'device', *drop)]
    parts = {d: table[table.device == d].set_index('person')[cols] for d in devices}
    return pd.concat(parts, axis=1)


def main(folder):
    out = {k: {} for k in ('development', 'locked_test', 'seconds', 'gap_to_best')}
    table = pd.read_csv(folder / 'measures_by_device.csv')
    who = table.drop_duplicates('person').set_index('person')
    kids = who[who.age != 'adult'].index
    age = who.loc[kids, 'age'].astype(int)
    dev, locked = train_test_split(kids.to_numpy(), test_size=23, stratify=age, random_state=SEED)
    dev, locked = np.sort(dev), np.sort(locked)
    everything = wide(table)
    X, y, Z, z = everything.loc[dev], age[dev].to_numpy(), everything.loc[locked], age[locked].to_numpy()
    out['split'] = {'development': dict(pd.Series(y).value_counts().sort_index().astype(int).items()), 'locked_test': dict(pd.Series(z).value_counts().sort_index().astype(int).items())}
    out['split'] = {k: {str(a): int(b) for a, b in v.items()} for k, v in out['split'].items()}
    done = [c for c in table.columns if c.endswith('_done')]
    preds = {}
    with joblib.Parallel(n_jobs=4) as pool:
        for name in SIMPLEST_FIRST:
            t, saved = time.time(), folder / f"cv_{name.replace(' ', '_')}.npy"
            preds[name] = np.load(saved) if saved.exists() else cross_validate(name, X, y, pool)
            np.save(saved, preds[name])
            out['development'][name], out['seconds'][name] = scores(y, preds[name]), time.time() - t
            print(name, {k: round(float(v), 3) for k, v in out['development'][name].items()}, f'{time.time() - t:.0f}s', flush=True)
        best = max(SIMPLEST_FIRST, key=lambda n: out['development'][n]['auc'])
        draws = resamples(y)
        top = [mean_auc(y[i], preds[best][:, i]) for i in draws]
        for name in SIMPLEST_FIRST:
            gap = [a - mean_auc(y[i], preds[name][:, i]) for a, i in zip(top, draws)]
            out['gap_to_best'][name] = [float(v) for v in np.percentile(gap, [2.5, 97.5])]
        winner = next(n for n in SIMPLEST_FIRST if n == best or out['gap_to_best'][n][0] <= 0)
        out |= {'highest_score': best, 'winner': winner}
        print('highest', best, '| winner', winner, flush=True)

        final, tests = {}, {}
        for name in SIMPLEST_FIRST:
            final[name] = build(name).fit(X, y).best_estimator_
            tests[name] = final[name].predict_proba(Z)
            out['locked_test'][name] = scores(z, tests[name])
            print('LOCKED', name, {k: round(float(v), 3) for k, v in out['locked_test'][name].items()}, flush=True)
        joblib.dump({'winner': winner, 'models': final, 'measures': list(everything.columns.levels[1])}, folder / 'models.joblib')

        # Checks with the winning family, on the development children only
        checks = {'Phone only': wide(table, ('Smartphone',)), 'Tablet only': wide(table, ('Tablet',)), 'Without completion counts': wide(table, drop=done),
                  'Completion counts only': wide(table, drop=[c for c in table.columns[4:] if c not in done])}
        out['checks'] = {k: scores(y, cross_validate(winner, v.loc[dev], y, pool, 5)) for k, v in checks.items()}
        phone, tablet = checks['Phone only'].loc[dev], checks['Tablet only'].loc[dev]
        P = np.zeros((5, len(y), 3))
        for r in range(5):
            for tr, te in StratifiedKFold(5, shuffle=True, random_state=SEED + r).split(phone, y):
                m = build(winner).fit(phone.iloc[tr], y[tr]).best_estimator_
                m[0].fit(tablet.iloc[tr].set_axis(phone.columns, axis=1))  # rescale for the tablet, no age labels used
                P[r, te] = m.predict_proba(tablet.iloc[te].set_axis(phone.columns, axis=1))
        out['checks']['Train on phone, test on tablet, new children'] = scores(y, P)
        people = np.r_[dev, who[who.age == 'adult'].index]
        out['checks']['Child or adult'] = scores(np.r_[np.zeros(len(dev)), np.ones(30)].astype(int), cross_validate(winner, everything.loc[people], np.r_[np.zeros(len(dev)), np.ones(30)].astype(int), pool, 5))
        g = who.loc[dev, 'gender'].to_numpy()
        out['by_gender'] = {k: scores(y[g == k], preds[winner][:, g == k]) | {'children': int((g == k).sum())} for k in ('girl', 'boy')}
        for k, v in (out['checks'] | out['by_gender']).items():
            print(k, {a: round(float(b), 3) for a, b in v.items()}, flush=True)
        rows = [pd.DataFrame({'study': s, 'child': c, 'gender': who.loc[c, 'gender'].to_numpy(), 'age': a, **{f'{n}|{k}': P[n][:, i] for n in P for i, k in enumerate(AGES)}})
                for s, c, a, P in (('development', dev, y, {n: preds[n].mean(0) for n in preds}), ('locked_test', locked, z, tests))]
        pd.concat(rows).to_csv(folder / 'predictions.csv', index=False)
        json.dump(out, open(folder / 'results.json', 'w'), indent=1)
        print('saved results', flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
