"""Group differences and run-to-run repeatability of each measure, plus the ds003500 comparison."""
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from tournament import MEASURES, SEED


def hedges_g(a, b):
    a, b = a.dropna(), b.dropna()
    n, m = len(a), len(b)
    s = np.sqrt(((n - 1) * a.var() + (m - 1) * b.var()) / (n + m - 2))
    g = (a.mean() - b.mean()) / s * (1 - 3 / (4 * (n + m) - 9))
    se = np.sqrt((n + m) / (n * m) + g ** 2 / (2 * (n + m)))
    return g, g - 1.96 * se, g + 1.96 * se


def repeatability(runs, measure):
    """One-way random-effects ICC for a single run, allowing unequal numbers of runs."""
    d = runs.dropna(subset=[measure]).groupby('child').filter(lambda g: len(g) > 1)
    g = d.groupby('child')[measure]
    k, n = g.size(), d.child.nunique()
    k0 = (k.sum() - (k ** 2).sum() / k.sum()) / (n - 1)
    between = (k * (g.mean() - d[measure].mean()) ** 2).sum() / (n - 1)
    within = ((d[measure] - g.transform('mean')) ** 2).sum() / (k.sum() - n)
    return (between - within) / (between + (k0 - 1) * within)


def repeatability_interval(runs, measure, draws=300):
    rng, by_child = np.random.default_rng(SEED), dict(list(runs.groupby('child')))
    kids, vals = list(by_child), []
    for _ in range(draws):
        pick = rng.choice(kids, len(kids))
        vals.append(repeatability(pd.concat([by_child[c].assign(child=i) for i, c in enumerate(pick)]), measure))
    return np.nanpercentile(vals, [2.5, 97.5])


def blocks(root):
    """ds003500 children (under 18): block-average reaction time and errors."""
    p = pd.read_csv(root / 'participants.tsv', sep='\t')
    year = lambda s: pd.to_numeric(s.str[:4], errors='coerce')
    p['age'] = year(p.a_date.fillna(p.b_date)) - year(p.birthdate_shifted)
    rows = []
    for f in root.glob('sub-*/**/*_events.tsv'):
        t = pd.read_csv(f, sep='\t')
        rt = pd.to_numeric(t.response_time_avg, errors='coerce').replace(0, np.nan)
        ok, bad = pd.to_numeric(t.correct_total, errors='coerce').sum(), pd.to_numeric(t.errors_total, errors='coerce').sum()
        rows.append(dict(child=re.search('sub-[^_/]+', f.name)[0], task=re.search('task-([^_]+)', f.name)[1],
                         rt=rt.mean(), rt_variation=rt.std() / rt.mean(), errors=bad / (ok + bad) if ok + bad else np.nan))
    d = pd.DataFrame(rows).merge(p[p.age < 18], left_on='child', right_on='participant_id')
    cols = ['rt', 'rt_variation', 'errors']
    d[cols] -= d.groupby('task')[cols].transform('mean')
    return d.groupby('child').agg({**dict.fromkeys(cols, 'mean'), 'adhd': 'first', 'age': 'first'})


if __name__ == '__main__':
    folder, data = Path(sys.argv[1]), Path(sys.argv[2])
    rows = []
    for study in ('wm', 'stop'):
        t, r = pd.read_csv(folder / f'{study}_children.csv'), pd.read_csv(folder / f'{study}_runs.csv')
        for m in MEASURES:
            g, lo, hi = hedges_g(t[t.adhd == 1][m], t[t.adhd == 0][m])
            ilo, ihi = repeatability_interval(r, m)
            rows.append(dict(study=study, measure=m, g=g, g_low=lo, g_high=hi, icc=repeatability(r, m), icc_low=ilo, icc_high=ihi))
    pd.DataFrame(rows).to_csv(folder / 'measures.csv', index=False)
    print(pd.DataFrame(rows).pivot(index='measure', columns='study', values=['g', 'icc']).round(2).to_string())
    b = blocks(data / 'ds003500')
    third = {c: hedges_g(b[b.adhd == 1][c], b[b.adhd == 0][c]) for c in ('rt', 'rt_variation', 'errors')}
    print(len(b), int(b.adhd.sum()), b.age.min(), b.age.max(), third)
    json.dump({'children': len(b), 'adhd': int(b.adhd.sum()), 'g': third}, open(folder / 'third_study.json', 'w'), indent=1)
