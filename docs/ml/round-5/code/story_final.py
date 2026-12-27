"""Round 5, story: the chosen combination (the app's logistic regression on counted measures + a word-counts model, joined by a second logistic regression), fitted on the development stories,
scored once on the 83 locked stories (their third use), and written as one file the app's server could run.
Usage: story_final.py <story code folder> <story work folder> <out folder>"""
import json, re, sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import StratifiedKFold

code, work, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]); sys.path[:0] = [str(code), str(code.parent.parent / 'round-2' / 'speech-in-context')]; out.mkdir(parents=True, exist_ok=True)
from features import ELEMENTS
from tournament import CUT, FLOOR, SEED, build, load, spread

a, X, Y, dev, locked = load(work); parts = list(ELEMENTS); story = X['Word counts'][0]; M = X['Logistic regression'][0]
small = joblib.load(code.parent / 'model' / 'small_models.joblib')['Logistic regression']; cv = {f: np.load(work / f'cv_{f}.npy') for f in ('Logistic_regression', 'Word_counts')}
clip = lambda p: np.clip(p, 1e-4, 1 - 1e-4); logit = lambda p: np.log(clip(p) / (1 - clip(p))); macro = lambda y, c: ((c[y == 1] == 1).mean() + (c[y == 0] == 0).mean()) / 2
best = lambda y, p: float((lambda f, t, th: th[np.argmax(t - f)])(*roc_curve(y, p)))
TOKEN = re.compile(r'(?u)\b\w\w+\b')


def by_hand(text, vocabulary, idf, coef, intercept, classes, c):
    """What the app's server would compute for the word-counts model: the chance that the part is clearly there."""
    words = TOKEN.findall(text.lower()); terms = words + [f'{u} {v}' for u, v in zip(words, words[1:])]; x = np.zeros(len(idf))
    for t in terms:
        if t in vocabulary: x[vocabulary[t]] += 1
    seen = x > 0; x[seen] = (1 + np.log(x[seen])) * idf[seen]; x /= max(np.linalg.norm(x), 1e-12)
    s = coef @ x + intercept; e = np.exp(s - s.max()); p = np.zeros(4); p[classes] = e / e.sum(); p = np.maximum(p, FLOOR); p /= p.sum(); return float(p[c:].sum())


file, rows, calls = {'format': 1, 'head': 'story', 'variant': 'counted measures + word counts, joined (round 5, 27 December 2026)', 'parts': {}}, [], {'old': [], 'new': []}
for k, e in enumerate(parts):
    c = int(CUT[k]); yd, yl = (Y[dev, k] >= c).astype(int), (Y[locked, k] >= c).astype(int)
    Zd = np.stack([logit(cv[f][:, :, k, c:].sum(-1).mean(0)) for f in cv], 1)  # the two models' out-of-fold chances on the development stories
    join = LogisticRegression(C=1., class_weight='balanced', max_iter=1000).fit(Zd, yd); held = np.zeros((3, len(dev)))
    for r in range(3):
        for tr, te in StratifiedKFold(5, shuffle=True, random_state=100 + r).split(Zd, yd):
            held[r, te] = LogisticRegression(C=1., class_weight='balanced', max_iter=1000).fit(Zd[tr], yd[tr]).decision_function(Zd[te])
    cut = best(np.tile(yd, 3), held.ravel()); old_cut = json.load(open(code.parent.parent / 'portable' / 'story' / f'{e.lower()}.json'))['cut']
    words = build('Word counts', SEED).fit(story[dev], Y[dev, k]).best_estimator_; vec, lr = words.named_steps['tfidfvectorizer'], words.named_steps['logisticregression']
    p_old = spread(small[e], M[locked])[:, c:].sum(1); p_words = spread(words, story[locked])[:, c:].sum(1); s_new = join.decision_function(np.c_[logit(p_old), logit(p_words)])
    voc = {t: int(i) for t, i in vec.vocabulary_.items()}; mine = np.array([by_hand(t, voc, vec.idf_, lr.coef_ if lr.coef_.shape[0] > 1 else np.vstack([np.zeros_like(lr.coef_[0]), lr.coef_[0]]), lr.intercept_ if lr.coef_.shape[0] > 1 else np.array([0., lr.intercept_[0]]), lr.classes_, c) for t in story[locked][:12]])
    assert np.abs(mine - p_words[:12]).max() < 1e-9, np.abs(mine - p_words[:12]).max()
    c_old, c_new = (p_old >= old_cut).astype(int), (s_new >= cut).astype(int); calls['old'].append(c_old); calls['new'].append(c_new)
    rows.append(dict(part=e, clearly_there_share=yl.mean(), app_model=macro(yl, c_old), combination=macro(yl, c_new), app_model_auroc=roc_auc_score(yl, p_old), combination_auroc=roc_auc_score(yl, s_new), words_alone_auroc=roc_auc_score(yl, p_words),
                     weight_measures=join.coef_[0, 0], weight_words=join.coef_[0, 1], words_C=lr.C, terms=len(voc)))
    if k == 0:
        file['words'] = {'vocabulary': voc, 'idf': [round(float(v), 6) for v in vec.idf_]}
    else:
        assert voc == file['words']['vocabulary']
    file['parts'][e.lower()] = {'label': ELEMENTS[e], 'clearly_there_from_score': c, 'classes': [int(v) for v in lr.classes_], 'coef': [[round(float(v), 6) for v in row] for row in (lr.coef_ if lr.coef_.shape[0] > 1 else np.vstack([np.zeros_like(lr.coef_[0]), lr.coef_[0]]))],
                                'intercept': [round(float(v), 6) for v in (lr.intercept_ if lr.coef_.shape[0] > 1 else np.array([0., lr.intercept_[0]]))], 'join': {'measures': float(join.coef_[0, 0]), 'words': float(join.coef_[0, 1]), 'constant': float(join.intercept_[0])}, 'cut': cut,
                                'examples': [{'story_number_in_the_examples_of_the_part_file': i, 'chance_measures': float(p_old[i]), 'chance_words': float(p_words[i]), 'joined': float(s_new[i]), 'clearly_there': bool(s_new[i] >= cut), 'rater_score': int(Y[locked[i], k])} for i in range(6)]}
YL = np.stack([(Y[locked, k] >= CUT[k]).astype(int) for k in range(7)]); n = len(locked); rng = np.random.default_rng(2026)


def score(C, w):
    return float(np.mean([((w * YL[k] * C[k]).sum() / (w * YL[k]).sum() + (w * (1 - YL[k]) * (1 - C[k])).sum() / (w * (1 - YL[k])).sum()) / 2 for k in range(7)]))


W = [np.bincount(rng.integers(0, n, n), minlength=n).astype(float) for _ in range(1000)]; o, nw = np.array([score(calls['old'], w) for w in W]), np.array([score(calls['new'], w) for w in W]); one = np.ones(n)
res = {'locked_stories': n, 'use_of_the_locked_stories': 'third', 'app_model': {'macro_accuracy': score(calls['old'], one), 'low': float(np.quantile(o, .025)), 'high': float(np.quantile(o, .975))},
       'combination': {'macro_accuracy': score(calls['new'], one), 'low': float(np.quantile(nw, .025)), 'high': float(np.quantile(nw, .975))}, 'gain': {'points': score(calls['new'], one) - score(calls['old'], one), 'low': float(np.quantile(nw - o, .025)), 'high': float(np.quantile(nw - o, .975))}}
file['how'] = ['words = every run of two or more letters or digits in the lower-cased story (the pattern \\b\\w\\w+\\b); terms = the words and every pair of neighbouring words joined by one space',
               'x[term] = (1 + ln(count)) * idf[term] for the terms in the vocabulary; then divide x by its length (root of the sum of squares)', 'scores = coef . x + intercept; chances = softmax over classes, 0 for scores not in classes; raise every chance to at least the floor and divide by the sum',
               'chance_words = the sum of the chances of clearly_there_from_score and above; chance_measures = the same sum from the part\'s existing file (story/<part>.json)',
               'joined = measures * ln(cm / (1 - cm)) + words * ln(cw / (1 - cw)) + constant, with both chances kept between 0.0001 and 0.9999; clearly there when joined >= cut']
file['floor'] = FLOOR; file['scores'] = res; file['trained_on'] = f'{len(dev)} development stories of the USU Automated Narrative Analysis set (CC BY 4.0), one rater'
file['examples_note'] = 'The six example stories are the ones in the examples of each story/<part>.json file, in the same order.'
json.dump(file, open(out / 'story-words.json', 'w')); pd.DataFrame(rows).round(4).to_csv(out / 'story_locked_by_part.csv', index=False); json.dump(res, open(out / 'story_locked.json', 'w'), indent=1)
pd.set_option('display.width', 250); print(pd.DataFrame(rows).round(3).to_string(index=False)); print(json.dumps(res, indent=0))
