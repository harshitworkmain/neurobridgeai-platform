"""Figures and tables for the named-moves tournament."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import confusion_matrix, roc_curve

from tournament import ACTIVITIES, K, SETS, SIMPLEST_FIRST, within

BLUE, ORANGE, INK, GREY = '#257de0', '#f47230', '#1a1a1a', '#5f5f5f'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': GREY,
                     'axes.labelcolor': INK, 'text.color': INK, 'savefig.dpi': 300, 'savefig.bbox': 'tight', 'legend.frameon': False, 'pdf.fonttype': 42})
folder, out = Path(sys.argv[1]), Path(sys.argv[2])
(out / 'figures').mkdir(parents=True, exist_ok=True); (out / 'tables').mkdir(exist_ok=True)
r, z, clips = json.load(open(folder / 'results.json')), np.load(folder / 'predictions.npz'), pd.read_csv(folder / 'clips.csv', dtype={'child': str})
win, names, parts = r['winner'], r['models'], {'development': ('dev', 'Development (cross-validated)', BLUE), 'locked_test': ('locked', 'Locked test (new children)', ORANGE)}
y, sets = clips.y.to_numpy(), clips.group.to_numpy()


def save(fig, name):
    for e in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{e}')
    plt.close(fig)


keys = ['clips', 'macro_accuracy', 'macro_accuracy_low', 'macro_accuracy_high', 'macro_accuracy_within_group', 'within_low', 'within_high', 'accuracy', 'accuracy_within_group', 'macro_f1', 'auroc', 'log_loss']
pd.DataFrame([{'part': p, 'model': n, 'winner': n == win, **{k: round(r[p][n][k], 4) for k in keys}} for p in parts for n in names]).to_csv(out / 'tables' / 'all_metrics.csv', index=False)
pd.DataFrame([{'part': p, 'model': n, 'activity': a, 'share_named_right': round(v, 4), 'share_named_right_within_group': round(r[p][n]['by_activity_within_group'][a], 4)}
              for p in parts for n in names for a, v in r[p][n]['by_activity'].items()]).to_csv(out / 'tables' / 'metrics_by_activity.csv', index=False)
pd.DataFrame([{'check': k, **{a: (round(b, 4) if isinstance(b, float) else b) for a, b in v.items() if a in keys + ['children']}} for k, v in r['checks'].items()]).to_csv(out / 'tables' / 'checks.csv', index=False)
json.dump(r, open(out / 'tables' / 'results.json', 'w'), indent=1)
rows, cm, roc = [], [], []
for p, (key, _, _) in parts.items():
    idx = z[key]
    for n in names:
        P = z[f'{key}_{n}']; call, inside = P.argmax(1), within(P, sets[idx]).argmax(1)
        rows.append(pd.DataFrame({'part': p, 'clip': clips['clip'][idx].to_numpy(), 'child': clips.child[idx].to_numpy(), 'group': sets[idx], 'model': n, 'true_activity': np.array(ACTIVITIES)[y[idx]],
                                  'model_says': np.array(ACTIVITIES)[call], 'model_says_within_group': np.array(ACTIVITIES)[inside], **{f'chance_{a}': P[:, k].round(4) for k, a in enumerate(ACTIVITIES)}}))
        m = confusion_matrix(y[idx], call, labels=range(K))
        cm += [{'part': p, 'model': n, 'true_activity': ACTIVITIES[i], **{f'says_{a}': int(m[i, j]) for j, a in enumerate(ACTIVITIES)}} for i in range(K)]
        if n == win:
            for k, a in enumerate(ACTIVITIES):
                f, t, _ = roc_curve(y[idx] == k, P[:, k]); roc += [{'part': p, 'activity': a, 'false_alarm_rate': u, 'hit_rate': v} for u, v in zip(f, t)]
pd.concat(rows).to_csv(out / 'tables' / 'predictions.csv', index=False); pd.DataFrame(cm).to_csv(out / 'tables' / 'confusion_matrices.csv', index=False)
pd.DataFrame(roc).round(4).to_csv(out / 'tables' / 'roc_points_winner.csv', index=False)

# 1 macro accuracy of every model, over all 11 moves and within the group
fig, axes = plt.subplots(1, 2, figsize=(10, .42 * len(names) + 1.3), sharey=True)
for ax, (key, lo, hi, title) in zip(axes, (('macro_accuracy', 'macro_accuracy_low', 'macro_accuracy_high', 'Choosing among all 11 moves'), ('macro_accuracy_within_group', 'within_low', 'within_high', "Choosing among the moves of the clip's own group"))):
    for i, n in enumerate(names):
        for j, (p, (_, label, colour)) in enumerate(parts.items()):
            s, yy = r[p][n], i + (j - .5) * .28
            ax.plot([max(s[lo], .05), s[hi]], [yy, yy], color=colour, lw=2, solid_capstyle='round'); ax.plot(s[key], yy, 'o', color=colour, ms=6, label=label if i == 0 else None)
            ax.text(1.04 + j * .1, yy, f'{s[key]:.2f}', va='center', fontsize=7.5, color=colour)
    ax.set_xlim(.05, 1.25); ax.set_xticks(np.arange(.2, 1.01, .2)); ax.set_xlabel('Macro accuracy, with 95% interval'); ax.set_title(title, loc='left', fontsize=9)
    ax.set_yticks(range(len(names))); ax.set_yticklabels([f'{n} (winner)' if n == win else n for n in names]); ax.tick_params(length=0, axis='y')
axes[0].invert_yaxis(); axes[0].legend(loc='upper center', bbox_to_anchor=(1.05, -.22), ncol=2); save(fig, '1_macro_accuracy_all_models')

# 2 confusion matrices of the winner
fig, axes = plt.subplots(1, 2, figsize=(13, 6))
for ax, (p, (key, label, colour)) in zip(axes, parts.items()):
    idx = z[key]; m = confusion_matrix(y[idx], z[f'{key}_{win}'].argmax(1), labels=range(K)); share = m / np.maximum(m.sum(1, keepdims=True), 1)
    ax.imshow(share, cmap='Blues' if p == 'development' else 'Oranges', vmin=0, vmax=1)
    for i in range(K):
        for j in range(K):
            if m[i, j]:
                ax.text(j, i, m[i, j], ha='center', va='center', color='white' if share[i, j] > .55 else INK, fontsize=7.5)
    ax.set_xticks(range(K)); ax.set_xticklabels(ACTIVITIES, rotation=45, ha='right'); ax.set_yticks(range(K)); ax.set_yticklabels(ACTIVITIES if ax is axes[0] else [])
    ax.set_title(f"{label}: {win}, macro accuracy {r[p][win]['macro_accuracy']:.0%}\nrows: the true move, columns: what the model says (clips)", loc='left', fontsize=9); ax.tick_params(length=0)
    for b in (3.5, 7.5):
        ax.axhline(b, color='white', lw=2); ax.axvline(b, color='white', lw=2)
    for sp in ax.spines.values():
        sp.set_visible(False)
fig.tight_layout(); save(fig, '2_confusion_matrices_winner')

# 3 each move
fig, ax = plt.subplots(figsize=(8, 4.6))
for j, (p, (_, label, colour)) in enumerate(parts.items()):
    v = [r[p][win]['by_activity_within_group'].get(a, np.nan) for a in ACTIVITIES]
    ax.barh(np.arange(K) + (j - .5) * .38, v, .34, color=colour, label=label)
    for i, x in enumerate(v):
        ax.text(x + .01, i + (j - .5) * .38, f'{x:.0%}', va='center', fontsize=7.5)
ax.set_yticks(range(K)); ax.set_yticklabels(ACTIVITIES); ax.invert_yaxis(); ax.set_xlim(0, 1.1); ax.set_xticks(np.arange(0, 1.01, .2)); ax.tick_params(length=0, axis='y')
ax.set_xlabel(f"Share of clips named correctly by the winner, choosing within the clip's own group"); ax.legend(loc='upper center', bbox_to_anchor=(.45, -.14), ncol=2); save(fig, '3_each_move')

# 4 ROC curves of the winner, each move against the rest
fig, axes = plt.subplots(1, 2, figsize=(10, 4.6))
shade = plt.get_cmap('tab20')
for ax, (p, (key, label, colour)) in zip(axes, parts.items()):
    idx = z[key]
    for k, a in enumerate(ACTIVITIES):
        if (y[idx] == k).any():
            f, t, _ = roc_curve(y[idx] == k, z[f'{key}_{win}'][:, k]); ax.plot(f, t, lw=1.4, color=shade(k), label=a)
    ax.plot([0, 1], [0, 1], color=GREY, ls=':', lw=1); ax.set_aspect('equal'); ax.set_xlabel('False alarm rate'); ax.set_ylabel('Hit rate'); ax.set_title(f"{label}\naverage AUROC {r[p][win]['auroc']:.2f}", loc='left', fontsize=9)
axes[1].legend(loc='center left', bbox_to_anchor=(1.02, .5), fontsize=8); save(fig, '4_roc_curves_winner')

# 5 checks
c = r['checks']; fig, ax = plt.subplots(figsize=(9.5, .42 * (len(c) + 1) + 1))
rows = [('All development clips', r['development'][win])] + list(c.items())
for i, (n, s) in enumerate(rows):
    ax.plot([s['within_low'], s['within_high']], [i, i], color=BLUE, lw=2, solid_capstyle='round'); ax.plot(s['macro_accuracy_within_group'], i, 'o', color=BLUE, ms=6); ax.text(1.03, i, f"{s['macro_accuracy_within_group']:.2f}", va='center', fontsize=8)
ax.set_yticks(range(len(rows))); ax.set_yticklabels([n if len(n) < 60 else 'Clips split at random (same children in training and test)' for n, _ in rows]); ax.invert_yaxis(); ax.set_xlim(.4, 1.1); ax.set_xticks(np.arange(.4, 1.01, .1)); ax.tick_params(length=0, axis='y')
ax.set_xlabel('Macro accuracy of the winner within the group, development, with 95% interval'); save(fig, '5_checks')
print('figures and tables written')
