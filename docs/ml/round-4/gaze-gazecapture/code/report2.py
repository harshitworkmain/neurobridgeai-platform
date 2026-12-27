"""Tables (csv) and figures (png, pdf) for the round-4 gaze tournament.

usage: report2.py <run folder> <output folder>"""
import json, sys
from pathlib import Path

import joblib
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import roc_curve

sys.path.insert(0, str(Path(__file__).resolve().parent))
from score2 import FAMILIES, VARIANTS
from tournament_r3 import chances, zone_of

BLUE, ORANGE, GREEN, INK, GREY = '#257de0', '#f47230', '#1b9e77', '#1a1a1a', '#5f5f5f'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': GREY, 'axes.labelcolor': INK, 'text.color': INK,
                     'savefig.dpi': 300, 'savefig.bbox': 'tight', 'legend.frameon': False, 'pdf.fonttype': 42})
ZONES = [f'{r} {c}' for r in ('top', 'middle', 'bottom') for c in ('left', 'middle', 'right')]
PARTS = {'development': ('Development people', BLUE), 'locked_test': ('Locked test (new people)', ORANGE)}
SHORT = {'webcam': 'webcam only (round 3)', 'gc': 'GazeCapture only', 'both': 'both together', 'plain': 'GazeCapture, then webcam', 'mixed': 'GazeCapture, then webcam + GazeCapture', 'published': 'as published', 'last': 'new last layer'}


def save(fig, out, name):
    for ext in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{ext}')
    plt.close(fig)


def main(run, out):
    (out / 'figures').mkdir(parents=True, exist_ok=True); (out / 'tables').mkdir(exist_ok=True)
    r = json.load(open(run / 'results.json')); T = joblib.load(run / 'looks.joblib'); win = (r['winner'], r['winner_variant']); wkey = '|'.join(win)
    json.dump(r, open(out / 'tables' / 'results.json', 'w'), indent=1)
    order = [k for f in list(FAMILIES) + ['Blend of two'] for k in r['development'] if k.split('|')[0] == f]; lab = lambda k: (k.split('|')[0], 'blend' if k.startswith('Blend') else SHORT[k.split('|')[1]])
    rnd = lambda d: {a: (round(b, 4) if isinstance(b, float) else b) for a, b in d.items()}
    rows = [{'part': p, 'dataset': d, 'model': lab(k)[0], 'trained_on': lab(k)[1], 'stands_for_its_model': r['stands_for'].get(lab(k)[0]) == k.split('|')[1], 'winner': k == wkey, **rnd(s)} for p in PARTS for k in order for d, s in r[p].get(k, {}).items()]
    pd.DataFrame(rows).to_csv(out / 'tables' / 'all_metrics_webcam.csv', index=False)
    rows = [{'part': p, 'device': d, 'model': lab(k)[0], 'trained_on': lab(k)[1], 'winner': k == wkey, **rnd(s)} for p, src in (('development (50 people for choosing)', 'phones_tablets_choose'), ('locked test (150 people)', 'phones_tablets_locked'), ('development, no calibration', 'phones_tablets_choose_no_calibration'))
            for k in order for d, s in r[src].get(k, {}).items()]
    pd.DataFrame(rows).to_csv(out / 'tables' / 'all_metrics_phones_tablets.csv', index=False)
    pd.DataFrame([{'model': lab(k)[0], 'trained_on': lab(k)[1], **rnd(r['no_calibration'][k])} for k in order if k in r['no_calibration']]).to_csv(out / 'tables' / 'webgazer_development_without_calibration.csv', index=False)
    pd.DataFrame([{'model': n, 'stands_with': SHORT.get(r['stands_for'][n], 'blend'), 'gap_low': v[0], 'gap_high': v[1]} for n, v in r['gap_to_best'].items()]).round(4).to_csv(out / 'tables' / 'gap_to_best.csv', index=False)

    looks, conf, roc, people = [], [], [], []
    for p in PARTS:
        for d, t in T[p][win].items():
            t = t.copy().reset_index(drop=True); t['part'] = p; t['called'] = zone_of(t, t.px, t.py)
            groups = [(d, t)] if d != 'gazecapture' else [(f'gazecapture, {s.lower()}s', g) for s, g in t.groupby('setting')]
            for name, g in groups:
                sp = r['spread_cm'][wkey][d] if d != 'gazecapture' else r['spread_cm_phones_tablets'][wkey][g.setting.iloc[0]]; C = chances(g, sp); C = np.clip(C, 1e-6, None); C /= C.sum(1, keepdims=True); g = g.assign(dataset=name)
                for k, z in enumerate(ZONES):
                    g[f'chance {z}'] = C[:, k]
                looks.append(g); m = pd.crosstab(g.zone, g.called).reindex(index=range(9), columns=range(9), fill_value=0)
                conf += [{'part': p, 'dataset': name, 'true_zone': ZONES[i], **{f'called {ZONES[j]}': int(m.iloc[i, j]) for j in range(9)}} for i in range(9)]
                f, tp, th = roc_curve(np.eye(9)[g.zone.to_numpy()].ravel(), C.ravel()); step = max(1, len(f) // 400)
                roc += [{'part': p, 'dataset': name, 'false_alarm_rate': a, 'hit_rate': b, 'cut_off': min(c, 1)} for a, b, c in list(zip(f, tp, th))[::step]]
                people += [{'part': p, 'dataset': name, 'person': q, 'setting': x.setting.iloc[0], 'vision': x.vision.iloc[0], 'looks': len(x), 'accuracy': (x.called == x.zone).mean(), 'error_cm': np.hypot(x.px - x.x_cm, x.py - x.y_cm).mean()} for q, x in g.groupby('person')]
    looks = pd.concat(looks, ignore_index=True); keep = ['part', 'dataset', 'person', 'setting', 'vision', 'zone', 'called', 'x_cm', 'y_cm', 'px', 'py'] + [f'chance {z}' for z in ZONES]
    looks.loc[looks.dataset == 'webgazer', keep].round(4).to_csv(out / 'tables' / 'predictions_webgazer_looks.csv', index=False)
    pd.DataFrame(conf).to_csv(out / 'tables' / 'confusion_matrices.csv', index=False); pd.DataFrame(roc).round(4).to_csv(out / 'tables' / 'roc_points.csv', index=False); P = pd.DataFrame(people); P.round(4).to_csv(out / 'tables' / 'per_person.csv', index=False)

    # checks for the winner: glasses, laptop or desktop (WebGazer people); columns and rows only
    from tournament_r3 import macro
    ck = []
    for p in PARTS:
        t = T[p][win]['webgazer']; called = zone_of(t, t.px, t.py)
        for col in ('setting', 'vision'):
            for v, x in t.groupby(col):
                ck.append({'part': p, 'check': f'WebGazer, {str(v).lower()}', 'people': x.person.nunique(), 'looks': len(x), 'macro_accuracy': macro(x, zone_of(x, x.px, x.py))})
    pd.DataFrame(ck).round(4).to_csv(out / 'tables' / 'checks.csv', index=False)

    # 1 every contender and training variant on the WebGazer dot test
    fig, ax = plt.subplots(figsize=(8.6, .34 * len(order) + 1.6)); y = 0; ticks, names, last = [], [], None
    for k in order:
        fam, v = lab(k); y += 1.0 if fam == last else 1.6; last = fam
        for j, (p, (lb, col)) in enumerate(PARTS.items()):
            s = r[p].get(k, {}).get('webgazer')
            if s:
                yy = y + (j - .5) * .3; ax.plot([s['macro_accuracy_low'], s['macro_accuracy_high']], [yy, yy], color=col, lw=2, solid_capstyle='round'); ax.plot(s['macro_accuracy'], yy, 'o', color=col, ms=5.5, label=lb if not ticks else None); ax.text(1.03 + j * .09, yy, f"{s['macro_accuracy']:.2f}", va='center', fontsize=7, color=INK)
        ticks.append(y); names.append(f'{fam}: {v}' + (' (winner)' if k == wkey else ''))
    ax.axvline(1 / 9, color=GREY, ls=':', lw=1); ax.axvline(.8, color=GREY, ls='--', lw=.8); ax.axvline(.9, color=GREY, ls='--', lw=.8); ax.set_xlim(0, 1.22); ax.set_xticks(np.arange(0, 1.01, .2)); ax.set_yticks(ticks); ax.set_yticklabels(names, fontsize=7.5); ax.tick_params(length=0, axis='y'); ax.invert_yaxis()
    ax.set_xlabel('Macro accuracy over 9 screen zones on the WebGazer dot test, 95% interval\n(dotted: chance; dashed: 80% minimum and 90% goal)'); ax.set_title('Webcam: every contender and what it was trained on', loc='left', fontsize=9.5); ax.legend(loc='upper center', bbox_to_anchor=(.4, -.12), ncol=2)
    save(fig, out, '1_macro_accuracy_webcam')

    # 2 phones and tablets: error in cm after calibration
    gk = [k for k in order if r['phones_tablets_locked'].get(k)]; fig, axes = plt.subplots(1, 2, figsize=(10.5, .4 * len(gk) + 1.5), sharey=True)
    for ax, dev in zip(axes, ('Phone', 'Tablet')):
        for i, k in enumerate(gk):
            for j, (src, col, lb) in enumerate((('phones_tablets_choose', BLUE, 'Development (50 people)'), ('phones_tablets_locked', ORANGE, 'Locked test (150 people)'))):
                s = r[src][k].get(dev)
                if s:
                    yy = i + (j - .5) * .3; ax.plot([0, s['error_cm']], [yy, yy], color=col, lw=5, solid_capstyle='butt', label=lb if i == 0 else None); ax.text(s['error_cm'] + .08, yy, f"{s['error_cm']:.1f} cm, {s['macro_accuracy']:.0%} of zones", va='center', fontsize=7, color=INK)
        ax.set_title(f'{dev}s', loc='left', fontsize=9.5); ax.set_xlabel('Mean error after calibration, cm (shorter is better)'); ax.set_yticks(range(len(gk))); ax.set_yticklabels([': '.join(lab(k)) + (' (winner)' if k == wkey else '') for k in gk], fontsize=7.5); ax.tick_params(length=0, axis='y'); ax.set_xlim(0, max(max(r['phones_tablets_locked'][k][dev]['error_cm'] for k in gk) * 1.55, 1))
    axes[0].invert_yaxis(); axes[0].legend(loc='upper center', bbox_to_anchor=(1.0, -.16), ncol=2); save(fig, out, '2_phones_and_tablets')

    # 3 ROC curves of the winner
    R = pd.DataFrame(roc); sets = [d for d in ('webgazer', 'gazecapture, tablets', 'gazecapture, phones') if (R.dataset == d).any()]; fig, axes = plt.subplots(1, len(sets), figsize=(4.2 * len(sets), 4), squeeze=False)
    for ax, d in zip(axes[0], sets):
        for p, (lb, col) in PARTS.items():
            x = R[(R.part == p) & (R.dataset == d)]
            if len(x):
                s = r[p][wkey]['webgazer'] if d == 'webgazer' else r['phones_tablets_locked' if p == 'locked_test' else 'phones_tablets_choose'][wkey][d.split(', ')[1][:-1].capitalize()]; ax.plot(x.false_alarm_rate, x.hit_rate, color=col, lw=2, label=f"{lb}: AUROC {s['auroc']:.2f}")
        ax.plot([0, 1], [0, 1], color=GREY, ls=':', lw=1); ax.set_xlabel('False alarm rate'); ax.set_ylabel('Hit rate'); ax.set_aspect('equal'); ax.set_title(('WebGazer dot test (computers)' if d == 'webgazer' else d.replace('gazecapture, ', 'GazeCapture ')) + '\neach zone against the rest', loc='left', fontsize=9); ax.legend(loc='lower right', fontsize=7.5)
    fig.tight_layout(); save(fig, out, '3_roc_curves')

    # 4 confusion matrices of the winner
    Cf = pd.DataFrame(conf); panels = [(p, d) for d in sets for p in PARTS if ((Cf.part == p) & (Cf.dataset == d)).any()]; n = len(panels); fig, axes = plt.subplots((n + 1) // 2, 2, figsize=(11, 4.7 * ((n + 1) // 2)), squeeze=False)
    for ax, (p, d) in zip(axes.ravel(), panels):
        m = Cf[(Cf.part == p) & (Cf.dataset == d)].iloc[:, 3:].to_numpy(float); share = m / np.maximum(m.sum(1, keepdims=True), 1); ax.imshow(share, cmap='Blues', vmin=0, vmax=1)
        for i in range(9):
            for j in range(9):
                if m[i, j]:
                    ax.text(j, i, f'{int(m[i, j])}', ha='center', va='center', fontsize=7, color='white' if share[i, j] > .55 else INK)
        ax.set_xticks(range(9)); ax.set_xticklabels(ZONES, rotation=45, ha='right', fontsize=7); ax.set_yticks(range(9)); ax.set_yticklabels(ZONES, fontsize=7); ax.set_xlabel('Zone the model named'); ax.set_ylabel('Zone looked at')
        ax.set_title(f"{'WebGazer dot test' if d == 'webgazer' else d.replace('gazecapture, ', 'GazeCapture ')}, {PARTS[p][0].lower()}: {np.trace(m) / m.sum():.0%} of {int(m.sum())} looks right", loc='left', fontsize=9)
    for ax in axes.ravel()[n:]:
        ax.axis('off')
    fig.tight_layout(); save(fig, out, '4_confusion_matrices')

    # 5 person by person on the WebGazer dot test: the model in the app now against the winner, or, if the model in the app won, against the same network with GazeCapture
    old = ('Small CNN on the eyes', 'webcam'); other = win if win != old else ('Small CNN on the eyes', 'mixed'); fig, axes = plt.subplots(1, 2, figsize=(9, 4.2), sharey=True)
    for ax, (p, (lb, col)) in zip(axes, PARTS.items()):
        a = T[p][old]['webgazer']; b = T[p][other]['webgazer']; acc = lambda t: (zone_of(t, t.px, t.py) == t.zone.to_numpy()); pa = pd.Series(acc(a)).groupby(a.person.to_numpy()).mean(); pb = pd.Series(acc(b)).groupby(b.person.to_numpy()).mean(); q = pd.concat([pa, pb], axis=1, keys=['old', 'new']).dropna()
        for _, x in q.iterrows():
            ax.plot([0, 1], [x.old, x.new], color=col, lw=1, alpha=.55, marker='o', ms=3.5)
        ax.plot([0, 1], [q.old.mean(), q.new.mean()], color=INK, lw=2.5, marker='o', ms=6); ax.text(-.06, q.old.mean(), f'{q.old.mean():.0%}', ha='right', va='center', fontsize=8.5); ax.text(1.06, q.new.mean(), f'{q.new.mean():.0%}', ha='left', va='center', fontsize=8.5)
        ax.set_xticks([0, 1]); ax.set_xticklabels(['In the app now\n(round 3, webcam data only)', 'Winner of this round' if other == win else 'Same network, GazeCapture first,\nthen webcam with GazeCapture kept in']); ax.set_xlim(-.35, 1.35); ax.set_ylim(0, 1.03); ax.axhline(.8, color=GREY, ls='--', lw=.8); ax.set_title(f'{lb}: {len(q)} people, {int((q.new > q.old).sum())} better, {int((q.new < q.old).sum())} worse', loc='left', fontsize=9)
        P.loc[(P.part == p) & (P.dataset == 'webgazer'), 'accuracy_round_3_model'] = P.loc[(P.part == p) & (P.dataset == 'webgazer'), 'person'].map(pa)
    axes[0].set_ylabel('Share of looks named right, per person (black: average of people)'); fig.tight_layout(); save(fig, out, '5_person_by_person'); P.round(4).to_csv(out / 'tables' / 'per_person.csv', index=False)

    # 6 what the training data and the calibration are worth, for the winner's kind of model
    fam = win[0] if win[0] != 'Blend of two' else r['blend_of'][1].split('|')[0]; ks = [k for k in order if k.split('|')[0] == fam]; fig, ax = plt.subplots(figsize=(7.6, .62 * len(ks) + 1.3))
    for i, k in enumerate(ks):
        a, b = r['development'][k]['webgazer']['macro_accuracy'], r['no_calibration'][k]['macro_accuracy']
        ax.plot([0, a], [i - .16, i - .16], color=BLUE, lw=7, solid_capstyle='butt', label='After the nine calibration dots' if i == 0 else None); ax.plot([0, b], [i + .16, i + .16], color=GREEN, lw=7, solid_capstyle='butt', label='Without calibration' if i == 0 else None)
        bx = dict(facecolor='white', edgecolor='none', pad=1.2); ax.text(a + .012, i - .16, f'{a:.0%}', va='center', fontsize=8, bbox=bx, zorder=5); ax.text(b + .012, i + .16, f'{b:.0%}', va='center', fontsize=8, bbox=bx, zorder=5)
    ax.set_yticks(range(len(ks))); ax.set_yticklabels([lab(k)[1] for k in ks]); ax.invert_yaxis(); ax.tick_params(length=0, axis='y'); ax.set_xlim(0, 1.08); ax.axvline(.8, color=GREY, ls='--', lw=.8); ax.axvline(.9, color=GREY, ls='--', lw=.8)
    ax.set_xlabel('Macro accuracy over 9 zones, WebGazer development people'); ax.set_title(f'{fam}: what it was trained on, with and without calibration', loc='left', fontsize=9.5); ax.legend(loc='upper center', bbox_to_anchor=(.45, -.2), ncol=2); save(fig, out, '6_training_data_and_calibration')
    print('figures and tables written')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
