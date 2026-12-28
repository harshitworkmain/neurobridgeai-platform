"""Reads what compare_versions.py saved and compares every version with the first one (the model as trained and tested).

    python analyse.py <folder with sounds_*.csv> <out csv> [reference name]

For each version and each study: flags changed at the app's cut-off, how far the chances moved, macro accuracy of both versions on the same sounds,
and the difference with a 95% interval from resampling speakers (2,000 times)."""
import glob, json, sys
from pathlib import Path

import numpy as np, pandas as pd

CUT = json.load(open(Path(__file__).resolve().parent / 'cut.json'))['cut']
d = pd.concat([pd.read_csv(f, dtype={'speaker': str, 'recording': str}) for f in sorted(glob.glob(sys.argv[1] + '/sounds_*.csv'))], ignore_index=True)
names = [c[7:] for c in d.columns if c.startswith('chance_')]; ref = sys.argv[3] if len(sys.argv) > 3 else names[0]
macro = lambda y, f: (f[y == 1].mean() + (~f[y == 0]).mean()) / 2


def interval(g, a, b, rng):
    """95% interval of macro(b) - macro(a) and of each alone, resampling speakers."""
    by = [x for _, x in g.groupby('speaker')]; out = []
    for _ in range(2000):
        s = pd.concat([by[i] for i in rng.integers(0, len(by), len(by))]); y = s.wrong.to_numpy()
        ma, mb = macro(y, (s[f'chance_{a}'] >= CUT).to_numpy()), macro(y, (s[f'chance_{b}'] >= CUT).to_numpy()); out.append((ma, mb, mb - ma))
    return np.percentile(np.array(out), [2.5, 97.5], axis=0).T


rows = []
groups = [(s, g) for s, g in d.groupby('source')]
if (d.child == 1).any():
    groups.append(('speechocean762, children under 16', d[(d.source == 'speechocean762') & (d.child == 1)]))
for source, g in groups:
    y = g.wrong.to_numpy(); fa = (g[f'chance_{ref}'] >= CUT).to_numpy()
    for v in names:
        fb = (g[f'chance_{v}'] >= CUT).to_numpy(); move = (g[f'chance_{v}'] - g[f'chance_{ref}']).abs(); (la, ha), (lb, hb), (ld, hd) = interval(g, ref, v, np.random.default_rng(0))
        took = g.groupby('recording')[f'took_{v}'].first() if f'took_{v}' in g else pd.Series([np.nan])
        rows.append(dict(study=source, version=v, speakers=g.speaker.nunique(), recordings=g.recording.nunique(), sounds=len(g), marked_wrong=int(y.sum()),
                         flags_changed=int((fa != fb).sum()), flags_changed_percent=round(100 * (fa != fb).mean(), 2), flagged=int(fb.sum()),
                         chance_moved_middle=float(move.median()), chance_moved_95_of_100=float(move.quantile(.95)), chance_moved_most=float(move.max()),
                         start_times_moved=int((g[f'start_{v}'] != g[f'start_{ref}']).sum()) if f'start_{v}' in g and f'start_{ref}' in g else '',
                         macro_accuracy=round(100 * macro(y, fb), 2), macro_low=round(100 * lb, 2), macro_high=round(100 * hb, 2),
                         difference_from_reference=round(100 * (macro(y, fb) - macro(y, fa)), 2), difference_low=round(100 * ld, 2), difference_high=round(100 * hd, 2),
                         finds_of_marked_wrong=round(100 * fb[y == 1].mean(), 1), clears_of_right=round(100 * (~fb[y == 0]).mean(), 1),
                         seconds_a_recording_one_thread=round(float(took.mean()), 2)))
out = pd.DataFrame(rows); out.to_csv(sys.argv[2], index=False)
print(out[['study', 'version', 'speakers', 'recordings', 'sounds', 'flags_changed', 'flags_changed_percent', 'chance_moved_most', 'macro_accuracy', 'difference_from_reference', 'difference_low', 'difference_high', 'seconds_a_recording_one_thread']].to_string(index=False))
