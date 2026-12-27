"""Draws docs/testing/figures from docs/testing/results: python tests/scenarios/figures.py (needs matplotlib)."""
import csv
import json
import re
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Patch

ROOT = Path(__file__).resolve().parents[2] / 'docs' / 'testing'
OUT = ROOT / 'figures'
OUT.mkdir(exist_ok=True)
INK, SOFT, BLUE, ORANGE, EMPTY = '#191919', '#666666', '#257de0', '#f47230', '#e6e6e6'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'text.color': INK, 'axes.labelcolor': SOFT, 'xtick.color': SOFT, 'ytick.color': INK, 'svg.fonttype': 'none'})


def save(fig, name):
    for kind in ('png', 'pdf'):
        fig.savefig(OUT / f'{name}.{kind}', dpi=160, bbox_inches='tight', facecolor='white')
    plt.close(fig)


def bare(ax):
    for side in ax.spines.values():
        side.set_visible(False)
    ax.tick_params(length=0)


def areas():
    summary = json.loads((ROOT / 'results' / 'summary.json').read_text())
    rows = sorted(summary['areas'], key=lambda a: a['checks'])
    fig, ax = plt.subplots(figsize=(7.5, 0.3 * len(rows) + 0.8))
    ax.barh([r['area'] for r in rows], [r['checks'] for r in rows], color=BLUE, height=0.6)
    for i, r in enumerate(rows):
        ax.text(r['checks'] + 8, i, f"{r['asExpected']} of {r['checks']}", va='center', color=SOFT)
    bare(ax)
    ax.set_xticks([])
    ax.set_title(f"Checks that came out as expected: {summary['asExpected']:,} of {summary['checks']:,}", loc='left', fontweight='bold')
    save(fig, '1_checks_by_area')


# What each answer means: something for the professional to look at, nothing noted, or no answer with its reason
NOTED = [r'like a child', r'worth a check', r'less steady', r'of 7 parts', r'moves matched']
QUIET = [r'like an adult', r'as steady', r'nothing noted']
COLUMNS = [('advice', 'Questions'), ('touch', 'Touch'), ('attention', 'Attention'), ('reading', 'Reading'), ('story', 'Story'), ('movement', 'Movement')]
WHY = {'age': 'age', 'phone': 'phone', 'helped': 'helped', 'not_touch': 'mouse', 'too_short': 'too short', 'too_few': 'too few', 'language': 'language', 'no note': 'not played', 'incomplete': 'too few'}


def meaning(column, text):
    if column == 'advice':
        return {'urgent': ('noted', 'see a clinician'), 'monitor': ('noted', 'talk to a clinician'), 'routine': ('quiet', 'no concerns')}.get(text, ('none', WHY.get(text, text)))
    number = re.search(r'\((0\.\d+)\)', text) or re.match(r'(\d+ of \d+)', text)
    short = number.group(1) if number else ''
    if any(re.search(p, text) for p in QUIET):
        return 'quiet', short
    if column in ('story', 'movement') and number:
        return 'quiet', short  # a count, neither good nor bad
    if any(re.search(p, text) for p in NOTED):
        return 'noted', short
    return 'none', WHY.get(text, text)


def children():
    rows = list(csv.DictReader((ROOT / 'results' / 'children.csv').open(encoding='utf-8')))
    colour = {'noted': ORANGE, 'quiet': '#b6d5f8', 'none': EMPTY}
    fig, ax = plt.subplots(figsize=(9, 0.235 * len(rows) + 1.2))
    for y, r in enumerate(rows):
        for x, (key, _) in enumerate(COLUMNS):
            kind, text = meaning(key, r[key])
            ax.barh(y, 0.96, left=x, height=0.86, color=colour[kind])
            ax.text(x + 0.48, y, text, ha='center', va='center', fontsize=7, color=INK if kind != 'none' else SOFT)
    ax.set_yticks(range(len(rows)), [f"{r['id']}  {r['condition']}, {r['age']}, {r['screen']}" for r in rows], fontsize=7.5)
    ax.set_xticks([i + 0.48 for i in range(len(COLUMNS))], [name for _, name in COLUMNS])
    ax.xaxis.tick_top()
    ax.tick_params(axis='x', colors=INK)
    ax.set_ylim(len(rows) - 0.4, -0.6)
    ax.set_xlim(0, len(COLUMNS))
    bare(ax)
    fig.legend(handles=[Patch(color=ORANGE, label='Something to look at'), Patch(color='#b6d5f8', label='Nothing noted, or a plain count'), Patch(color=EMPTY, label='No answer, with the reason')],
               loc='upper left', bbox_to_anchor=(0.02, 0.925), ncols=3, frameon=False)
    fig.suptitle('What the app said about 52 made-up children (condition, age, screen)', x=0.02, y=0.94, ha='left', fontweight='bold')
    save(fig, '2_children_by_model')


areas()
children()
