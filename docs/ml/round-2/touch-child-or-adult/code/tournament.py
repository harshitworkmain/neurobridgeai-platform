"""Touch, second round: is a child (3 to 6 years) or an adult playing?"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier, StackingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tab import SEED, cross_validate, draws, honest_calls, scores, tournament

IN_APP = ['tap_miss', 'tap_miss_spread', 'drag_time', 'drag_extra_path', 'drag_wobble', 'drag_uneven_speed', 'drag_pauses', 'drag_time_spread']  # what the app's games can measure today
inner = lambda: StratifiedKFold(4, shuffle=True, random_state=SEED)
tune = lambda model, grid: GridSearchCV(model, grid, scoring='neg_log_loss', cv=inner())
scaled = lambda m: make_pipeline(SimpleImputer(strategy='median'), StandardScaler(), m)
logistic = lambda: tune(scaled(LogisticRegression(class_weight='balanced', max_iter=3000)), {'logisticregression__C': [.003, .01, .03, .1, .3]})
svm = lambda: tune(scaled(SVC(class_weight='balanced', probability=True, random_state=SEED)), {'svc__C': [.3, 1, 3], 'svc__gamma': [.003, .01, .03]})
forest = lambda: make_pipeline(SimpleImputer(strategy='median'), RandomForestClassifier(300, min_samples_leaf=2, class_weight='balanced_subsample', random_state=SEED))
MODELS = {
    'Logistic regression': logistic(),
    'Nearest neighbours': tune(scaled(KNeighborsClassifier()), {'kneighborsclassifier__n_neighbors': [3, 5, 9]}),
    'Support vector machine': svm(),
    'Random forest': forest(),
    'Gradient boosting': make_pipeline(SimpleImputer(strategy='median'), tune(GradientBoostingClassifier(subsample=.7, random_state=SEED), {'n_estimators': [30, 80], 'max_depth': [1, 2]})),
    'Small neural network': tune(scaled(MLPClassifier(solver='lbfgs', max_iter=500, random_state=SEED)), {'mlpclassifier__hidden_layer_sizes': [(8,), (16,)], 'mlpclassifier__alpha': [1, 10]}),
    'Blend of three': StackingClassifier([('l', logistic()), ('s', svm()), ('f', forest())], LogisticRegression(class_weight='balanced'), cv=inner()),
}


def load(folder):
    t = pd.read_csv(folder / 'measures_by_device.csv')
    who = t.drop_duplicates('person').set_index('person')
    X = t.pivot(index='person', columns='device', values=[c for c in t.columns if c not in ('person', 'gender', 'age', 'device')])
    X.columns = [f'{d.lower()}_{m}' for m, d in X.columns]
    y = (who.age.loc[X.index] == 'adult').astype(int).to_numpy()
    kids, adults = who[who.age != 'adult'].index.to_numpy(), who[who.age == 'adult'].index.to_numpy()
    _, locked_kids = train_test_split(kids, test_size=23, stratify=who.loc[kids, 'age'].astype(int), random_state=SEED)  # the same 23 children as in the first round
    _, locked_adults = train_test_split(adults, test_size=8, random_state=SEED)
    part = pd.Series('development', index=X.index); part[np.r_[locked_kids, locked_adults]] = 'locked_test'
    return X, y, part, who.age.loc[X.index]


def checks(s):
    X, y, dev, w, out = s['X'], s['y'], s['dev'], s['winner'], {}
    cols = {'Phone only': [c for c in X if c.startswith('smartphone')], 'Tablet only': [c for c in X if c.startswith('tablet')],
            'Only what the app can measure today': [c for c in X if c.split('_', 1)[1] in IN_APP], 'Only what the app can measure today, phone only': [c for c in X if c.split('_', 1)[1] in IN_APP and c.startswith('smartphone')],
            'Taps only': [c for c in X if '_tap_' in c and 'double' not in c], 'Drags only': [c for c in X if '_drag_' in c]}
    for n, c in cols.items():
        P, F = cross_validate(s['models'][w], X[dev][c], y[dev], s['pool'], 5); out[n] = {'measures': len(c), **scores(y[dev], P, honest_calls(y[dev], P, F), s['W'])}
    old = ((AGE[dev] == '5') | (AGE[dev] == 'adult')).to_numpy()
    out['Adults against the oldest children only (5 to 6 years)'] = scores(y[dev][old], s['P'][w][:, old], s['C'][w][:, old], draws(old.sum()))
    for n, v in out.items():
        print(n, round(v['macro_accuracy'], 3), round(v['auroc'], 3), flush=True)
    return out


if __name__ == '__main__':
    X, y, part, AGE = load(Path(sys.argv[1]))
    floor = {'Trials finished only': (logistic(), [c for c in X if c.endswith('_done')])}
    print(part.value_counts().to_dict(), {p: int(y[(part == p).to_numpy()].sum()) for p in part.unique()}, X.shape, flush=True)
    tournament(Path(sys.argv[2]), X, y, part, MODELS, floor, repeats=10, shuffles=99, jobs=2, extra=checks)
