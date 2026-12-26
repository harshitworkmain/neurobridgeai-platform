"""Dyslexia on tablets (third round): can the answers to the tablet version of the game-based test tell which children have a dyslexia diagnosis?"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, ClassifierMixin, clone
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier, StackingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent), str(HERE.parent / 'round2')]
from nets import QuestionTransformer
from prepare import SEED, load as load_all
from tab import best_cut, cross_validate, draws, scores, tournament

PERSON = ['boy', 'spanish_first', 'other_language', 'age']


def load(folder):
    """Tablet children only, split into development and locked test. Also returns the desktop children for the eighth model."""
    X, y, study = load_all(Path(folder)); t = (study == 'tablet').to_numpy(); Xt, yt = X[t].reset_index(drop=True), y[t]
    band = np.digitize(Xt.age, [9, 12])  # 7-8, 9-11, 12-17
    dev, locked = train_test_split(np.arange(len(yt)), test_size=.2, stratify=yt * 10 + band, random_state=SEED)
    part = pd.Series('development', index=Xt.index); part[locked] = 'locked_test'
    return Xt, yt, part, X[~t].reset_index(drop=True), y[~t]


class WithDesktop(BaseEstimator, ClassifierMixin):
    """Gradient boosting on the tablet children it is given plus all desktop children, with a marker for the device."""

    def __init__(self, folder='', max_iter=300, max_leaf_nodes=8):
        self.folder, self.max_iter, self.max_leaf_nodes = folder, max_iter, max_leaf_nodes

    def fit(self, X, y):
        if not hasattr(WithDesktop, 'desk'):
            _, _, _, Xd, yd = load(self.folder); WithDesktop.desk = (Xd, yd)
        Xd, yd = WithDesktop.desk
        both = pd.concat([X.assign(tablet=1.), Xd[X.columns].assign(tablet=0.)], ignore_index=True)
        self.model_ = HistGradientBoostingClassifier(learning_rate=.03, max_iter=self.max_iter, max_leaf_nodes=self.max_leaf_nodes, l2_regularization=1, class_weight='balanced', random_state=SEED)
        weight = np.r_[np.full(len(X), len(Xd) / len(X)), np.ones(len(Xd))]  # the two studies count the same in total
        self.model_.fit(both, np.r_[y, yd], sample_weight=weight); self.classes_ = self.model_.classes_
        return self

    def predict_proba(self, X):
        return self.model_.predict_proba(X.assign(tablet=1.))


inner = lambda: StratifiedKFold(3, shuffle=True, random_state=SEED)
tune = lambda model, grid: GridSearchCV(model, grid, scoring='roc_auc', cv=inner())
filled = lambda: SimpleImputer(strategy='median', add_indicator=True)
scaled = lambda m: make_pipeline(filled(), StandardScaler(), m)
logistic = lambda: tune(scaled(LogisticRegression(class_weight='balanced', max_iter=3000)), {'logisticregression__C': [.001, .003, .01, .03, .1]})
forest = lambda: make_pipeline(filled(), RandomForestClassifier(500, min_samples_leaf=3, class_weight='balanced_subsample', n_jobs=1, random_state=SEED))
boosting = lambda: tune(HistGradientBoostingClassifier(learning_rate=.03, l2_regularization=1, class_weight='balanced', random_state=SEED), {'max_iter': [150, 300], 'max_leaf_nodes': [4, 8]})
DATA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ds/dy2/x'
MODELS = {
    'Logistic regression': logistic(),
    'Support vector machine': tune(scaled(SVC(class_weight='balanced', probability=True, random_state=SEED)), {'svc__C': [.3, 1], 'svc__gamma': [.001, .003]}),
    'Random forest': forest(),
    'Gradient boosting': boosting(),
    'Small neural network': scaled(MLPClassifier((64, 32), alpha=3, early_stopping=True, max_iter=300, random_state=SEED)),
    'Question transformer': QuestionTransformer(),
    'Blend of three': StackingClassifier([('l', logistic()), ('f', forest()), ('b', boosting())], LogisticRegression(class_weight='balanced'), cv=inner(), stack_method='predict_proba'),
    'Gradient boosting with desktop children added': WithDesktop(DATA),
}
FLOOR = {'Age, sex and languages only': (boosting(), PERSON)}


def checks(s):
    X, y, part, w, out = s['X'], s['y'], s['part'], s['winner'], {}
    k = (part == 'locked_test').to_numpy(); d = ~k; p = s['T']['locked_test'][w]; c = (p >= s['cut'][w]).astype(int)
    groups = {'Age 7 to 8': X.age[k] <= 8, 'Age 9 to 11': X.age[k].between(9, 11), 'Age 12 to 17': X.age[k] >= 12, 'Girls': X.boy[k] == 0, 'Boys': X.boy[k] == 1}
    for n, m in groups.items():
        m = m.to_numpy()
        if 0 < y[k][m].sum() < m.sum():
            out[n] = scores(y[k][m], p[m], c[m], draws(m.sum()))
    games = [c_ for c_ in X.columns if c_ not in PERSON]

    def run(name, cols, Xtr, ytr):
        """The winner's family on these columns, fitted on Xtr, cut-off from its own cross-validation, scored on the locked tablet children."""
        P, _ = cross_validate(s['models'][w], Xtr[cols], ytr, s['pool'], 3); cut = float(np.median([best_cut(ytr, q) for q in P]))
        q = clone(s['models'][w]).fit(Xtr[cols], ytr).predict_proba(X[k][cols])[:, 1]; out[name] = scores(y[k], q, (q >= cut).astype(int), draws(k.sum()))
    if w != 'Gradient boosting with desktop children added':
        run('Game answers only, no age, sex or language answers', games, X[d], y[d])
        run('Game answers and age, no sex or language answers', games + ['age'], X[d], y[d])
    # did the device or the language answer break the desktop model? gradient boosting trained on desktop children only, without sex and language answers
    _, _, _, Xd, yd = load(DATA); cols = games + ['age']; m = boosting().fit(Xd[cols], yd)
    P, _ = cross_validate(boosting(), Xd[cols], yd, s['pool'], 1); cut = best_cut(yd, P[0]); q = m.predict_proba(X[k][cols])[:, 1]
    out['Desktop model without sex and language answers (gradient boosting), on the locked tablet children'] = scores(y[k], q, (q >= cut).astype(int), draws(k.sum()))
    m = boosting().fit(Xd, yd); P, _ = cross_validate(boosting(), Xd, yd, s['pool'], 1); cut = best_cut(yd, P[0]); q = m.predict_proba(X[k])[:, 1]
    out['Desktop model with all answers (gradient boosting), on the locked tablet children'] = scores(y[k], q, (q >= cut).astype(int), draws(k.sum()))
    for n, v in out.items():
        print(n, v['people'], v['yes'], round(v['macro_accuracy'], 3), round(v['auroc'], 3), flush=True)
    return out


if __name__ == '__main__':
    X, y, part, _, _ = load(DATA)
    print(part.value_counts().to_dict(), {p: int(y[(part == p).to_numpy()].sum()) for p in part.unique()}, X.shape, flush=True)
    tournament(HERE, X, y, part, MODELS, FLOOR, repeats=3, shuffles=19, jobs=int(sys.argv[2]) if len(sys.argv) > 2 else 4, extra=checks)
