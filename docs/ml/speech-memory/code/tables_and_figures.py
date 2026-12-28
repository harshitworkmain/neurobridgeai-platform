"""Tables and figures of the speech-memory report.

    python tables_and_figures.py <folder with the measurements (out/)> <report folder>

Reads the step-by-step memory measurements (one JSON per version, from measure_memory.py) and the accuracy tables (from analyse.py)."""
import json, sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np, pandas as pd

src, out = Path(sys.argv[1]), Path(sys.argv[2]); (out / 'tables').mkdir(exist_ok=True); (out / 'figures').mkdir(exist_ok=True)
VERSIONS = [  # file, name, same answers as the model as trained?
    ('v0', 'Repository today: 16-bit sums through the transformers package', 'the reference'),
    ('v0f', 'Laptop today: 32-bit sums through the transformers package', 'changed a little'),
    ('v1_16', 'New, 16-bit sums', 'the same, to the last digit'),
    ('v1_32', 'New, 32-bit sums from the 16-bit file', 'changed a little'),
    ('vxfull_32', 'New code, 32-bit sums from the 32-bit numbers', 'changed a little'),
    ('vx8', 'New code, 8-bit tables (not offered)', 'changed too much'),
]
rows, steps = [], []
for file, name, answers in VERSIONS:
    m = json.load(open(src / f'{file}.json'))['steps']
    for s in m:
        steps.append(dict(version=name, **s))
    short = [s for s in m if s['step'].startswith('scored') and 'joined' not in s['step']]; long = [s for s in m if 'joined' in s['step']]
    rest = [s for s in m if s['step'].startswith('after the rest')]
    rows.append(dict(version=name, answers=answers,
                     in_use_after_short_recordings_mb=max(s['in_use_mb'] for s in short), of_which_own_mb=max(s.get('own_mb', np.nan) for s in short), of_which_files_mb=max(s.get('files_mb', np.nan) for s in short),
                     highest_on_short_recordings_mb=max(s['highest_mb'] for s in short), highest_on_10_seconds_mb=long[0]['highest_mb'], highest_on_30_seconds_mb=long[1]['highest_mb'],
                     at_rest_mb=rest[0]['in_use_mb'] if rest else '', seconds_for_a_4_second_recording=round(float(np.median([s['seconds'] for s in short[1:]] or [short[0]['seconds']])), 1),
                     seconds_for_30_seconds=long[1]['seconds']))
table = pd.DataFrame(rows); table.to_csv(out / 'tables' / 'memory_by_version.csv', index=False); pd.DataFrame(steps).to_csv(out / 'tables' / 'memory_step_by_step.csv', index=False)
print(table.to_string(index=False))

PLAIN = {'png': {'Software': None}, 'pdf': {'Creator': None, 'Producer': None, 'CreationDate': None}}  # no tags about how the file was made
BLUE, ORANGE, INK, GREY, PALE = '#257de0', '#f47230', '#1a1a1a', '#5f5f5f', '#c9c9c9'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.spines.left': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': INK, 'font.family': 'DejaVu Sans'})

# Figure 1: memory in use, its two parts, and the highest on a 30-second recording
show = table.iloc[[0, 1, 2, 3]].copy()
labels = ['Before, as in the repository\n16-bit sums', 'Before, as the laptop ran it\n32-bit sums', 'New, 16-bit sums\nsame answers as the first', 'New, 32-bit sums\nfrom the 16-bit file']
rest = float(table.iloc[3].at_rest_mb)
fig, ax = plt.subplots(figsize=(7.2, 3.5)); y = np.arange(len(show) + 1)[::-1]
own, files = list(show.of_which_own_mb / 1000) + [np.nan], list(show.of_which_files_mb / 1000) + [np.nan]
ax.barh(y[:-1], own[:-1], height=.5, color=BLUE, label="The program's own memory", edgecolor='white', linewidth=2)
ax.barh(y[:-1], files[:-1], left=own[:-1], height=.5, color=ORANGE, label='Files held in memory (the system can drop them)', edgecolor='white', linewidth=2)
ax.barh(y[-1], rest / 1000, height=.5, color=PALE, edgecolor='white', linewidth=2)
for yy, a, b, top in zip(y[:-1], own, files, show.highest_on_30_seconds_mb / 1000):
    ax.plot([top, top], [yy - .32, yy + .32], color=INK, lw=1.4); ax.text(max(top, a + b) + .05, yy, f'{a + b:.1f} GB, highest {top:.1f}', va='center', fontsize=8, color=INK)
ax.text(rest / 1000 + .05, y[-1], f'{float(table.iloc[2].at_rest_mb) / 1000:.2f} to {rest / 1000:.2f} GB', va='center', fontsize=8, color=INK)
ax.set_yticks(y); ax.set_yticklabels(labels + ['New, at rest\nafter 10 minutes without a recording'], fontsize=8); ax.set_xlim(0, 3.6); ax.set_xlabel('Memory in use after short recordings (GB), measured on the cloud machine')
ax.plot([], [], color=INK, lw=1.4, label='Highest on a 30-second recording')
ax.xaxis.grid(True, color='#e6e6e6', lw=.8); ax.set_axisbelow(True); ax.tick_params(axis='y', length=0); ax.legend(loc='lower right', frameon=False, fontsize=8)
fig.tight_layout()
for ext in ('png', 'pdf'):
    fig.savefig(out / 'figures' / f'1_memory_by_version.{ext}', dpi=200, facecolor='white', metadata=PLAIN[ext])
plt.close(fig)

# Figure 2: accuracy on the test side, the reported chances against 32-bit sums
acc = out / 'tables' / 'test_side_all.csv'
if acc.exists():
    t = pd.read_csv(acc); names = {'speechocean762': '125 new speakers of speechocean762', 'speechocean762, children under 16': 'the children among them', 'L2-ARCTIC': '12 new speakers of L2-ARCTIC'}
    order = ['speechocean762', 'speechocean762, children under 16', 'L2-ARCTIC']
    fig, ax = plt.subplots(figsize=(7.2, 3.0)); y = np.arange(len(order))[::-1]
    for version, colour, dy, face, label in (('reported', BLUE, .13, BLUE, 'As reported: 16-bit sums'), ('sums32_small_file', ORANGE, -.13, 'white', 'New: 32-bit sums from the 16-bit file')):
        r = t[t.version == version].set_index('study').loc[order]
        ax.hlines(y + dy, r.macro_low, r.macro_high, color=colour, lw=1.3, alpha=.6); ax.scatter(r.macro_accuracy, y + dy, s=34, marker='o' if face == colour else 's', facecolor=face, edgecolor=colour, linewidth=1.3, zorder=3, label=label)
        for yy, v, hi in zip(y + dy, r.macro_accuracy, r.macro_high):
            ax.text(hi + .5, yy, f'{v:.2f}', va='center', fontsize=8, color=INK)
    for x, text, side in ((75, "the app's line 75 ", 'right'), (80, ' minimum 80', 'left'), (90, ' goal 90', 'left')):
        ax.axvline(x, color=PALE, lw=1, zorder=0); ax.text(x, len(order) - .42, text, ha=side, va='bottom', fontsize=7.5, color=GREY)
    ax.set_yticks(y); ax.set_yticklabels([names[o] for o in order]); ax.set_ylim(-.6, len(order) - .4); ax.set_xlim(66, 97); ax.set_xlabel('Macro accuracy at the one cut-off (%), with 95% intervals')
    ax.tick_params(axis='y', length=0); ax.legend(loc='lower left', frameon=False, fontsize=8, bbox_to_anchor=(-.02, 1.1), ncol=2)
    fig.tight_layout()
    for ext in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'2_accuracy_on_the_test_side.{ext}', dpi=200, facecolor='white', metadata=PLAIN[ext])
    plt.close(fig)
print('figures written')
