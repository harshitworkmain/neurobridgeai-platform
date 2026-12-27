"""Tables (csv) and figures (png, pdf) for the play-data model research.

usage: figures.py <folder with the comparison outputs> <report folder>"""
import shutil, sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import pandas as pd

BLUE, ORANGE, GREEN, PURPLE, PINK, INK, GREY = '#257de0', '#f47230', '#1b9e77', '#7b61c4', '#c2528b', '#1a1a1a', '#5f5f5f'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': GREY, 'axes.labelcolor': INK, 'text.color': INK,
                     'savefig.dpi': 300, 'savefig.bbox': 'tight', 'legend.frameon': False, 'pdf.fonttype': 42})
src, out = Path(sys.argv[1]), Path(sys.argv[2]); (out / 'figures').mkdir(parents=True, exist_ok=True); (out / 'tables').mkdir(exist_ok=True)


def save(fig, name):
    for ext in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{ext}')
    plt.close(fig)


def lines(ax, table, colours, current, xlabel, ylabel, title, fmt='{:.2f}'):
    """One line for each row of `table` (columns = number of children). The model in use now is drawn in black."""
    for name, row in table.iterrows():
        row = row.dropna(); col = INK if name == current else colours[name]
        ax.plot(row.index, row.values, color=col, lw=2.4 if name == current else 1.8, marker='o', ms=4, label=name, zorder=3 if name == current else 2)
    ax.set_xscale('log'); ax.set_xticks(list(table.columns)); ax.set_xticklabels([f'{int(c):,}' for c in table.columns]); ax.minorticks_off()
    ax.set_xlabel(xlabel); ax.set_ylabel(ylabel); ax.set_title(title, loc='left', fontsize=9.5); ax.grid(axis='y', color='#e6e6e6', lw=.6)


# 1 learning curves on open school data
J = pd.read_csv(src / 'junyi' / 'junyi_learning_curves_all_runs.csv')
S = J.groupby(['question', 'family', 'children']).agg(auroc=('auroc', 'mean'), auroc_sd=('auroc', 'std'), log_loss=('log_loss', 'mean'), rounds=('rounds', 'mean'), runs=('auroc', 'size')).reset_index().round(4)
S.to_csv(out / 'tables' / 'learning_curves_open_school_data.csv', index=False); J.round(4).to_csv(out / 'tables' / 'learning_curves_open_school_data_all_runs.csv', index=False)
FAM = {'logistic regression (in use now)': INK, 'logistic regression with the child\'s own earlier rate': BLUE, 'additive model (logistic regression on smooth curves)': GREEN, 'boosted trees': ORANGE, 'random forest': PURPLE, 'small neural network': PINK}
qs = list(dict.fromkeys(J.question)); fig, axes = plt.subplots(1, len(qs), figsize=(4.6 * len(qs), 3.9), squeeze=False)
for ax, q in zip(axes[0], qs):
    t = S[S.question == q].pivot(index='family', columns='children', values='auroc').reindex([f for f in FAM if f in set(S[S.question == q].family)])
    lines(ax, t, FAM, 'logistic regression (in use now)', 'Children the model learned from', 'AUROC on 3,000 other children', q[0].upper() + q[1:])
h, l = axes[0][0].get_legend_handles_labels(); fig.legend(h, l, loc='lower center', ncol=3, bbox_to_anchor=(.5, -.13)); fig.tight_layout(); save(fig, '1_learning_curves_open_school_data')

# 2 age norms
A = pd.read_csv(src / 'age' / 'age_norms_summary.csv'); A.to_csv(out / 'tables' / 'age_norms.csv', index=False)
for f in ('age_norms_all_runs.csv', 'age_norms_by_measure_all_children.csv'):
    shutil.copy(src / 'age' / f, out / 'tables' / f)
AM = {'current: two curves, bell shape': INK, 'growth-chart method (LMS)': BLUE, 'two curves after reshaping the values': GREEN, 'quantile regression': ORANGE, 'centiles of each year of age': PURPLE}
fig, axes = plt.subplots(1, 3, figsize=(13.8, 3.9))
lines(axes[0], A.pivot(index='method', columns='n', values='error').reindex(list(AM)), AM, 'current: two curves, bell shape', 'Children the norms were made from', 'Centile error on 700 other children (0 is best)', 'How far the centiles are off')
t = A.assign(tails=(A.tail5 + (A.tail95)) / 2).pivot(index='method', columns='n', values='tails').reindex(list(AM))
lines(axes[1], t, AM, 'current: two curves, bell shape', 'Children the norms were made from', 'Share of children outside the 5th or 95th centile', 'The tails (0.05 is right)'); axes[1].axhline(.05, color=GREY, ls='--', lw=1)
lines(axes[2], A.pivot(index='method', columns='n', values='passes_gate').reindex([m for m in AM if A[A.method == m].passes_gate.notna().any()]), AM, 'current: two curves, bell shape', 'Children the norms were made from', "Share of measures that pass the app's own check", 'Passing the check that lets a norm be used')
h, l = axes[0].get_legend_handles_labels(); fig.legend(h, l, loc='lower center', ncol=5, bbox_to_anchor=(.5, -.08)); fig.tight_layout(); save(fig, '2_age_norms')

# 3 personal progress
P = pd.read_csv(src / 'progress' / 'progress_summary.csv'); P.to_csv(out / 'tables' / 'personal_progress.csv', index=False); shutil.copy(src / 'progress' / 'progress_all_runs.csv', out / 'tables' / 'personal_progress_all_runs.csv')
PM = {'reliable change index, practice gain taken off (in use now)': INK, 'reliable change index without the practice gain taken off': PURPLE, 'regression-based change (first score and age)': ORANGE, 'regression-based change on rank-based normal scores': BLUE}
TR = {'plain': 'Bell-shaped ups and downs', 'practice': 'Practice gain depends on the first score', 'uneven': 'Skewed measure (such as reaction times)'}
fig, axes = plt.subplots(2, 3, figsize=(13.8, 6.6), sharex=True)
for j, (k, name) in enumerate(TR.items()):
    g = P[P.truth == k]
    lines(axes[0][j], g.pivot(index='rule', columns='n', values='found_down').reindex(list(PM)), PM, list(PM)[0], '', 'Share of real drops that are found' if j == 0 else '', name); axes[0][j].set_ylim(0, .65)
    lines(axes[1][j], g.pivot(index='rule', columns='n', values='flagged_down_without_change').reindex(list(PM)), PM, list(PM)[0], 'Pairs of rounds the rule was set up from', 'Share flagged as a drop without any change\n(dashed: the 5% the rule is set to)' if j == 0 else '', ''); axes[1][j].axhline(.05, color=GREY, ls='--', lw=1); axes[1][j].set_ylim(0, .09)
h, l = axes[0][0].get_legend_handles_labels(); fig.legend(h, l, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.07)); fig.tight_layout(); save(fig, '3_personal_progress')

# 4 level chooser
L = pd.read_csv(src / 'level' / 'level_chooser_summary.csv'); L.to_csv(out / 'tables' / 'level_chooser.csv', index=False); shutil.copy(src / 'level' / 'level_chooser_all_runs.csv', out / 'tables' / 'level_chooser_all_runs.csv')
LM = {'three bands, logistic regression, weighted (current)': INK, 'three bands, boosted trees, weighted': ORANGE, 'share right, straight-line model': GREEN, 'ability and difficulty on one scale': BLUE}
LT = {'steady': 'Truth 1: levels evenly apart', 'uneven': 'Truth 2: uneven levels, children learn while playing', 'odd': 'Truth 3: one level out of order, tiring within a sitting'}
fig, axes = plt.subplots(1, 3, figsize=(13.8, 3.9), sharey=True)
for ax, (k, name) in zip(axes, LT.items()):
    lines(ax, L[L.truth == k].pivot(index='family', columns='children', values='gain_points').reindex(list(LM)), LM, list(LM)[0], 'Made-up children the model learned from', 'Gain over the hand-written rule,\npoints of rounds that are about right' if k == 'steady' else '', name); ax.axhline(0, color=GREY, ls='--', lw=1); ax.set_ylim(-8, 6.5)
h, l = axes[0].get_legend_handles_labels(); fig.legend(h, l, loc='lower center', ncol=4, bbox_to_anchor=(.5, -.08)); fig.tight_layout(); save(fig, '4_level_chooser_made_up_children')

# 5 play-style map: a table is enough
M = pd.read_csv(src / 'style' / 'style_map_summary.csv'); M.to_csv(out / 'tables' / 'play_style_map.csv', index=False); shutil.copy(src / 'style' / 'style_map_all_runs.csv', out / 'tables' / 'play_style_map_all_runs.csv')
print('figures and tables written')
