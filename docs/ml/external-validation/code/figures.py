"""Figures (png, pdf) for the outside-dataset tests.

usage: figures.py <external-validation folder>   (reads tables/, writes figures/)"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

BLUE, ORANGE, GREEN, INK, GREY, PALE = '#257de0', '#f47230', '#1b9e77', '#1a1a1a', '#5f5f5f', '#c9c9c9'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': GREY, 'axes.labelcolor': INK, 'text.color': INK,
                     'savefig.dpi': 300, 'savefig.bbox': 'tight', 'legend.frameon': False, 'pdf.fonttype': 42})
out = Path(sys.argv[1]); T, F = out / 'tables', out / 'figures'; F.mkdir(exist_ok=True)


def save(fig, name):
    for ext in ('png', 'pdf'):
        fig.savefig(F / f'{name}.{ext}', facecolor='white')
    plt.close(fig)


# 1. every model at three levels of evidence
t = pd.read_csv(T / 'three_levels.csv'); t = t[t.in_figure == 'yes'].reset_index(drop=True)
fig, ax = plt.subplots(figsize=(7.4, .52 * len(t) + 1.5)); y = np.arange(len(t))[::-1]
for col, colour, marker, label, dy in (('cross_validation', GREY, 'o', 'Cross-validation by person (development)', .2), ('new_people', BLUE, 's', 'New people from the same source (locked test)', 0), ('outside', ORANGE, 'D', 'Outside dataset from another source', -.2)):
    v = t[col].to_numpy(float); ok = ~np.isnan(v); lo, hi = t[f'{col}_low'].to_numpy(float), t[f'{col}_high'].to_numpy(float); has = ok & ~np.isnan(lo)
    ax.hlines(y[has] + dy, lo[has] * 100, hi[has] * 100, color=colour, lw=1.3, alpha=.55)
    ax.scatter(v[ok] * 100, y[ok] + dy, s=34, marker=marker, color=colour, edgecolor='white', linewidth=.8, zorder=3, label=label)
    for yy, vv, h in zip(y[ok] + dy, v[ok] * 100, np.where(has, hi * 100, v * 100)[ok]):
        ax.text(max(vv, h) + 1.2, yy, f'{vv:.0f}', va='center', fontsize=7.2, color=GREY)
for x, text in ((80, 'minimum 80%'), (90, 'goal 90%')):
    ax.axvline(x, color=PALE, lw=1, zorder=0); ax.text(x, len(t) - .35, text, ha='center', va='bottom', fontsize=7.5, color=GREY)
ax.set_yticks(y); ax.set_yticklabels(t.label); ax.set_ylim(-.6, len(t) - .1); ax.set_xlim(28, 106); ax.set_xlabel('Macro accuracy (%)'); ax.tick_params(length=0, axis='y')
ax.grid(axis='x', color='#eeeeee', lw=.6); ax.legend(loc='upper center', bbox_to_anchor=(.42, -.16), ncol=1, fontsize=8, handletextpad=.4)
ax.set_title('Each model at three levels of evidence (lines: 95% intervals where they were worked out)', loc='left', fontsize=9.5, pad=14)
save(fig, '1_three_levels_of_evidence')

# 2. speech on the outside speakers
if (T / 'speech_roc_points.csv').exists():
    roc, a = pd.read_csv(T / 'speech_roc_points.csv'), pd.read_csv(T / 'speech_outside_as_it_is.csv'); roc['model'] = "The app's model, which never saw this data (all 24 speakers)"
    again = (T / 'speech_retraining_results.csv').exists()
    if again:
        roc = pd.concat([roc, pd.read_csv(T / 'speech_roc_points_retrained.csv')], ignore_index=True)
        side = pd.read_csv(T / 'speech_retraining_chosen_on_the_training_side.csv'); r = pd.read_csv(T / 'speech_retraining_results.csv'); r = r[(r.version == side[side.offered_to_the_app].version.iloc[0]) & (r.cut_off == 'single cut-off')]
    fig, axes = plt.subplots(1, 2, figsize=(9.4, 3.5), gridspec_kw={'width_ratios': [1, 1.5]})
    ax = axes[0]; ax.plot([0, 1], [0, 1], color=PALE, lw=1)
    for (name, g), colour in zip(roc.groupby('model', sort=False), (ORANGE, BLUE)):
        ax.plot(g.false_alarm_rate, g.hit_rate, color=colour, lw=2, label=name)
    ax.set_xlabel('Right sounds flagged (share)'); ax.set_ylabel('Marked sounds found (share)'); ax.set_title('ROC curves on L2-ARCTIC', loc='left', fontsize=9.5); ax.set_aspect('equal'); ax.grid(color='#eeeeee', lw=.6)
    lang = a[a.group.str.startswith('First language')].copy(); lang['name'] = lang.group.str.replace('First language: ', ''); lang = lang.sort_values('name').reset_index(drop=True); y = np.arange(len(lang))[::-1]; ax = axes[1]
    ax.hlines(y + .14, lang.macro_accuracy_low * 100, lang.macro_accuracy_high * 100, color=ORANGE, lw=1.4, alpha=.6); ax.scatter(lang.macro_accuracy * 100, y + .14, s=40, marker='D', color=ORANGE, edgecolor='white', zorder=3, label="The app's model, which never saw this data (4 speakers per language)")
    for yy, v, lo in zip(y + .14, lang.macro_accuracy * 100, lang.macro_accuracy_low * 100): ax.text(min(v, lo) - 1.6, yy, f'{v:.0f}', ha='right', va='center', fontsize=7.5, color=GREY)
    if again:
        q = r[r.tested_on.str.startswith('the 2 unseen')].copy(); q['name'] = q.tested_on.str.replace('the 2 unseen speakers with first language ', ''); q = q.set_index('name').loc[lang.name]
        ax.hlines(y - .14, q.macro_accuracy_low * 100, q.macro_accuracy_high * 100, color=BLUE, lw=1.4, alpha=.6); ax.scatter(q.macro_accuracy * 100, y - .14, s=40, marker='s', color=BLUE, edgecolor='white', zorder=3, label='Trained again with 12 of its speakers (the 2 unseen speakers per language)')
        for yy, v, h in zip(y - .14, q.macro_accuracy * 100, q.macro_accuracy_high * 100): ax.text(max(v, h) + 1.2, yy, f'{v:.0f}', va='center', fontsize=7.5, color=GREY)
    ax.axvline(80, color=PALE, lw=1, zorder=0); ax.text(80, len(lang) - .45, 'minimum 80%', ha='center', va='bottom', fontsize=7.5, color=GREY)
    ax.set_yticks(y); ax.set_yticklabels(lang.name); ax.set_ylim(-.6, len(lang) - .1); ax.set_xlim(40, 100); ax.set_xlabel('Macro accuracy (%)'); ax.tick_params(length=0, axis='y'); ax.grid(axis='x', color='#eeeeee', lw=.6)
    ax.set_title('Macro accuracy by first language', loc='left', fontsize=9.5, pad=12)
    h1, l1 = axes[0].get_legend_handles_labels(); h2, l2 = ax.get_legend_handles_labels(); fig.legend(h1 + h2, ['Curve: ' + t for t in l1] + ['Points: ' + t for t in l2], loc='lower center', ncol=1, fontsize=7.5, bbox_to_anchor=(.5, -.2))
    fig.tight_layout(); save(fig, '2_speech_outside_speakers')

# 3. movement: what the app's model named for the outside clips
c = pd.read_csv(T / 'movement_ucf101_what_was_named.csv'); c = c[c.iloc[:, 0] == 'logistic'].set_index('shown').drop(columns=c.columns[0]).fillna(0)
fig, axes = plt.subplots(1, 2, figsize=(9.2, 3.2), sharex=True)
for ax, shown, note in zip(axes, ('Squat', 'Drumming'), ('112 clips of adults doing squats', '161 clips of adults at a drum kit')):
    row = (c.loc[shown] / c.loc[shown].sum()).sort_values(ascending=False).head(6)[::-1]
    ax.barh(row.index, row.values * 100, color=[BLUE if n == shown else PALE for n in row.index], height=.62)
    for n, v in zip(row.index, row.values * 100): ax.text(v + 1, n, f'{v:.0f}%', va='center', fontsize=7.5, color=GREY)
    ax.set_title(f'{note}: what the model named', loc='left', fontsize=9.5); ax.tick_params(length=0, axis='y'); ax.set_xlim(0, 100); ax.set_xlabel('Share of clips (%)'); ax.grid(axis='x', color='#eeeeee', lw=.6)
fig.text(.01, -.04, 'Blue: the right name. The model chose among all 11 moves it knows (9% by chance). Web videos (UCF101), never seen in training.', fontsize=7.5, color=GREY)
fig.tight_layout(); save(fig, '3_movement_outside_clips')

# 4. dyslexia: own device, other device, one model for both
o, b = pd.read_csv(T / 'dyslexia_each_model_on_the_other_device.csv'), pd.read_csv(T / 'dyslexia_one_model_for_both_devices.csv')
fig, axes = plt.subplots(1, 2, figsize=(9.2, 2.9), sharex=True)
for ax, device, other in zip(axes, ('desktop', 'tablet'), ('tablet', 'desktop')):
    rows = [("This device's own model", b[(b.model == "each device's own model") & b.tested_on.str.startswith(device)].iloc[0], BLUE, 'macro_accuracy'),
            ('One model trained on both devices', b[b.model.str.endswith('marker for the device') & b.tested_on.str.startswith(device)].iloc[0], GREEN, 'macro_accuracy'),
            ("The other device's model, which never saw these children", o[(o.model == f'{other}-all-answers') & o.tested_on.str.startswith('children of the other')].iloc[0], ORANGE, 'macro_accuracy_at_the_models_cut')]
    for i, (name, r, colour, col) in enumerate(rows[::-1]):
        ax.hlines(i, r['macro_accuracy_low'] * 100, r['macro_accuracy_high'] * 100, color=colour, lw=1.4, alpha=.6); ax.scatter(r[col] * 100, i, s=42, color=colour, edgecolor='white', zorder=3)
        ax.text(r['macro_accuracy_high'] * 100 + 1, i, f'{r[col] * 100:.0f}%', va='center', fontsize=7.5, color=GREY)
    ax.set_yticks(range(3)); ax.set_yticklabels([r[0] for r in rows[::-1]]) if ax is axes[0] else ax.set_yticklabels([]); ax.axvline(80, color=PALE, lw=1, zorder=0); ax.set_xlim(45, 92); ax.set_ylim(-.6, 2.6)
    ax.set_title(f'Tested on {device} children', loc='left', fontsize=9.5); ax.set_xlabel('Macro accuracy (%)'); ax.tick_params(length=0, axis='y'); ax.grid(axis='x', color='#eeeeee', lw=.6)
fig.tight_layout(); save(fig, '4_dyslexia_across_devices')
print('figures written')
