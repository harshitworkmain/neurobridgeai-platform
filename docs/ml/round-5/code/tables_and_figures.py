"""Round 5: the table of four levels of evidence per model (training, cross-validation, new people, outside dataset) and the two figures.
Numbers of earlier rounds are copied from their reports; training scores and the round-5 results are read from this round's tables.
Usage: tables_and_figures.py <ml-results folder>"""
import json, sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

R = Path(sys.argv[1]); out = R / 'round-5'; (out / 'tables').mkdir(exist_ok=True); (out / 'figures').mkdir(exist_ok=True); nan = np.nan
tr = pd.read_csv(out / 'overfitting' / 'training_scores_small_models.csv').set_index('file').training_macro_accuracy; sp = json.load(open(out / 'overfitting' / 'speech_training.json'))
mv = json.load(open(out / 'movement' / 'tables' / 'movement_final.json')); mc = json.load(open(out / 'movement' / 'tables' / 'movement_choice.json')); st = json.load(open(out / 'story' / 'tables' / 'story_locked.json'))
stcv = pd.read_csv(out / 'story' / 'tables' / 'story_combinations_cross_validation.csv').set_index('combination'); eye = json.load(open(out / 'overfitting' / 'eye_training.json'))
tj = lambda f: json.load(open(R / 'portable' / 'touch' / f))['scores']; three = lambda s: (s['macro_accuracy'], s.get('macro_accuracy_low', nan), s.get('macro_accuracy_high', nan))
old, new = "the app's model", next(k for k in mv if k.startswith('trained'))
sq = lambda m: (lambda s: (s['named_right'], s['low'], s['high']))(mv[m]['outside clips: Squat (ucf)']["among the app's 8 moves"])
l2n = sp['retrained model on its training rows: l2_train_60']; l2r = sp['retrained model on its training rows: l2_train_rest']; l2_train = (l2n['macro_accuracy'] * l2n['sounds'] + l2r['macro_accuracy'] * l2r['sounds']) / (l2n['sounds'] + l2r['sounds'])
rows = [  # label, file state, training, cross-validation (value, low, high), new people (value, low, high), outside (value, low, high), what the outside set is
    ('Speech sounds (before 27 Dec)', 'replaced', sp['model before on its training rows: so_dev']['macro_accuracy'], (.914, nan, nan), (.909, nan, nan), (.534, .521, .547), 'L2-ARCTIC, 24 adults of six first languages'),
    ('Speech, trained again: speechocean762 speakers', 'in the app', sp['retrained model on its training rows: so_dev']['macro_accuracy'], (.893, nan, nan), (.874, .838, .895), (nan,) * 3, ''),
    ('Speech, trained again: L2-ARCTIC speakers', 'in the app', l2_train, (.760, nan, nan), (.791, .768, .811), (nan,) * 3, ''),
    ('Movement (in the app)', 'in the app', mv[old]['training (the development children it was fitted on)']['macro_accuracy'], three(mc['as it is']['unvaried clips']), three(mv[old]['locked children']), sq(old), 'squat clips of adults from UCF101'),
    ('Movement, trained with varied copies', 'new', mv[new]['training (the development children it was fitted on)']['macro_accuracy'], three(mc['strong']['unvaried clips']), three(mv[new]['locked children']), sq(new), 'squat clips of adults from UCF101 (second use)'),
    ('Touch, taps and drags (tablet)', 'in the app', tr['tablet-taps-and-drags'], three(tj('tablet-taps-and-drags.json')['development']), three(tj('tablet-taps-and-drags.json')['locked_test']), (nan,) * 3, ''),
    ('Touch, taps and drags (phone)', 'in the app', tr['phone-taps-and-drags'], three(tj('phone-taps-and-drags.json')['development']), three(tj('phone-taps-and-drags.json')['locked_test']), (nan,) * 3, ''),
    ('Touch, taps alone (tablet, in the app)', 'in the app', tr['tablet-taps'], three(tj('tablet-taps.json')['development']), three(tj('tablet-taps.json')['locked_test']), (nan,) * 3, ''),
    ('Touch, taps alone with lift-off (tablet)', 'new', .8106, three(tj('retrained/tablet-taps.json')['development']), three(tj('retrained/tablet-taps.json')['locked_test']), (nan,) * 3, ''),
    ('Touch, taps alone (phone, in the app)', 'in the app', tr['phone-taps'], three(tj('phone-taps.json')['development']), three(tj('phone-taps.json')['locked_test']), (nan,) * 3, ''),
    ('Touch, taps alone with lift-off (phone)', 'new', .9015, three(tj('retrained/phone-taps.json')['development']), three(tj('retrained/phone-taps.json')['locked_test']), (nan,) * 3, ''),
    ('Dyslexia games (computer)', 'in the app', tr['desktop-games-and-age'], (.7565, .7336, .7787), (.7581, .7094, .807), (.513, nan, nan), 'the tablet study, 1,395 children'),
    ('Dyslexia games (tablet)', 'in the app', tr['tablet-games-and-age'], (.6801, .6412, .7143), (.745, .6665, .8103), (.583, nan, nan), 'the computer study, 3,644 children'),
    ('Story parts (in the app)', 'in the app', tr['the seven part files, averaged'], (stcv.macro_accuracy.iloc[0], stcv.low.iloc[0], stcv.high.iloc[0]), (st['app_model']['macro_accuracy'], st['app_model']['low'], st['app_model']['high']), (nan,) * 3, ''),
    ('Story parts, measures and word counts', 'new', nan, (stcv.macro_accuracy.iloc[2], stcv.low.iloc[2], stcv.high.iloc[2]), (st['combination']['macro_accuracy'], st['combination']['low'], st['combination']['high']), (nan,) * 3, ''),
    ('Eye tracking (webcam)', 'in the app', eye['training']['webgazer']['macro_accuracy'], (.874, .816, .928), (.759, .596, .891), (.374, nan, nan), 'phones and tablets of GazeCapture, 150 people'),
    ('Attention (game)', 'in the app', tr['one-load'], (.6435, .5486, .7383), (nan,) * 3, (.465, .343, .579), 'a second study with another game, 61 children'),
]
t = pd.DataFrame([dict(label=a, file=b, training=c, cross_validation=d[0], cross_validation_low=d[1], cross_validation_high=d[2], new_people=e[0], new_people_low=e[1], new_people_high=e[2], outside=f[0], outside_low=f[1], outside_high=f[2], outside_is=g) for a, b, c, d, e, f, g in rows])
t['training_minus_cross_validation'] = t.training - t.cross_validation; t['cross_validation_minus_outside'] = t.cross_validation - t.outside
t.round(4).to_csv(out / 'tables' / 'four_levels.csv', index=False); print(t[['label', 'training', 'cross_validation', 'new_people', 'outside', 'training_minus_cross_validation']].round(3).to_string(index=False))

BLUE, ORANGE, INK, GREY, PALE = '#257de0', '#f47230', '#1a1a1a', '#5f5f5f', '#c9c9c9'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': GREY, 'axes.labelcolor': INK, 'text.color': INK, 'savefig.dpi': 300, 'savefig.bbox': 'tight', 'legend.frameon': False, 'pdf.fonttype': 42})


def draw(t, title, name, pairs=False):
    fig, ax = plt.subplots(figsize=(7.6, .56 * len(t) + 1.7)); gap = np.cumsum([.55 if (pairs and i % 2 == 0 and i) else 0 for i in range(len(t))]) if pairs else np.zeros(len(t)); y = (np.arange(len(t)) + gap)[::-1].astype(float); y = y.max() - (np.arange(len(t)) + gap)
    for col, colour, marker, label, dy, face in (('training', GREY, '^', 'Training: the people the model was fitted on', .27, 'white'), ('cross_validation', GREY, 'o', 'Cross-validation by person (development)', .09, GREY), ('new_people', BLUE, 's', 'New people from the same source (locked test)', -.09, BLUE),
                                                 ('outside', ORANGE, 'D', 'Outside dataset from another source', -.27, ORANGE)):
        v = t[col].to_numpy(float); ok = ~np.isnan(v); lo = t[f'{col}_low'].to_numpy(float) if f'{col}_low' in t else np.full(len(t), nan); hi = t[f'{col}_high'].to_numpy(float) if f'{col}_high' in t else np.full(len(t), nan); has = ok & ~np.isnan(lo)
        ax.hlines(y[has] + dy, lo[has] * 100, hi[has] * 100, color=colour, lw=1.2, alpha=.5)
        ax.scatter(v[ok] * 100, y[ok] + dy, s=30, marker=marker, facecolor=face, edgecolor=colour if face == 'white' else 'white', linewidth=1 if face == 'white' else .8, zorder=3, label=label)
        for yy, vv, h in zip(y[ok] + dy, v[ok] * 100, np.where(has, hi * 100, v * 100)[ok]):
            ax.text(max(vv, h) + 1.1, yy, f'{vv:.0f}', va='center', fontsize=6.6, color=GREY)
    for x, text in ((80, 'minimum 80%'), (90, 'goal 90%')):
        ax.axvline(x, color=PALE, lw=1, zorder=0); ax.text(x, y.max() + .62, text, ha='center', va='bottom', fontsize=7.5, color=GREY)
    ax.set_yticks(y); ax.set_yticklabels(t.label); ax.set_ylim(y.min() - .6, y.max() + .6); ax.set_xlim(28, 108); ax.set_xlabel('Macro accuracy (%)'); ax.tick_params(length=0, axis='y'); ax.grid(axis='x', color='#eeeeee', lw=.6)
    ax.legend(loc='upper center', bbox_to_anchor=(.4, -.5 / (.56 * len(t) + 1.7) - .06), ncol=2, fontsize=7.6, handletextpad=.4, columnspacing=1.2); ax.set_title(title, loc='left', fontsize=9.5, pad=16)
    for ext in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{ext}', facecolor='white')
    plt.close(fig)


draw(t[t.file != 'new'].reset_index(drop=True), 'Is it overfitting? Each model on the people it was fitted on, and on people it never saw', '1_four_levels_of_evidence')
order = ['Movement (in the app)', 'Movement, trained with varied copies', 'Touch, taps alone (phone, in the app)', 'Touch, taps alone with lift-off (phone)', 'Touch, taps alone (tablet, in the app)', 'Touch, taps alone with lift-off (tablet)', 'Story parts (in the app)', 'Story parts, measures and word counts']
b = t.set_index('label').loc[order].reset_index(); b['label'] = [('Before: ' if i % 2 == 0 else 'After:  ') + l.replace(' (in the app)', '').replace(', in the app)', ')') for i, l in enumerate(b.label)]
draw(b, 'Round 5: the three heads with a new model, before and after', '2_before_and_after', pairs=True)
