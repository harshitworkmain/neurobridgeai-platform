"""Personal progress: which rule best tells real change from noise between two Measure rounds? Made-up children with known true change.

Measures are made like game measures: a stable part per child, noise from the day, a practice gain that everybody gets, and for a share of children a true change.
Three truths: 'plain' (bell-shaped noise, the same for all), 'uneven' (noisier children and a skewed measure), 'practice' (a large practice gain that is larger for weak first scores).

Rules compared, each fitted on a calibration group of n children with two rounds and no true change (as the platform's reference group):
  reliable change index: change divided by the error of a difference from the test-retest agreement
  the same with the practice gain taken off first (what the app does now)
  regression-based change: predict the second score from the first (and age), divide the miss by the spread of misses
  regression-based change on rank-based normal scores (for skewed measures)
Scored on new children: the share flagged among those without true change (should be 5% a side), the share of true changers found, and AUROC.

usage: progress_sim.py <out folder>"""
import sys
import numpy as np, pandas as pd
from scipy import stats
from sklearn.metrics import roc_auc_score

out = sys.argv[1]; rng = np.random.default_rng(20261227)


def world(truth, n, changers, rng):
    age = rng.uniform(4, 9, n); stable = rng.normal(0, 1, n) + .4 * (age - 6.5); noise_sd = np.full(n, .55)
    if truth == 'uneven':
        noise_sd = .55 * np.exp(rng.normal(0, .45, n))
    a = stable + rng.normal(0, 1, n) * noise_sd; gain = np.full(n, .25)
    if truth == 'practice':
        gain = .6 - .35 * np.tanh(a)  # weak first scores gain most
    change = np.where(rng.random(n) < changers, rng.choice([-1, 1], n) * rng.uniform(.8, 1.6, n), 0.)
    b = stable + gain + change + rng.normal(0, 1, n) * noise_sd
    if truth == 'uneven':
        a, b = np.exp(.6 * a), np.exp(.6 * b)  # a skewed measure, such as a time
    return pd.DataFrame(dict(age=age, a=a, b=b, change=change))


def rci(cal, practice):
    r = np.corrcoef(cal.a, cal.b)[0, 1]; sd = cal.a.std(); se = sd * np.sqrt(2 * max(1 - r, 1e-3)); g = (cal.b - cal.a).mean() if practice else 0.
    return lambda d: (d.b - d.a - g) / se


def srb(cal, ranks):
    if ranks:
        both = np.sort(np.concatenate([cal.a, cal.b])); to = lambda v: stats.norm.ppf((np.searchsorted(both, v) + .5) / (len(both) + 1))
    else:
        to = lambda v: np.asarray(v, float)
    X = lambda d: np.column_stack([np.ones(len(d)), to(d.a), d.age]); beta, *_ = np.linalg.lstsq(X(cal), to(cal.b), rcond=None); miss = to(cal.b) - X(cal) @ beta; se = miss.std(ddof=3)
    return lambda d: (to(d.b) - X(d) @ beta) / se


RULES = {'reliable change index without the practice gain taken off': lambda c: rci(c, False), 'reliable change index, practice gain taken off (in use now)': lambda c: rci(c, True),
         'regression-based change (first score and age)': lambda c: srb(c, False), 'regression-based change on rank-based normal scores': lambda c: srb(c, True)}
rows = []
for truth in ('plain', 'uneven', 'practice'):
    test = world(truth, 20000, .3, np.random.default_rng(7)); none = (test.change == 0).to_numpy(); up = (test.change > 0).to_numpy(); down = (test.change < 0).to_numpy()
    for n in (30, 60, 120, 300, 1000):
        for rep in range(40 if n <= 120 else 15):
            cal = world(truth, n, 0., rng)
            for name, make in RULES.items():
                z = np.asarray(make(cal)(test)); rows.append(dict(truth=truth, n=n, rep=rep, rule=name, flagged_up_without_change=(z[none] > 1.645).mean(), flagged_down_without_change=(z[none] < -1.645).mean(),
                                                                  found_up=(z[up] > 1.645).mean(), found_down=(z[down] < -1.645).mean(), auroc_up=roc_auc_score(up[none | up], z[none | up]), auroc_down=roc_auc_score(down[none | down], -z[none | down])))
    print(truth, flush=True)
r = pd.DataFrame(rows); r.to_csv(out + '/progress_all_runs.csv', index=False)
t = r.groupby(['truth', 'n', 'rule']).mean(numeric_only=True).drop(columns='rep').round(3).reset_index(); t.to_csv(out + '/progress_summary.csv', index=False)
pd.set_option('display.width', 250); print(t.to_string())
