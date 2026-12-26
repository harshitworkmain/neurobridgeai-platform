"""Figures, tables and report.md for the second speech round."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import precision_recall_curve, roc_curve

BLUE, ORANGE, INK, GREY = '#257de0', '#f47230', '#1a1a1a', '#5f5f5f'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': GREY,
                     'axes.labelcolor': INK, 'text.color': INK, 'savefig.dpi': 300, 'savefig.bbox': 'tight', 'legend.frameon': False, 'pdf.fonttype': 42})
folder, out = Path(sys.argv[1]), Path(sys.argv[2])
(out / 'figures').mkdir(parents=True, exist_ok=True); (out / 'tables').mkdir(exist_ok=True)
r, d = json.load(open(folder / 'results.json')), pd.read_pickle(folder / 'predictions.pkl')
win, names, old = r['winner'], r['models'], r['models'][0]
parts = {'development': ('train', 'Development (cross-validated)', BLUE), 'locked_test': ('test', 'Locked test (new speakers)', ORANGE)}
short = lambda n: n.replace(' (each sound alone)', '')


def save(fig, name):
    for e in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{e}')
    plt.close(fig)


rows = [{'part': p, 'group': g, 'model': n, 'winner': n == win, **{k: round(v, 4) if isinstance(v, float) else v for k, v in r[p][n][g].items()}} for p in parts for g in ('all', 'children') for n in names]
pd.DataFrame(rows).to_csv(out / 'tables' / 'all_metrics.csv', index=False)
pd.DataFrame([{'part': p, 'group': g, 'model': n, 'answer': a, 'says_wrong': round(r[p][n][g][x], 1), 'says_right': round(r[p][n][g][z], 1)} for p in parts for g in ('all', 'children') for n in names
              for a, x, z in (('wrong', 'true_yes', 'missed_yes'), ('right', 'false_yes', 'true_no'))]).to_csv(out / 'tables' / 'confusion_matrices.csv', index=False)
pd.DataFrame([{'check': k, **{a: round(b, 4) if isinstance(b, float) else b for a, b in v.items()}} for k, v in r['checks'].items()]).to_csv(out / 'tables' / 'checks.csv', index=False)
json.dump(r, open(out / 'tables' / 'results.json', 'w'), indent=1)
d.round(4).to_csv(out / 'tables' / 'predictions.csv', index=False)
roc = []
for p, (key, _, _) in parts.items():
    k = d.part == key
    for n in names:
        f, t, th = roc_curve(d.wrong[k], d[n][k]); step = max(1, len(f) // 400)
        roc += [{'part': p, 'model': n, 'false_alarm_rate': a, 'hit_rate': b, 'cut_off': min(c, 1)} for a, b, c in zip(f[::step], t[::step], th[::step])]
pd.DataFrame(roc).round(4).to_csv(out / 'tables' / 'roc_points.csv', index=False)

# 1 every model, all speakers and children
fig, axes = plt.subplots(1, 2, figsize=(11, .42 * len(names) + 1.3), sharey=True)
for ax, g in zip(axes, ('all', 'children')):
    for i, n in enumerate(names):
        for j, (p, (_, label, colour)) in enumerate(parts.items()):
            s, yy = r[p][n][g], i + (j - .5) * .28
            ax.plot([max(s['macro_accuracy_low'], .45), s['macro_accuracy_high']], [yy, yy], color=colour, lw=2, solid_capstyle='round'); ax.plot(s['macro_accuracy'], yy, 'o', color=colour, ms=6, label=label if i == 0 else None)
            ax.text(1.03 + j * .09, yy, f"{s['macro_accuracy']:.2f}", va='center', fontsize=7.5, color=colour)
    ax.axvline(.5, color=GREY, ls=':', lw=1); ax.axvline(.9, color=GREY, ls='--', lw=.8); ax.set_xlim(.45, 1.21); ax.set_xticks(np.arange(.5, 1.01, .1))
    ax.set_xlabel('Macro accuracy, with 95% interval (dotted: chance, dashed: the 90% target)'); ax.set_title('All speakers' if g == 'all' else 'Children under 16 only', loc='left', fontsize=9)
    ax.set_yticks(range(len(names))); ax.set_yticklabels([f'{short(n)} (winner)' if n == win else short(n) for n in names]); ax.tick_params(length=0, axis='y')
axes[0].invert_yaxis(); axes[0].legend(loc='upper center', bbox_to_anchor=(1.05, -.2), ncol=2); save(fig, '1_macro_accuracy_all_models')

# 2 ROC curves
fig, axes = plt.subplots(1, 2, figsize=(9, 4.4))
for ax, (p, (key, label, colour)) in zip(axes, parts.items()):
    k = d.part == key
    for n in names:
        f, t, _ = roc_curve(d.wrong[k], d[n][k])
        ax.plot(f, t, color=colour if n == win else INK if n == old else '#c4c4c4', lw=2 if n == win else 1.2 if n == old else .9, ls='--' if n == old else '-', zorder=3 if n in (win, old) else 1,
                label=f"{short(n)} (AUROC {r[p][n]['all']['auroc']:.2f})" if n in (win, old) else None)
    ax.plot([0, 1], [0, 1], color=GREY, ls=':', lw=1); ax.set_aspect('equal'); ax.set_xlabel('False alarm rate'); ax.set_ylabel('Hit rate'); ax.set_title(label + ' (other models in grey)', loc='left', fontsize=9); ax.legend(loc='lower right', fontsize=8)
fig.tight_layout(); save(fig, '2_roc_curves')

# 3 confusion matrices of the winner
panels = [('development', 'all', 'Development, all speakers', 'Blues'), ('locked_test', 'all', 'Locked test, all speakers', 'Oranges'), ('locked_test', 'children', 'Locked test, children', 'Oranges')]
fig, axes = plt.subplots(1, 3, figsize=(10.5, 3.3))
for ax, (p, g, title, cmap) in zip(axes, panels):
    s = r[p][win][g]; m = np.array([[s['true_yes'], s['missed_yes']], [s['false_yes'], s['true_no']]]); share = m / m.sum(1, keepdims=True)
    ax.imshow(share, cmap=cmap, vmin=0, vmax=1)
    for i in range(2):
        for j in range(2):
            ax.text(j, i, f'{m[i, j]:,.0f}\n{share[i, j]:.0%}', ha='center', va='center', color='white' if share[i, j] > .55 else INK, fontsize=10)
    ax.set_xticks([0, 1]); ax.set_xticklabels(['says wrong', 'says right']); ax.set_yticks([0, 1]); ax.set_yticklabels(['wrong', 'right'], rotation=90, va='center'); ax.tick_params(length=0)
    ax.set_title(f"{title}\nmacro accuracy {s['macro_accuracy']:.0%}", loc='left', fontsize=9)
    for sp in ax.spines.values():
        sp.set_visible(False)
fig.tight_layout(); save(fig, '3_confusion_matrices_winner')

# 4 winner in detail
fig, axes = plt.subplots(1, 3, figsize=(12, 3.6)); trade = []
for p, (key, label, colour) in parts.items():
    k = (d.part == key).to_numpy(); yv, pv, cut = d.wrong[k].to_numpy(), d[win][k].to_numpy(), r['cut'][win]
    a, b, _ = precision_recall_curve(yv, pv); axes[0].plot(b, a, color=colour, lw=2, label=label)
    q = pd.qcut(pv, 10, duplicates='drop'); g = pd.DataFrame({'p': pv, 'y': yv}).groupby(q, observed=True).mean(); axes[1].plot(g.p, g.y, 'o-', color=colour, lw=2, ms=5)
    order = np.argsort(-np.abs(np.log(pv / (1 - pv) + 1e-9) - np.log(cut / (1 - cut)))); xs, ys = [], []
    for m in np.linspace(.2, 1, 41):
        i = order[:int(m * len(yv))]; c = pv[i] >= cut; xs.append(m); ys.append((c[yv[i] == 1].mean() + (~c[yv[i] == 0]).mean()) / 2)
    axes[2].plot(xs, ys, color=colour, lw=2); trade += [{'part': p, 'share_answered': x, 'macro_accuracy_when_answering': v} for x, v in zip(xs, ys)]
axes[0].set(xlabel='Share of wrong sounds found (recall)', ylabel='Share of flags that are right (precision)', ylim=(0, 1.02)); axes[0].set_title('Precision and recall', loc='left', fontsize=9)
axes[1].plot([0, 1], [0, 1], color=GREY, ls=':', lw=1); axes[1].set(xlabel='Predicted chance of "wrong"', ylabel='Share that really are wrong'); axes[1].set_title('Calibration, ten equal groups', loc='left', fontsize=9)
axes[2].axhline(.9, color=GREY, ls='--', lw=.8); axes[2].set(xlabel='Share of sounds answered (the rest: "not sure")', ylabel='Macro accuracy when answering', ylim=(.5, 1.02)); axes[2].set_title('"Not sure" trade-off (dashed: the 90% target)', loc='left', fontsize=9)
axes[0].legend(loc='upper center', bbox_to_anchor=(1.7, -.2), ncol=2); save(fig, '4_winner_detail'); pd.DataFrame(trade).round(4).to_csv(out / 'tables' / 'not_sure_tradeoff.csv', index=False)

# 5 each sound, round one against round two (locked test)
k = d[d.part == 'test']; rows = []
for s, g in k.groupby('sound'):
    if g.wrong.sum() >= 15:
        acc = lambda n: ((g[n][g.wrong == 1] >= r['cut'][n]).mean() + (g[n][g.wrong == 0] < r['cut'][n]).mean()) / 2
        rows.append({'sound': s, 'wrong': int(g.wrong.sum()), 'round_one': acc(old), 'round_two': acc(win)})
S = pd.DataFrame(rows).sort_values('round_two', ascending=False).reset_index(drop=True); S.round(4).to_csv(out / 'tables' / 'by_sound_locked_test.csv', index=False)
fig, ax = plt.subplots(figsize=(7.5, .26 * len(S) + 1))
for i, x in S.iterrows():
    ax.plot([x.round_one, x.round_two], [i, i], color='#c4c4c4', lw=2, zorder=1)
ax.scatter(S.round_one, S.index, color=INK, s=22, zorder=2, label='Round one (each sound alone)'); ax.scatter(S.round_two, S.index, color=ORANGE, s=34, zorder=3, label=f'Round two ({short(win).lower()})')
ax.axvline(.9, color=GREY, ls='--', lw=.8); ax.set_yticks(S.index); ax.set_yticklabels([f'{x.sound} ({x.wrong} wrong)' for x in S.itertuples()]); ax.invert_yaxis(); ax.tick_params(length=0, axis='y')
ax.set_xlabel('Macro accuracy on the locked test, sounds with 15 or more wrong (dashed: the 90% target)'); ax.legend(loc='upper center', bbox_to_anchor=(.45, -.1), ncol=2); save(fig, '5_each_sound_round_one_and_two')
print('figures and tables written')
