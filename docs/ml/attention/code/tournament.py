"""Attention tournament: choose a winner on ds002424, then score every model once on ds005899."""
import json
import sys
import time
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, roc_auc_score, roc_curve
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.svm import SVC
from statsmodels.regression.mixed_linear_model import MixedLM

warnings.filterwarnings('ignore')
MEASURES = [f'{m}_{l}' for l in ('low', 'high') for m in ('median_rt', 'rt_variation', 'missed', 'errors')] + [
    'load_effect_rt', 'load_effect_errors', 'slow_tail', 'lapses', 'too_fast', 'trial_to_trial', 'drift', 'slowing_after_error']
BASIC = ['median_rt', 'rt_variation', 'missed', 'errors']
SIMPLEST_FIRST = ['Logistic regression', 'Mixed-effects model', 'Support vector machine', 'Random forest', 'Gradient boosting']
REPEATS, SEED = 10, 2026


class MixedEffects:
    """Per measure: group x load fixed effects and a random intercept per child. Classifies by likelihood ratio."""

    def __init__(self, long):
        self.long = long

    def _ratio(self, child):
        d, total = self.long[self.long.child == child], 0.0
        for m, (beta, tau2, sigma2) in self.fits.items():
            x = d[[m, 'high']].dropna()
            y, h = x[m].to_numpy(), x.high.to_numpy(float)
            cov = np.full((len(y), len(y)), tau2) + np.eye(len(y)) * sigma2
            inv = np.linalg.inv(cov)
            r0 = y - beta[0] - beta[1] * h
            r1 = r0 - beta[2] - beta[3] * h
            total += 0.5 * (r0 @ inv @ r0 - r1 @ inv @ r1)
        return total

    def fit(self, children, y):
        group, self.fits = dict(zip(children, y)), {}
        d = self.long[self.long.child.isin(group)]
        for m in BASIC:
            x = d.dropna(subset=[m])
            g, h = x.child.map(group).to_numpy(float), x.high.to_numpy(float)
            res = MixedLM(x[m].to_numpy(), np.column_stack([np.ones(len(x)), h, g, g * h]), groups=x.child).fit()
            self.fits[m] = (np.asarray(res.fe_params), float(np.asarray(res.cov_re)[0, 0]), float(res.scale))
        ratios = np.array([[self._ratio(c)] for c in children])
        self.calibrate = LogisticRegression().fit(ratios, y)
        return self

    def predict_proba(self, children):
        return self.calibrate.predict_proba(np.array([[self._ratio(c)] for c in children]))


def tuned(model, grid, seed):
    cv = StratifiedKFold(4, shuffle=True, random_state=seed)
    return GridSearchCV(make_pipeline(SimpleImputer(strategy='median'), model), grid, scoring='neg_log_loss', cv=cv)


def build(name, seed):
    if name == 'Logistic regression':
        return tuned(LogisticRegression(max_iter=2000), {'logisticregression__C': [.003, .01, .03, .1, .3, 1]}, seed)
    if name == 'Support vector machine':
        return tuned(SVC(probability=True, random_state=seed), {'svc__C': [.1, .3, 1, 3, 10], 'svc__gamma': [.003, .01, .03, .1]}, seed)
    if name == 'Random forest':
        return tuned(RandomForestClassifier(200, random_state=seed), {'randomforestclassifier__min_samples_leaf': [2, 5, 10],
                     'randomforestclassifier__max_features': [2, 5]}, seed)
    return tuned(GradientBoostingClassifier(subsample=.7, random_state=seed), {'gradientboostingclassifier__n_estimators': [25, 60, 120],
                 'gradientboostingclassifier__max_depth': [1, 2], 'gradientboostingclassifier__learning_rate': [.03, .1]}, seed)


def standardise(d, cols):
    return (d[cols] - d[cols].mean()) / d[cols].std()


def long_runs(runs):
    parts = [runs[['child'] + [f'{b}_{l}' for b in BASIC]].set_axis(['child'] + BASIC, axis=1).assign(high=l == 'high') for l in ('low', 'high')]
    d = pd.concat(parts, ignore_index=True)
    d[BASIC] = d.groupby('high')[BASIC].transform(lambda s: (s - s.mean()) / s.std())
    return d


def one_fold(name, X, y, long, train, test, seed):
    if name == 'Mixed-effects model':
        return test, MixedEffects(long).fit(X.index[train], y[train]).predict_proba(X.index[test])[:, 1]
    return test, build(name, seed).fit(X.iloc[train], y[train]).predict_proba(X.iloc[test])[:, 1]


def cross_validate(name, X, y, long, pool, repeats=REPEATS):
    jobs = [(r, tr, te) for r in range(repeats) for tr, te in StratifiedKFold(5, shuffle=True, random_state=SEED + r).split(X, y)]
    done = pool(joblib.delayed(one_fold)(name, X, y, long, tr, te, SEED + r) for r, tr, te in jobs)
    P = np.zeros((repeats, len(y)))
    for (r, _, _), (te, p) in zip(jobs, done):
        P[r, te] = p
    return P


def mean_auc(y, P):
    return float(np.mean([roc_auc_score(y, p) for p in np.atleast_2d(P)]))


def resamples(y, n=1000):
    rng = np.random.default_rng(SEED)
    pos, neg = np.flatnonzero(y == 1), np.flatnonzero(y == 0)
    return [np.r_[rng.choice(pos, len(pos)), rng.choice(neg, len(neg))] for _ in range(n)]


def scores(y, P, threshold=.5):
    P = np.atleast_2d(P)
    sens, spec = np.mean([(p[y == 1] >= threshold).mean() for p in P]), np.mean([(p[y == 0] < threshold).mean() for p in P])
    boot = [mean_auc(y[i], P[:, i]) for i in resamples(y)]
    low, high = np.percentile(boot, [2.5, 97.5])
    return dict(auc=mean_auc(y, P), auc_low=low, auc_high=high, balanced_accuracy=(sens + spec) / 2, sensitivity=sens, specificity=spec,
                brier=float(np.mean([brier_score_loss(y, p) for p in P])))


def main(folder):
    t0 = time.time()
    wm, stop = pd.read_csv(folder / 'wm_children.csv').set_index('child'), pd.read_csv(folder / 'stop_children.csv').set_index('child')
    Lw, Ls = long_runs(pd.read_csv(folder / 'wm_runs.csv')), long_runs(pd.read_csv(folder / 'stop_runs.csv'))
    X, y, Z, z = standardise(wm, MEASURES), wm.adhd.to_numpy(), standardise(stop, MEASURES), stop.adhd.to_numpy()
    out, preds = {'development': {}, 'locked_test': {}, 'boys_only': {}, 'seconds': {}}, {}
    with joblib.Parallel(n_jobs=4) as pool:
        for name in SIMPLEST_FIRST:
            s = time.time()
            saved = folder / f"cv_{name.replace(' ', '_')}.npy"
            preds[name] = np.load(saved) if saved.exists() else cross_validate(name, X, y, Lw, pool)
            np.save(saved, preds[name])
            out['development'][name], out['seconds'][name] = scores(y, preds[name]), time.time() - s
            print(name, {k: round(v, 3) for k, v in out['development'][name].items()}, f'{time.time() - s:.0f}s', flush=True)
        best = max(SIMPLEST_FIRST, key=lambda n: out['development'][n]['auc'])
        draws, out['gap_to_best'] = resamples(y), {}
        for name in SIMPLEST_FIRST:
            gaps = [mean_auc(y[i], preds[best][:, i]) - mean_auc(y[i], preds[name][:, i]) for i in draws]
            out['gap_to_best'][name] = [float(v) for v in np.percentile(gaps, [2.5, 97.5])]
        winner = next(n for n in SIMPLEST_FIRST if n == best or out['gap_to_best'][n][0] <= 0)
        out |= {'highest_score': best, 'winner': winner}
        print('highest', best, '| winner', winner, flush=True)

        # Checks on the development study
        demo = standardise(wm, ['age', 'boy'])
        out['age_and_sex_only'] = scores(y, cross_validate('Logistic regression', demo, y, Lw, pool))
        out['age_only'] = scores(y, cross_validate('Logistic regression', demo[['age']], y, Lw, pool))
        b = wm.boy.to_numpy() == 1
        for name in SIMPLEST_FIRST:
            out['boys_only'][name] = scores(y[b], cross_validate(name, X[b], y[b], Lw, pool, repeats=5))
        out['boys_only_n'] = [int(b.sum()), int(y[b].sum())]

    # Locked test: every model is fitted on all of ds002424 and scored once
    tests, final = {}, {}
    for name in SIMPLEST_FIRST:
        if name == 'Mixed-effects model':
            m = MixedEffects(Lw).fit(X.index, y)
            final[name], m.long = {'measures': m.fits, 'calibration': m.calibrate}, Ls
            tests[name] = m.predict_proba(Z.index)[:, 1]
        else:
            m = build(name, SEED).fit(X, y)
            final[name] = m.best_estimator_
            s = time.time(); tests[name] = m.predict_proba(Z)[:, 1]
            out.setdefault('milliseconds_per_child', {})[name] = 1000 * (time.time() - s) / len(Z)
        out['locked_test'][name] = scores(z, tests[name])
        print('LOCKED', name, {k: round(v, 3) for k, v in out['locked_test'][name].items()}, flush=True)
    joblib.dump({'winner': winner, 'models': final, 'measures': MEASURES,
                 'reference_mean': wm[MEASURES].mean().to_dict(), 'reference_sd': wm[MEASURES].std().to_dict()}, folder / 'models.joblib')
    out['total_seconds'] = time.time() - t0
    json.dump(out, open(folder / 'results.json', 'w'), indent=1)
    pd.concat([pd.DataFrame({'study': 'development', 'child': X.index, 'adhd': y, **{n: preds[n].mean(0) for n in preds}}),
               pd.DataFrame({'study': 'locked_test', 'child': Z.index, 'adhd': z, **tests})]).to_csv(folder / 'predictions.csv', index=False)
    print('saved results', flush=True)

    # Permutation test for the winner, last because it is the slowest part
    with joblib.Parallel(n_jobs=4) as pool:
        rng, real, shuffled = np.random.default_rng(SEED), mean_auc(y, preds[winner][:2]), []
        for i in range(200):
            yy = rng.permutation(y)
            shuffled.append(mean_auc(yy, cross_validate(winner, X, yy, Lw, pool, repeats=2)))
            if i % 20 == 19:
                print('permutations', i + 1, flush=True)
    out['permutation'] = {'auc_two_repeats': real, 'p': (1 + sum(v >= real for v in shuffled)) / 201, 'shuffled_mean': float(np.mean(shuffled))}
    json.dump(out, open(folder / 'results.json', 'w'), indent=1)
    print('finished', flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
