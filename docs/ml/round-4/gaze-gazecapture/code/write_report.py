"""Writes report.md from the tables. Usage: write_report.py <report folder>"""
import sys, json, pandas as pd
D = sys.argv[1]; T = D + '/tables/'
W = pd.read_csv(T + 'all_metrics_webcam.csv'); P = pd.read_csv(T + 'all_metrics_phones_tablets.csv'); N = pd.read_csv(T + 'webgazer_development_without_calibration.csv')
G = pd.read_csv(T + 'gap_to_best.csv'); C = pd.read_csv(T + 'checks.csv'); H = pd.read_csv(T + 'checks_phones_tablets_by_how_held.csv'); PP = pd.read_csv(T + 'per_person.csv')
# the csv files hold 4 decimals; take the unrounded value from results.json so that 0.87446 prints as 87.4%, not 87.5%
EXACT = {}
def walk(o):
    if isinstance(o, dict): [walk(v) for v in o.values()]
    elif isinstance(o, list): [walk(v) for v in o]
    elif isinstance(o, float): EXACT[round(o, 4)] = o
walk(json.load(open(T + 'results.json')))
pc = lambda v: f'{100 * EXACT.get(round(float(v), 4), float(v)):.1f}%'
def webcam_table():
    out = ['| Model | Trained on | Development, 33 people | Locked, 11 people | Macro F1 | AUROC | Log loss | Error, cm | Left / middle / right | No calibration (development) |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |']
    d = W[(W.dataset == 'webgazer') & (W.part == 'development')]; l = W[(W.dataset == 'webgazer') & (W.part == 'locked_test')].set_index(['model', 'trained_on']); n = N.set_index(['model', 'trained_on'])
    for _, r in d.iterrows():
        k = (r.model, r.trained_on); q = l.loc[k]; nc = pc(n.loc[k].macro_accuracy) if k in n.index else 'not scored'
        name = f'**{r.model}**' if r.winner else r.model
        out.append(f"| {name} | {r.trained_on} | {pc(r.macro_accuracy)} ({pc(r.macro_accuracy_low)} to {pc(r.macro_accuracy_high)}) | {pc(q.macro_accuracy)} ({pc(q.macro_accuracy_low)} to {pc(q.macro_accuracy_high)}) | {r.macro_f1:.2f} / {q.macro_f1:.2f} | {r.auroc:.2f} / {q.auroc:.2f} | {r.log_loss:.2f} / {q.log_loss:.2f} | {r.error_cm:.1f} / {q.error_cm:.1f} | {pc(r.columns_only)} / {pc(q.columns_only)} | {nc} |")
    return '\n'.join(out)
def phone_table():
    out = ['| Model | Trained on | Phones: error, cm | Phones: 9 zones | Phones: left / middle / right | Tablets: error, cm | Tablets: 9 zones | Tablets: left / middle / right |', '| --- | --- | --- | --- | --- | --- | --- | --- |']
    l = P[P.part.str.startswith('locked')]; ph = l[l.device == 'Phone']; tb = l[l.device == 'Tablet'].set_index(['model', 'trained_on'])
    for _, r in ph.iterrows():
        t = tb.loc[(r.model, r.trained_on)]
        out.append(f"| {r.model} | {r.trained_on} | {r.error_cm:.2f} | {pc(r.macro_accuracy)} ({pc(r.macro_accuracy_low)} to {pc(r.macro_accuracy_high)}) | {pc(r.columns_only)} | {t.error_cm:.2f} | {pc(t.macro_accuracy)} ({pc(t.macro_accuracy_low)} to {pc(t.macro_accuracy_high)}) | {pc(t.columns_only)} |")
    return '\n'.join(out), sorted(l.part.unique())
def gap_table():
    out = ['| Model, simplest first | Variant that stands for it | Gap to the highest score, 95% interval | Counts as level |', '| --- | --- | --- | --- |']
    for _, r in G.iterrows(): out.append(f"| {r.model} | {r.stands_with} | {100 * r.gap_low:+.1f} to {100 * r.gap_high:+.1f} points | {'yes' if r.gap_low <= 0 <= r.gap_high else 'no'} |")
    return '\n'.join(out)
def simple(df, cols, heads, fmt):
    out = ['| ' + ' | '.join(heads) + ' |', '| ' + ' | '.join(['---'] * len(heads)) + ' |']
    for _, r in df.iterrows(): out.append('| ' + ' | '.join(fmt.get(c, str)(r[c]) for c in cols) + ' |')
    return '\n'.join(out)
mp = W[(W.dataset == 'mpiifacegaze')]; mpd = mp[mp.part == 'development'].set_index(['model', 'trained_on']); mpl = mp[mp.part == 'locked_test'].set_index(['model', 'trained_on'])
mrows = ['| Model | Trained on | Development, 11 people | Locked, 4 people |', '| --- | --- | --- | --- |']
for k in mpd.index:
    if k[0].startswith(('Small', 'Wider', 'Three')) and k in mpl.index: mrows.append(f'| {k[0]} | {k[1]} | {pc(mpd.loc[k].macro_accuracy)} | {pc(mpl.loc[k].macro_accuracy)} |')
ptab, parts = phone_table()
lk = PP[(PP.part == 'locked_test') & (PP.dataset == 'webgazer')].copy()
text = open(D + '/code/report_text.md').read()
text = text.replace('{{WEBCAM}}', webcam_table()).replace('{{PHONES}}', ptab).replace('{{GAPS}}', gap_table()).replace('{{MPII}}', '\n'.join(mrows))
text = text.replace('{{CHECKS}}', simple(C, ['part', 'check', 'people', 'looks', 'macro_accuracy'], ['Part', 'Group', 'People', 'Looks', 'Macro accuracy'], {'macro_accuracy': pc, 'part': lambda s: s.replace('_', ' ')}))
text = text.replace('{{HELD}}', simple(H, ['model', 'device', 'held', 'people', 'looks', 'macro_accuracy', 'error_cm'], ['Model', 'Device', 'How it was held', 'People', 'Looks', '9 zones', 'Error, cm'], {'macro_accuracy': pc, 'error_cm': lambda v: f'{v:.2f}', 'model': lambda s: s.replace(' / gc', ', GazeCapture only').replace(' / webcam', ', webcam only (in the app)')}))
text = text.replace('{{PEOPLE}}', simple(lk, ['person', 'setting', 'vision', 'looks', 'accuracy'], ['Person', 'Computer', 'Vision', 'Looks', 'Share of looks named right'], {'accuracy': lambda v: f'{100 * v:.0f}%', 'person': lambda s: s.replace('wg_', '')}))
assert '{{' not in text, text[text.index('{{'):][:40]
open(D + '/report.md', 'w').write(text); print('report written,', len(text), 'characters')
