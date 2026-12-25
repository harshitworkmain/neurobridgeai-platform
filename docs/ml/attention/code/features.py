"""Turn trial files from the OpenNeuro attention studies into one row of measures per child."""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

FAST = 0.15  # seconds; quicker responses are treated as anticipations


def load_wm(root):
    """ds002424: 1-back (low load) and 2-back (high load) trials."""
    rows = []
    for path in sorted(Path(root).glob('sub-*/ses-T1/func/*_events.tsv')):
        t = pd.read_csv(path, sep='\t').sort_values('onset')
        t = t[t.trial_type.isin(['1-back', '2-back'])]
        task = re.search('task-([^_]+)', path.name)[1]
        rows.append(pd.DataFrame({
            'child': path.name.split('_')[0], 'run': task, 'context': task,
            'high': (t.trial_type == '2-back').to_numpy(),
            'rt': t.response_time.to_numpy(float), 'correct': t.accuracy.to_numpy(float),
        }))
    trials = pd.concat(rows, ignore_index=True)
    p = pd.read_csv(Path(root) / 'participants.tsv', sep='\t')
    info = pd.DataFrame({'child': p.participant_id, 'adhd': p.ADHD_diagnosis, 'age': p['age_ses-T1'],
                         'boy': (p.sex == 1).astype(int), 'medication': p.ADHD_medication.notna().astype(int)})
    return trials, info


def load_stop(root):
    """ds005899: certain go (low load) and uncertain go (high load) trials. Stop trials are left out."""
    rows = []
    for path in sorted(Path(root).rglob('*_events.tsv')):
        t = pd.read_csv(path, sep='\t').sort_values('onset')
        t = t[t.gng_id == 0]
        rows.append(pd.DataFrame({
            'child': re.search('sub-[^_]+', path.name)[0], 'run': path.name, 'context': 'stop',
            'high': (t.cue_id == 1).to_numpy(),
            'rt': t.rt.where(t.rt > 0).to_numpy(float), 'correct': t.correctness.to_numpy(float),
        }))
    trials = pd.concat(rows, ignore_index=True)
    p = pd.read_csv(Path(root) / 'participants.tsv', sep='\t')
    info = pd.DataFrame({'child': p.participant_id, 'adhd': p.ADHD, 'age': p.Age.astype(float),
                         'gender_code': p.Gender})
    return trials, info


def exgauss_tau(x):
    """Slow-tail size of an ex-Gaussian, by the method of moments."""
    skew = np.clip(((x - x.mean()) ** 3).mean() / x.std() ** 3, 0.01, 1.9)
    return x.std() * (skew / 2) ** (1 / 3)


def run_measures(r):
    out = {}
    ok = r.rt.notna()
    good = r[ok & (r.rt >= FAST)]
    for name, part in (('low', r[~r.high]), ('high', r[r.high])):
        answered = part[part.rt.notna()]
        g = answered[answered.rt >= FAST].rt
        out[f'median_rt_{name}'] = g.median()
        out[f'rt_variation_{name}'] = g.std() / g.mean() if len(g) > 5 else np.nan
        out[f'missed_{name}'] = part.rt.isna().mean()
        out[f'errors_{name}'] = 1 - answered.correct.mean()
    x = good.rt.to_numpy()
    if len(x) < 20:
        return out
    out['load_effect_rt'] = out['median_rt_high'] - out['median_rt_low']
    out['load_effect_errors'] = out['errors_high'] - out['errors_low']
    out['slow_tail'] = exgauss_tau(x)
    mad = np.median(np.abs(x - np.median(x)))
    out['lapses'] = (x > np.median(x) + 3 * 1.4826 * mad).mean()
    out['too_fast'] = (r.rt[ok] < FAST).mean()
    out['trial_to_trial'] = np.sqrt(np.mean(np.diff(x) ** 2)) / x.mean()
    out['drift'] = np.polyfit(np.linspace(0, 1, len(x)), x, 1)[0]
    prev = r.correct.shift(1).eq(0) & r.rt.shift(1).notna()
    after = r[prev & ok & (r.rt >= FAST)].rt
    out['slowing_after_error'] = after.mean() - x.mean() if len(after) >= 3 else np.nan
    return out


def child_table(trials, info):
    """Average each measure over runs, after removing how hard each task is for everyone."""
    runs = pd.DataFrame([{'child': c, 'run': k, 'context': g.context.iloc[0], **run_measures(g)}
                         for (c, k), g in trials.groupby(['child', 'run'])])
    names = [c for c in runs.columns if c not in ('child', 'run', 'context')]
    runs[names] = runs[names] - runs.groupby('context')[names].transform('mean')
    per_child = runs.groupby('child')[names].mean().reset_index()
    return info.merge(per_child, on='child', validate='one_to_one'), runs, names


if __name__ == '__main__':
    data, out = Path(sys.argv[1]), Path(sys.argv[2])
    for name, loader, folder in (('wm', load_wm, 'ds002424'), ('stop', load_stop, 'ds005899')):
        trials, info = loader(data / folder)
        table, runs, names = child_table(trials, info)
        table.to_csv(out / f'{name}_children.csv', index=False)
        runs.to_csv(out / f'{name}_runs.csv', index=False)
        print(name, 'children', len(table), 'trials', len(trials), 'measures', len(names),
              'missing', table[names].isna().sum()[lambda s: s > 0].to_dict())
