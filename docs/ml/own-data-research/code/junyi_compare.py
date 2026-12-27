"""Learning curves on the Junyi rounds: which model family is best for three questions of the same shape as the platform's play-data models, at 30 to 10,000 children?

Children are split once into a fixed test group (3,000) and a pool. For each size, children are drawn from the pool several times; every family is fitted on the same draw and scored on the test group.

usage: junyi_compare.py <rounds.pkl> <out folder>"""
import sys, time, warnings
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score, log_loss, roc_auc_score
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import SplineTransformer, StandardScaler

warnings.filterwarnings('ignore')
r = pd.read_pickle(sys.argv[1]); out = Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True); SEED = 2026
r['own_stop_rate'] = (r.own_stops + 1) / (r.own_rounds + 5); r['own_hint_rate'] = (r.own_hints + .5) / (r.own_rounds + 5)  # the child's own earlier rate, pulled towards a middle value while the child is new
r['log_sec'] = np.log(r.sec_median); r['log_sec_max'] = np.log(r.sec_max); r['log_n'] = np.log(r.n); r['log_minutes'] = np.log1p(r.sitting_minutes.clip(0, 600))
Q = {'stop (shape of the break predictor)': dict(y='stop', X=['sitting_rounds', 'log_minutes', 'sitting_poor', 'last_poor', 'same_run', 'rounds_before', 'difficulty', 'grade'], own=['own_stop_rate']),
     'hint (shape of the round checker)': dict(y='hint', X=['log_n', 'log_sec', 'log_sec_max', 'sec_spread', 'difficulty', 'grade', 'rounds_before'], own=['own_hint_rate']),
     'band (shape of the level chooser)': dict(y='band', X=['difficulty', 'last_success', 'last_difficulty', 'step', 'rounds_before', 'grade', 'level', 'same_run'], own=[])}
prep = lambda: [SimpleImputer(strategy='median'), StandardScaler()]
FAM = {'logistic regression (in use now)': lambda: make_pipeline(*prep(), LogisticRegression(C=1, max_iter=400)),
       'additive model (logistic regression on smooth curves)': lambda: make_pipeline(SimpleImputer(strategy='median'), SplineTransformer(n_knots=5, degree=3, knots='quantile', extrapolation='constant'), StandardScaler(), LogisticRegression(C=.3, max_iter=600)),
       'boosted trees': lambda: make_pipeline(SimpleImputer(strategy='median'), HistGradientBoostingClassifier(max_iter=200, learning_rate=.06, max_leaf_nodes=15, min_samples_leaf=20, l2_regularization=1, early_stopping=False, random_state=SEED)),
       'random forest': lambda: make_pipeline(SimpleImputer(strategy='median'), RandomForestClassifier(n_estimators=150, min_samples_leaf=10, max_features='sqrt', n_jobs=1, random_state=SEED)),
       'small neural network': lambda: make_pipeline(*prep(), MLPClassifier(hidden_layer_sizes=(32, 16), alpha=1e-3, early_stopping=True, max_iter=60, random_state=SEED))}
children = np.sort(r.child.unique()); rng = np.random.default_rng(SEED); rng.shuffle(children); test_children, pool = children[:3000], children[3000:]; test = r[r.child.isin(test_children)]
SIZES = [(30, 12), (100, 10), (300, 8), (1000, 5), (3000, 3), (10000, 1)]; rows = []
for q, d in Q.items():
    yt = test[d['y']].to_numpy(); t0 = time.time()
    for n, reps in SIZES:
        for rep in range(reps):
            tr = r[r.child.isin(rng.choice(pool, min(n, len(pool)), replace=False))]
            if len(tr) > 150_000:
                tr = tr.sample(150_000, random_state=rep)  # a cap on rounds, to keep the largest fits short
            y = tr[d['y']].to_numpy()
            if len(np.unique(y)) < len(np.unique(yt)):
                continue
            fams = dict(FAM)
            if d['own']:
                fams["logistic regression with the child's own earlier rate"] = FAM['logistic regression (in use now)']
            for name, make in fams.items():
                cols = d['X'] + (d['own'] if 'own earlier rate' in name else []); t1 = time.time()
                try:
                    m = make().fit(tr[cols].to_numpy(float), y); p = m.predict_proba(test[cols].to_numpy(float)); cl = m.classes_
                except Exception as e:
                    print('failed', q, n, name, str(e)[:80], flush=True); continue
                if len(cl) == 2:
                    s = dict(auroc=roc_auc_score(yt, p[:, 1]), log_loss=log_loss(yt, np.clip(p[:, 1], 1e-6, 1 - 1e-6)), brier=float(np.mean((p[:, 1] - yt) ** 2)))
                else:
                    s = dict(auroc=roc_auc_score(yt, p, multi_class='ovr', average='macro', labels=cl), log_loss=log_loss(yt, np.clip(p, 1e-6, 1), labels=cl), macro_accuracy=balanced_accuracy_score(yt, cl[p.argmax(1)]))
                rows.append(dict(question=q, children=n, repeat=rep, rounds=len(tr), family=name, seconds=time.time() - t1, **s))
        pd.DataFrame(rows).to_csv(out / 'junyi_learning_curves_all_runs.csv', index=False); print(q, n, round(time.time() - t0), 's', flush=True)
R = pd.DataFrame(rows); S = R.groupby(['question', 'family', 'children']).agg(auroc=('auroc', 'mean'), auroc_sd=('auroc', 'std'), log_loss=('log_loss', 'mean'), rounds=('rounds', 'mean'), runs=('auroc', 'size')).reset_index()
S.to_csv(out / 'junyi_learning_curves.csv', index=False)
for q, g in S.groupby('question'):
    print(q); print(g.pivot(index='family', columns='children', values='auroc').round(3).to_string()); print(g.pivot(index='family', columns='children', values='log_loss').round(4).to_string())
print('test rounds', len(test), 'base rates', {d['y']: (test[d['y']].value_counts(normalize=True).round(3).to_dict()) for d in Q.values()})
