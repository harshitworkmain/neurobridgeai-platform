"""Which way of saying "usual for this age" places new children best? Rello and others' game test (3,644 children of 7 to 17, one round each).

Each method learns from n children and is asked, for children it has not seen, what share lies under its 5th, 10th, 25th, 50th, 75th, 90th and 95th centile.
The error is the distance between that share and the centile's own number, averaged over the centiles, for all test children and inside three age bands.
"""
import json, sys, warnings
import numpy as np, pandas as pd
from scipy import optimize, stats
from sklearn.linear_model import QuantileRegressor

warnings.filterwarnings('ignore')
d = pd.read_csv(sys.argv[1], sep=';')
num = lambda c: pd.to_numeric(d[c].astype(str).str.replace(',', '.'), errors='coerce')
qs = range(1, 33)
tot = lambda name, which: sum(num(f'{name}{q}') for q in which)
M = {
    'hits_all': tot('Hits', qs), 'clicks_all': tot('Clicks', qs), 'misses_all': tot('Misses', qs),
    'accuracy_all': tot('Hits', qs) / tot('Clicks', qs).clip(lower=1),
    'hits_q1_9': tot('Hits', range(1, 10)), 'hits_q10_17': tot('Hits', range(10, 18)), 'hits_q18_25': tot('Hits', range(18, 26)), 'hits_q26_32': tot('Hits', range(26, 33)),
    'misses_q1_9': tot('Misses', range(1, 10)), 'misses_q18_25': tot('Misses', range(18, 26)),
    'hits_q1': num('Hits1'), 'hits_q20': num('Hits20'), 'clicks_q30': num('Clicks30'), 'misses_q5': num('Misses5'),
}
age = d['Age'].to_numpy(float)
Q = np.array([0.05, 0.10, 0.25, 0.50, 0.75, 0.90, 0.95])
ZQ = stats.norm.ppf(Q)
LOG_ABS_NORMAL = 0.6351814227307392

def current(a, y, deg=None):
    c, w = a.mean(), a.std()
    u = (a - c) / w
    mean = np.polynomial.polynomial.polyfit(u, y, deg or (2 if len(a) >= 150 else 1))
    left = np.abs(y - np.polynomial.polynomial.polyval(u, mean))
    spread = np.polynomial.polynomial.polyfit(u, np.log(np.maximum(left, left[left > 0].min() / 10)), 1)
    spread[0] += LOG_ABS_NORMAL
    return lambda a2, y2: (y2 - np.polynomial.polynomial.polyval((a2 - c) / w, mean)) / np.exp(np.polynomial.polynomial.polyval((a2 - c) / w, spread))

def changed_first(a, y):
    """The same two curves after the values are reshaped to look like a bell curve (Box-Cox, one power for all ages)."""
    shift = 1.0 - min(0.0, y.min())
    _, lam = stats.boxcox(y + shift)
    lam = float(np.clip(lam, -1, 2))
    f = lambda v: stats.boxcox(np.maximum(v + shift, 1e-6), lam)
    z = current(a, f(y))
    return lambda a2, y2: z(a2, f(y2))

def lms(a, y):
    """Growth-chart method: middle, spread and skew by age (Box-Cox Cole-Green), fitted by maximum likelihood. Skew is one number for all ages."""
    shift = 1.0 - min(0.0, y.min())
    v = y + shift
    c, w = a.mean(), a.std()
    u = (a - c) / w
    def parts(p, u_, v_):
        mu = np.exp(p[0] + p[1] * u_ + p[2] * u_ ** 2); sg = np.exp(p[3] + p[4] * u_); nu = p[5]
        z = np.where(abs(nu) > 1e-6, ((v_ / mu) ** nu - 1) / (nu * sg), np.log(v_ / mu) / sg)
        return mu, sg, nu, z
    def nll(p):
        mu, sg, nu, z = parts(p, u, v)
        return -(stats.norm.logpdf(z) + (nu - 1) * np.log(v) - nu * np.log(mu) - np.log(sg)).sum() + 0.01 * (p[2] ** 2 + p[4] ** 2) * len(v) * 0
    start = [np.log(np.median(v)), 0, 0, np.log(max(np.std(np.log(v)), 0.05)), 0, 1.0]
    best = optimize.minimize(nll, start, method='L-BFGS-B', bounds=[(None, None)] * 3 + [(-5, 3), (-2, 2), (-2, 3)])
    return lambda a2, y2: parts(best.x, (a2 - c) / w, np.maximum(y2 + shift, 1e-6))[3]

def below_z(zf, a2, y2):
    z = zf(a2, y2)
    return [(z < q).mean() for q in ZQ], z

def quantile_lines(a, y, a2, y2):
    c, w = a.mean(), a.std()
    X = lambda v: np.column_stack([(v - c) / w, ((v - c) / w) ** 2]) if len(a) >= 150 else ((v - c) / w)[:, None]
    out, lines = [], []
    for q in Q:
        m = QuantileRegressor(quantile=q, alpha=0, solver='highs').fit(X(a), y)
        line = m.predict(X(a2)); lines.append(line)
        out.append(((y2 < line - 1e-9).mean() + 0.5 * (np.abs(y2 - line) <= 1e-9).mean()))
    return out, np.array(lines)

def age_groups(a, y, a2, y2):
    """Conventional norms: the centiles of the children of the same year of age (neighbouring years added while a group has under 30)."""
    lines = np.zeros((len(Q), len(a2)))
    for year in np.unique(a2):
        reach = 0
        while (np.abs(a - year) <= reach).sum() < 30 and reach < 10:
            reach += 1
        lines[:, a2 == year] = np.quantile(y[np.abs(a - year) <= reach], Q)[:, None]
    return [((y2 < l - 1e-9).mean() + 0.5 * (np.abs(y2 - l) <= 1e-9).mean()) for l in lines], lines

def error(shares): return float(np.abs(np.array(shares) - Q).mean())

rng = np.random.default_rng(20261227)
everyone = rng.permutation(len(d))
test, pool = everyone[:700], everyone[700:]
bands = [age[test] <= 8, (age[test] > 8) & (age[test] <= 11), age[test] > 11]
rows = []
for n in (100, 300, 1000, len(pool)):
    for rep in range(1 if n == len(pool) else 20 if n <= 300 else 8):
        tr = pool if n == len(pool) else rng.choice(pool, n, replace=False)
        for name, col in M.items():
            y = col.to_numpy(float); ok_tr, ok_te = np.isfinite(y[tr]), np.isfinite(y[test])
            a, yy, a2, y2 = age[tr][ok_tr], y[tr][ok_tr], age[test], y[test]
            for method, fit in (('current: two curves, bell shape', current), ('two curves after reshaping the values', changed_first), ('growth-chart method (LMS)', lms)):
                try:
                    zf = fit(a, yy)
                    shares, z = below_z(zf, a2, y2)
                    by_band = [error([(z[b] < q).mean() for q in ZQ]) for b in bands]
                    inside = float((np.abs(z) < 1.2815515655446004).mean()); under = float((z <= -1.2815515655446004).mean()); over = float((z >= 1.2815515655446004).mean())
                    gate = 0.70 <= inside <= 0.90 and max(under, over) <= 0.20 and min(under, over) >= 0.03
                    rows.append({'n': n, 'rep': rep, 'measure': name, 'method': method, 'error': error(shares), 'error_in_age_bands': float(np.mean(by_band)), 'passes_gate': gate, 'tail5': shares[0], 'tail95': 1 - shares[-1]})
                except Exception as e:
                    rows.append({'n': n, 'rep': rep, 'measure': name, 'method': method, 'error': np.nan, 'error_in_age_bands': np.nan, 'passes_gate': False, 'failed': str(e)[:80]})
            for method, fit in (('quantile regression', quantile_lines), ('centiles of each year of age', age_groups)):
                shares, lines = fit(a, yy, a2, y2)
                by_band = [error([((y2[b] < l[b] - 1e-9).mean() + 0.5 * (np.abs(y2[b] - l[b]) <= 1e-9).mean()) for l in lines]) for b in bands]
                rows.append({'n': n, 'rep': rep, 'measure': name, 'method': method, 'error': error(shares), 'error_in_age_bands': float(np.mean(by_band)), 'passes_gate': None, 'tail5': shares[0], 'tail95': 1 - shares[-1]})
    print('done', n, flush=True)
r = pd.DataFrame(rows)
r.to_csv(sys.argv[2] + '/age_norms_all_runs.csv', index=False)
t = r.groupby(['n', 'method']).agg(error=('error', 'mean'), error_in_age_bands=('error_in_age_bands', 'mean'), passes_gate=('passes_gate', lambda v: v.dropna().astype(float).mean() if v.notna().any() else np.nan), tail5=('tail5', 'mean'), tail95=('tail95', 'mean'), failed=('error', lambda v: v.isna().mean())).round(4).reset_index()
t.to_csv(sys.argv[2] + '/age_norms_summary.csv', index=False)
print(t.to_string())
skew = {k: float(stats.skew(v.dropna())) for k, v in M.items()}
m = r[r.n == r.n.max()].pivot_table(index='measure', columns='method', values='error').round(4); m['skew'] = pd.Series(skew).round(2)
m.to_csv(sys.argv[2] + '/age_norms_by_measure_all_children.csv'); print(m.to_string())
