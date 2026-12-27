"""Dyslexia game test: does ONE model trained on the children of both devices do better than each device's own model?

An attempt to reduce the limit "the desktop model does not carry over to tablets". Development children of both studies train,
the locked children of both studies test (both locked sets were scored before: this is a further use, said in the report).
The cut-off of each model comes from 5-fold cross-validation on the development children of the device it is used on.
usage: dyslexia_both_devices.py <folder with Dyt-desktop.csv and Dyt-tablet.csv> <round-3 code folder> <out csv>"""
import sys
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score, roc_auc_score, roc_curve
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

data, code, out = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
sys.path.insert(0, code); sys.dont_write_bytecode = True
from prepare import SEED, load

X, y, part = load(data); tab = part.eq('tablet').to_numpy(); rng = np.random.default_rng(SEED)
# the tablet children's split of round 3, made the same way
t = np.flatnonzero(tab); band = np.digitize(X.age.to_numpy()[t], [9, 12]); d_, l_ = train_test_split(np.arange(len(t)), test_size=.2, stratify=y[t] * 10 + band, random_state=SEED)
group = part.to_numpy().astype(object); group[t[d_]] = 'tablet development'; group[t[l_]] = 'tablet locked'; group[group == 'development'] = 'desktop development'; group[group == 'locked_test'] = 'desktop locked'
print(pd.Series(group).value_counts().to_dict(), flush=True)
keep = [c for c in X.columns if X.loc[tab, c].notna().any() and X.loc[~tab, c].notna().any() and X.loc[tab, c].nunique() > 1 and X.loc[~tab, c].nunique() > 1]
print(len(X.columns), 'inputs,', len(keep), 'with values on both devices', flush=True)
model = lambda: GridSearchCV(make_pipeline(SimpleImputer(strategy='median', add_indicator=True), StandardScaler(), LogisticRegression(class_weight='balanced', max_iter=3000)),
                             {'logisticregression__C': [.001, .003, .01, .03, .1]}, scoring='roc_auc', cv=StratifiedKFold(3, shuffle=True, random_state=SEED))
best_cut = lambda t_, p: float((lambda f, s, th: th[np.argmax(s - f)])(*roc_curve(t_, p)))
folds = StratifiedKFold(5, shuffle=True, random_state=SEED)


def frame(cols, flag, cross):
    """Inputs for a pooled model: the answers, a marker for the device, and (cross) every answer once more for tablets only, so that each device can have its own weights."""
    F = X[cols].copy()
    if flag: F['tablet'] = tab.astype(float)
    if cross:
        Z = (F[cols] - F.loc[np.isin(group, ['desktop development', 'tablet development']), cols].mean()).fillna(0)
        for c in cols: F[f'{c}_on_tablet'] = Z[c] * tab
    return F


rows, dev = [], np.isin(group, ['desktop development', 'tablet development'])
for name, cols, train, flag, cross in (("each device's own model", X.columns.tolist(), 'own', False, False), ('one model for both devices, same weights', keep, 'both', False, False),
                                       ('one model for both devices, with a marker for the device', keep, 'both', True, False), ('one model for both devices, own weights per device where the data ask for it', keep, 'both', True, True)):
    F = frame(cols, flag, cross)
    for device in ('desktop', 'tablet'):
        tr = (group == f'{device} development') if train == 'own' else dev; te = group == f'{device} locked'
        Ftr = F[tr].dropna(axis=1, how='all') if train == 'own' else F[tr]
        strat = y[tr] * 2 + tab[tr]; cvp = np.zeros(tr.sum())
        for a, b in folds.split(Ftr, strat):
            cvp[b] = model().fit(Ftr.iloc[a], y[tr][a]).predict_proba(Ftr.iloc[b])[:, 1]
        on = (group[tr] == f'{device} development'); cut = best_cut(y[tr][on], cvp[on])
        m = model().fit(Ftr, y[tr]); p = m.predict_proba(F.loc[te, Ftr.columns])[:, 1]; t_ = y[te]
        boot = np.array([(roc_auc_score(t_[i], p[i]), balanced_accuracy_score(t_[i], p[i] >= cut)) for i in (rng.integers(0, len(t_), len(t_)) for _ in range(1000)) if len(set(t_[i])) == 2])
        rows.append(dict(model=name, tested_on=f'{device} locked children', trained_on_children=int(tr.sum()), children=int(te.sum()), with_dyslexia=int(t_.sum()), inputs=Ftr.shape[1],
                         development_macro_accuracy=balanced_accuracy_score(y[tr][on], cvp[on] >= cut), development_auroc=roc_auc_score(y[tr][on], cvp[on]),
                         macro_accuracy=balanced_accuracy_score(t_, p >= cut), macro_accuracy_low=np.quantile(boot[:, 1], .025), macro_accuracy_high=np.quantile(boot[:, 1], .975),
                         auroc=roc_auc_score(t_, p), auroc_low=np.quantile(boot[:, 0], .025), auroc_high=np.quantile(boot[:, 0], .975)))
        print(rows[-1], flush=True)
r = pd.DataFrame(rows).round(4); r.to_csv(out, index=False); pd.set_option('display.width', 250); print(r.to_string())
