"""Writes report.md of the play-data model research from the tables. usage: write_report.py <report folder>"""
import sys
import pandas as pd

D = sys.argv[1]; T = D + '/tables/'


def md(table, first, fmt='{:.3f}', cols=None):
    cols = list(table.columns) if cols is None else cols
    out = ['| ' + ' | '.join([first] + [f'{int(c):,}' if not isinstance(c, str) else c for c in cols]) + ' |', '| ' + ' | '.join(['---'] * (len(cols) + 1)) + ' |']
    for name, row in table.iterrows():
        out.append('| ' + ' | '.join([str(name)] + ['' if pd.isna(row[c]) else (fmt.format(row[c]) if not isinstance(row[c], str) else row[c]) for c in cols]) + ' |')
    return '\n'.join(out)


S = pd.read_csv(T + 'learning_curves_open_school_data.csv')
ORDER = ['logistic regression (in use now)', "logistic regression with the child's own earlier rate", 'additive model (logistic regression on smooth curves)', 'boosted trees', 'random forest', 'small neural network']
def curve(start, value='auroc'):
    g = S[S.question.str.startswith(start)]
    return g.pivot(index='family', columns='children', values=value).reindex([f for f in ORDER if f in set(g.family)])
text = open(D + '/code/report_text.md').read()
text = text.replace('{{STOP}}', md(curve('stop'), 'Model type \\ children learned from')).replace('{{HINT}}', md(curve('hint'), 'Model type \\ children learned from'))
band = curve('band'); runs = S[S.question.str.startswith('band')].groupby('children').runs.first()
text = text.replace('{{BAND}}', 'AUROC over the three bands, on 3,000 children the models never saw:\n\n' + md(band, 'Model type \\ children learned from') + '\n\n' + open(D + '/code/report_band_note.md').read().strip())
L = pd.read_csv(T + 'level_chooser.csv'); names = {'steady': 'Truth 1: levels evenly apart', 'uneven': 'Truth 2: uneven levels, children learn while playing', 'odd': 'Truth 3: one level out of order, children tire in a sitting'}
fam = ['three bands, logistic regression, weighted (current)', 'three bands, boosted trees, weighted', 'share right, straight-line model', 'ability and difficulty on one scale']
rows = []
for k, name in names.items():
    t = L[L.truth == k].pivot(index='family', columns='children', values='gain_points').reindex(fam); t.index = [f'{name}: {f}' for f in t.index]; rows.append(t)
text = text.replace('{{LEVEL}}', md(pd.concat(rows), 'Truth and model type \\ made-up children learned from', '{:+.1f}'))
P = pd.read_csv(T + 'personal_progress.csv'); tr = {'plain': 'Bell-shaped ups and downs', 'practice': 'Practice gain depends on the first score', 'uneven': 'Skewed measure'}
rules = ['reliable change index, practice gain taken off (in use now)', 'reliable change index without the practice gain taken off', 'regression-based change (first score and age)', 'regression-based change on rank-based normal scores']
out = ['| Truth | Rule | Flagged as a drop without change, 60 / 300 pairs | Flagged as a gain without change, 60 / 300 pairs | Real drops found, 60 / 300 pairs | Real gains found, 60 / 300 pairs |', '| --- | --- | --- | --- | --- | --- |']
for k, name in tr.items():
    for r in rules:
        a = P[(P.truth == k) & (P.rule == r) & (P.n == 60)].iloc[0]; b = P[(P.truth == k) & (P.rule == r) & (P.n == 300)].iloc[0]; pc = lambda c: f'{100 * a[c]:.0f}% / {100 * b[c]:.0f}%'
        out.append(f"| {name} | {r} | {pc('flagged_down_without_change')} | {pc('flagged_up_without_change')} | {pc('found_down')} | {pc('found_up')} |")
text = text.replace('{{PROGRESS}}', '\n'.join(out))
A = pd.read_csv(T + 'age_norms.csv'); methods = ['current: two curves, bell shape', 'two curves after reshaping the values', 'growth-chart method (LMS)', 'quantile regression', 'centiles of each year of age']
out = ['| Method | Centile error, from 100 / 300 / 1,000 / 2,944 children | Under the 5th centile / over the 95th, from 300 children | Measures passing the app\'s check, from 100 / 2,944 children |', '| --- | --- | --- | --- |']
for m in methods:
    g = A[A.method == m].set_index('n'); gate = 'not applicable' if g.passes_gate.isna().all() else f'{100 * g.passes_gate[100]:.0f}% / {100 * g.passes_gate[2944]:.0f}%'
    out.append(f"| {m} | {' / '.join(f'{g.error[n]:.3f}' for n in (100, 300, 1000, 2944))} | {100 * g.tail5[300]:.1f}% / {100 * g.tail95[300]:.1f}% | {gate} |")
text = text.replace('{{AGE}}', '\n'.join(out))
M = pd.read_csv(T + 'play_style_map.csv'); out = ['| Method | Children learned from | Share of the spread kept by 3 numbers | Age told from the 3 (share explained) | Label told from the 3 (AUROC) | Same map from other children |', '| --- | --- | --- | --- | --- | --- |']
for _, r in M.iterrows():
    out.append(f"| {r.method} | {int(r.n):,} | {r.kept:.2f} | {r.age:.2f} | {r.label:.2f} | {'' if pd.isna(r.same_again) else f'{r.same_again:.2f}'} |")
text = text.replace('{{MAP}}', '\n'.join(out)).replace('{{BAND_SHORT}}', open(D + '/code/report_band_short.md').read().strip())
assert '{{' not in text, text[text.index('{{'):][:40]
open(D + '/report.md', 'w').write(text); print('report written,', len(text), 'characters')
