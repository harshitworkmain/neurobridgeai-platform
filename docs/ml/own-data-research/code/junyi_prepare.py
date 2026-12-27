"""Junyi Academy practice log (Kaggle, CC BY-NC-SA 4.0, no login) turned into 'rounds' of the same shape as the platform's rounds.

A round = one child's unbroken work on one exercise. A sitting = rounds less than 30 minutes apart. The log's times are rounded
to 15 minutes, so the order of rounds that start in the same quarter of an hour is not known and is left as the file has it.
Writes one table with the inputs and the label of three questions:
  stop   - does the child leave after this round? (inputs known before the round: the shape of the break predictor)
  hint   - was a hint used in the round? (inputs: the rhythm of the round, nothing that counts right answers: the shape of the round checker)
  band   - was the round too hard (<50% right), about right, or too easy (>=85%)? (inputs: difficulty, the round before, experience, school grade: the shape of the level chooser)
"""
import sys, zipfile
import numpy as np, pandas as pd

src, out, n_children, seed = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
z = zipfile.ZipFile(src)
users = pd.read_csv(z.open('Info_UserData.csv'), usecols=['uuid', 'user_grade'])
content = pd.read_csv(z.open('Info_Content.csv'), usecols=['ucid', 'difficulty'])
content['difficulty'] = content['difficulty'].map({'easy': 1, 'normal': 2, 'hard': 3})
keep = set(users['uuid'].sample(n_children, random_state=seed))
parts = []
cols = ['timestamp_TW', 'uuid', 'ucid', 'problem_number', 'is_correct', 'total_sec_taken', 'total_attempt_cnt', 'used_hint_cnt', 'level']
for chunk in pd.read_csv(z.open('Log_Problem.csv'), usecols=cols, chunksize=2_000_000):
    parts.append(chunk[chunk['uuid'].isin(keep)])
log = pd.concat(parts, ignore_index=True)
log['t'] = ((pd.to_datetime(log['timestamp_TW'].str.slice(0, 19)) - pd.Timestamp('2018-01-01')) / pd.Timedelta(minutes=1)).round().astype(np.int64)  # minutes
log['row'] = np.arange(len(log))
log = log.sort_values(['uuid', 'ucid', 't', 'problem_number'], kind='stable')
new = (log['uuid'] != log['uuid'].shift()) | (log['ucid'] != log['ucid'].shift()) | (log['t'] - log['t'].shift() > 15)
log['round'] = new.cumsum()
sec = log['total_sec_taken'].clip(1, 600).astype(float)
log['sec'] = sec
g = log.groupby('round', sort=False)
r = g.agg(child=('uuid', 'first'), ucid=('ucid', 'first'), start=('t', 'min'), end=('t', 'max'), n=('row', 'size'), success=('is_correct', 'mean'),
          sec_median=('sec', 'median'), sec_max=('sec', 'max'), sec_q1=('sec', lambda v: v.quantile(0.25)), sec_q3=('sec', lambda v: v.quantile(0.75)),
          attempts=('total_attempt_cnt', 'mean'), hints=('used_hint_cnt', 'sum'), level=('level', 'first'), first_row=('row', 'min')).reset_index(drop=True)
r = r.merge(users.rename(columns={'uuid': 'child', 'user_grade': 'grade'}), on='child').merge(content, on='ucid')
r = r.sort_values(['child', 'start', 'end', 'first_row'], kind='stable').reset_index(drop=True)
first = r['child'] != r['child'].shift()
gap = r['start'] - r['end'].shift()
r['new_sitting'] = first | (gap > 30)
r['sitting'] = r['new_sitting'].cumsum()
r['poor'] = (r['success'] < 0.5).astype(int)
s = r.groupby('sitting', sort=False)
r['sitting_rounds'] = s.cumcount()
r['sitting_minutes'] = r['start'] - s['start'].transform('first')
r['sitting_poor'] = s['poor'].cumsum() - r['poor']
r['last_poor'] = s['poor'].shift()
same = (r['ucid'] == r['ucid'].shift()) & ~r['new_sitting']
run = np.zeros(len(r), dtype=int)
for i in np.flatnonzero(same.values):
    run[i] = run[i - 1] + 1
r['same_run'] = run
r['stop'] = (r['sitting'] != r['sitting'].shift(-1)).astype(int)
r['hint'] = (r['hints'] > 0).astype(int)
r['sec_spread'] = (r['sec_q3'] - r['sec_q1']) / r['sec_median']
c = r.groupby('child', sort=False)
r['rounds_before'] = c.cumcount().clip(upper=20)
r['last_difficulty'] = c['difficulty'].shift()
r['last_success'] = c['success'].shift()
r['step'] = r['difficulty'] - r['last_difficulty']
r['band'] = np.where(r['success'] < 0.5, 'hard', np.where(r['success'] < 0.85, 'right', 'easy'))
# What the child did before (for the families that may use the child's own history): the share of earlier rounds after which the child left
r['own_rounds'] = c.cumcount()
r['own_stops'] = c['stop'].cumsum() - r['stop']
r['own_hints'] = c['hint'].cumsum() - r['hint']
r.drop(columns=['ucid', 'first_row', 'sec_q1', 'sec_q3', 'new_sitting']).to_pickle(out)
print(len(log), 'attempts ->', len(r), 'rounds of', r['child'].nunique(), 'children;', r['sitting'].nunique(), 'sittings; stop', r['stop'].mean().round(3), 'hint', r['hint'].mean().round(3), r['band'].value_counts(normalize=True).round(3).to_dict(), 'grades', r['grade'].value_counts().sort_index().to_dict())
