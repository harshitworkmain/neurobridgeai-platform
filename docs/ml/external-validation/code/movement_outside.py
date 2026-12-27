"""Scores of the movement outside test (UCF101 squat and drumming clips). usage: movement_outside.py <clips csv> <out folder>"""
import sys
from pathlib import Path
import numpy as np, pandas as pd

d = pd.read_csv(sys.argv[1]); out = Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True); rng = np.random.default_rng(2026); rows = []
d['followed_enough'] = d.logistic_named.notna()
for shown, g in d.groupby('shown'):
    f = g[g.followed_enough]; groups = f.group.unique()
    for model in ('logistic', 'transformer'):
        for how, col in (('among all 11 moves', f'{model}_named'), ("among the 5 moves of the study's own session ('within a game')", f'{model}_named_within_game'), ('among the 8 moves the app asks for', f'{model}_named_among_app_moves')):
            if how.startswith('among the 8') and shown == 'Drumming':
                continue  # the app has no drumming move
            ok = (f[col] == shown).to_numpy(); by = {k: ok[(f.group == k).to_numpy()] for k in groups}
            boot = [np.concatenate([by[k] for k in rng.choice(groups, len(groups))]).mean() for _ in range(2000)]
            rows.append(dict(shown=shown, model={'logistic': 'logistic regression (in the app)', 'transformer': 'small transformer'}[model], choice=how, clips=len(g), clips_followed=len(f), videos=len(groups), named_right=float(ok.mean()),
                             low=float(np.quantile(boot, .025)), high=float(np.quantile(boot, .975)), named_most_often_instead=(f[col][~ok].value_counts().index[0] if (~ok).any() else '')))
r = pd.DataFrame(rows).round(4); r.to_csv(out / 'movement_outside.csv', index=False); d.to_csv(out / 'movement_outside_clips.csv', index=False)
conf = pd.concat({m: pd.crosstab(d[d.followed_enough].shown, d[d.followed_enough][f'{m}_named']) for m in ('logistic', 'transformer')}); conf.to_csv(out / 'movement_outside_confusion.csv')
pd.set_option('display.width', 250); print(r.to_string()); print(conf.to_string()); print(d.groupby('shown')[['pictures', 'followed', 'seconds']].median())
