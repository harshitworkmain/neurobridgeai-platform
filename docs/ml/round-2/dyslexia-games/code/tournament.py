"""Dyslexia, second round: can the answers to a 15-minute game-based test tell which children have a dyslexia diagnosis?"""
import sys
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier, StackingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from nets import QuestionTransformer
from prepare import SEED, load
from tab import cross_validate, draws, honest_calls, scores, tournament

inner = lambda: StratifiedKFold(3, shuffle=True, random_state=SEED)
tune = lambda model, grid: GridSearchCV(model, grid, scoring='roc_auc', cv=inner())
scaled = lambda m: make_pipeline(SimpleImputer(strategy='median'), StandardScaler(), m)
logistic = lambda: tune(scaled(LogisticRegression(class_weight='balanced', max_iter=3000)), {'logisticregression__C': [.001, .003, .01, .03, .1]})
forest = lambda: make_pipeline(SimpleImputer(strategy='median'), RandomForestClassifier(500, min_samples_leaf=3, class_weight='balanced_subsample', n_jobs=1, random_state=SEED))
boosting = lambda: tune(HistGradientBoostingClassifier(learning_rate=.03, l2_regularization=1, class_weight='balanced', random_state=SEED), {'max_iter': [150, 300], 'max_leaf_nodes': [4, 8]})
network = lambda: scaled(MLPClassifier((64, 32), alpha=3, early_stopping=True, max_iter=300, random_state=SEED))
MODELS = {
    'Logistic regression': logistic(),
    'Support vector machine': tune(scaled(SVC(class_weight='balanced', probability=True, random_state=SEED)), {'svc__C': [.3, 1], 'svc__gamma': [.001]}),
    'Random forest': forest(),
    'Gradient boosting': boosting(),
    'Small neural network': network(),
    'Question transformer': QuestionTransformer(),
    'Blend of three': StackingClassifier([('l', logistic()), ('f', forest()), ('b', boosting())], LogisticRegression(class_weight='balanced'), cv=inner(), stack_method='predict_proba'),
}
FLOOR = {'Age, sex and languages only': (boosting(), ['boy', 'spanish_first', 'other_language', 'age'])}


def checks(s):
    """The winner on parts of the locked children, and on the tablet children who answered every question."""
    X, y, part, w, out = s['X'], s['y'], s['part'], s['winner'], {}
    p = s['T']['locked_test'][w]; k = (part == 'locked_test').to_numpy(); c = (p >= s['cut'][w]).astype(int)
    groups = {'Age 7 to 9': X.age[k] <= 9, 'Age 10 to 12': X.age[k].between(10, 12), 'Age 13 to 17': X.age[k] >= 13, 'Girls': X.boy[k] == 0, 'Boys': X.boy[k] == 1,
              'Spanish is the first language': X.spanish_first[k] == 1, 'Spanish is not the first language': X.spanish_first[k] == 0}
    for n, m in groups.items():
        m = m.to_numpy()
        if 0 < y[k][m].sum() < m.sum():
            out[n] = scores(y[k][m], p[m], c[m], draws(m.sum()))
    t = (part == 'tablet').to_numpy()
    gaps = X[t][[c for c in X.columns if c.endswith('_hits')]].isna().sum(1).to_numpy(); p = s['T']['tablet'][w]; c = (p >= s['cut'][w]).astype(int)
    for n, m in {'Tablet children missing only question 29': gaps <= 1, 'Tablet children missing more questions': gaps > 1}.items():
        if m.sum() and 0 < y[t][m].sum() < m.sum():
            out[n] = scores(y[t][m], p[m], c[m], draws(m.sum()))
    # can the tablet answers be learned at all? gradient boosting trained and tested within the tablet children (it accepts missing answers)
    P, F = cross_validate(boosting(), X[t], y[t], s['pool'], 3); out['Trained and tested within the tablet study (gradient boosting, cross-validated)'] = scores(y[t], P, honest_calls(y[t], P, F), draws(t.sum()))
    for n, v in out.items():
        print(n, v['people'], v['yes'], round(v['macro_accuracy'], 3), round(v['auroc'], 3), flush=True)
    return out


if __name__ == '__main__':
    folder = Path(sys.argv[2]); X, y, part = load(Path(sys.argv[1]))
    print(part.value_counts().to_dict(), {p: int(y[(part == p).to_numpy()].sum()) for p in part.unique()}, X.shape, flush=True)
    tournament(folder, X, y, part, MODELS, FLOOR, repeats=3, shuffles=19, jobs=int(sys.argv[3]) if len(sys.argv) > 3 else 4, extra=checks)
