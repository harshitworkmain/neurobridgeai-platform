"""Tables (csv) and figures (png, pdf) for the webcam gaze tournament.

usage: report.py <data folder> <run folder> <output folder>"""
import json, sys
from pathlib import Path

import joblib
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score, roc_curve

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tournament import FLOOR, SIMPLEST_FIRST, chances, zone_of

BLUE, ORANGE, GREEN, INK, GREY = '#257de0', '#f47230', '#1b9e77', '#1a1a1a', '#5f5f5f'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': GREY, 'axes.labelcolor': INK, 'text.color': INK,
                     'savefig.dpi': 300, 'savefig.bbox': 'tight', 'legend.frameon': False, 'pdf.fonttype': 42})
ZONES = [f'{r} {c}' for r in ('top', 'middle', 'bottom') for c in ('left', 'middle', 'right')]
PARTS = {'development': ('Development (cross-validated)', BLUE), 'locked_test': ('Locked test (new people)', ORANGE)}
SETS = {'webgazer': 'WebGazer dot test: one-second looks at 9 dots', 'mpiifacegaze': 'MPIIFaceGaze: single photos, targets anywhere'}


def save(fig, out, name):
    for ext in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{ext}')
    plt.close(fig)


def main(data, run, out):
    (out / 'figures').mkdir(parents=True, exist_ok=True); (out / 'tables').mkdir(exist_ok=True)
    r = json.load(open(run / 'results.json')); T = joblib.load(run / 'looks.joblib'); win, names = r['winner'], SIMPLEST_FIRST + [FLOOR]
    json.dump(r, open(out / 'tables' / 'results.json', 'w'), indent=1)
    rows = [{'part': p, 'dataset': d, 'model': n, 'winner': n == win, **{k: (round(v, 4) if isinstance(v, float) else v) for k, v in r[p][n][d].items()}} for p in PARTS for d in SETS for n in names]
    pd.DataFrame(rows).to_csv(out / 'tables' / 'all_metrics.csv', index=False)
    pd.DataFrame([{'dataset': d, 'model': n, **{k: (round(v, 4) if isinstance(v, float) else v) for k, v in r['no_calibration'][n][d].items()}} for d in SETS for n in names]).to_csv(out / 'tables' / 'development_without_calibration.csv', index=False)
    pd.DataFrame([{'check': k, **{a: (round(b, 4) if isinstance(b, float) else b) for a, b in v.items()}} for k, v in r['checks'].items()]).to_csv(out / 'tables' / 'checks.csv', index=False)
    pd.DataFrame([{'model': n, 'gap_low': v[0], 'gap_high': v[1]} for n, v in r['gap_to_best'].items()]).round(4).to_csv(out / 'tables' / 'gap_to_best.csv', index=False)

    looks, conf, roc, unsure, people = [], [], [], [], []
    for p in PARTS:
        t = T[p][win].copy(); t['part'] = p; t['called'] = zone_of(t, t.px, t.py); C = np.vstack([chances(g, r['spread_cm'][win][d]) for d, g in t.groupby('data', sort=False)])
        t = pd.concat([g for _, g in t.groupby('data', sort=False)]).reset_index(drop=True)
        for k, z in enumerate(ZONES):
            t[f'chance {z}'] = C[:, k]
        looks.append(t)
        for d, g in t.groupby('data'):
            m = pd.crosstab(g.zone, g.called).reindex(index=range(9), columns=range(9), fill_value=0)
            conf += [{'part': p, 'dataset': d, 'true_zone': ZONES[i], **{f'called {ZONES[j]}': int(m.iloc[i, j]) for j in range(9)}} for i in range(9)]
            Cg = g[[f'chance {z}' for z in ZONES]].to_numpy(); Y = np.eye(9)[g.zone.to_numpy()]
            f, tp, th = roc_curve(Y.ravel(), Cg.ravel()); step = max(1, len(f) // 400)
            roc += [{'part': p, 'dataset': d, 'false_alarm_rate': a, 'hit_rate': b, 'cut_off': min(c, 1)} for a, b, c in list(zip(f, tp, th))[::step]]
            sure = Cg.max(1); order = np.argsort(-sure); hit = (g.called == g.zone).to_numpy()[order]
            unsure += [{'part': p, 'dataset': d, 'share_answered': s, 'accuracy_of_answers': hit[:max(1, int(round(s * len(hit))))].mean(), 'least_sure_chance_answered': sure[order][max(1, int(round(s * len(hit)))) - 1]} for s in np.arange(.3, 1.001, .05)]
            people += [{'part': p, 'dataset': d, 'person': q, 'setting': x.setting.iloc[0], 'vision': x.vision.iloc[0], 'looks': len(x), 'accuracy': (x.called == x.zone).mean(), 'error_cm': np.hypot(x.px - x.x_cm, x.py - x.y_cm).mean()} for q, x in g.groupby('person')]
    looks = pd.concat(looks, ignore_index=True)
    keep = ['part', 'data', 'person', 'setting', 'vision', 'zone', 'called', 'x_cm', 'y_cm', 'px', 'py'] + [f'chance {z}' for z in ZONES]
    looks.loc[looks.data == 'webgazer', keep].round(4).to_csv(out / 'tables' / 'predictions_webgazer_looks.csv', index=False)
    looks.loc[looks.data != 'webgazer', keep].round(3).iloc[::4].to_csv(out / 'tables' / 'predictions_mpiifacegaze_every_4th_photo.csv', index=False)
    pd.DataFrame(conf).to_csv(out / 'tables' / 'confusion_matrices.csv', index=False); pd.DataFrame(roc).round(4).to_csv(out / 'tables' / 'roc_points.csv', index=False)
    pd.DataFrame(unsure).round(4).to_csv(out / 'tables' / 'not_sure_tradeoff.csv', index=False); pd.DataFrame(people).round(4).to_csv(out / 'tables' / 'per_person.csv', index=False)

    # 1 macro accuracy of every model, on both tests
    fig, axes = plt.subplots(1, 2, figsize=(11, .44 * len(names) + 1.4), sharey=True)
    for ax, (d, title) in zip(axes, SETS.items()):
        for i, n in enumerate(names):
            for j, (p, (lab, col)) in enumerate(PARTS.items()):
                s, y = r[p][n][d], i + (j - .5) * .28
                ax.plot([s['macro_accuracy_low'], s['macro_accuracy_high']], [y, y], color=col, lw=2, solid_capstyle='round'); ax.plot(s['macro_accuracy'], y, 'o', color=col, ms=6, label=lab if i == 0 else None)
                ax.text(1.04 + j * .1, y, f"{s['macro_accuracy']:.2f}", va='center', fontsize=7.5, color=INK)
        ax.axvline(1 / 9, color=GREY, ls=':', lw=1); ax.axvline(.8, color=GREY, ls='--', lw=.8); ax.axvline(.9, color=GREY, ls='--', lw=.8)
        ax.set_xlim(0, 1.25); ax.set_xticks(np.arange(0, 1.01, .2)); ax.set_xlabel('Macro accuracy over 9 screen zones, 95% interval\n(dotted: chance; dashed: 80% minimum and 90% goal)'); ax.set_title(title, loc='left', fontsize=9)
        ax.set_yticks(range(len(names))); ax.set_yticklabels([f'{n} (winner)' if n == win else n for n in names]); ax.tick_params(length=0, axis='y')
    axes[0].invert_yaxis(); axes[0].legend(loc='upper center', bbox_to_anchor=(1.05, -.2), ncol=2); save(fig, out, '1_macro_accuracy_all_models')

    # 2 ROC curves of the winner (each zone against the rest, pooled)
    R = pd.DataFrame(roc); fig, axes = plt.subplots(1, 2, figsize=(8.6, 4))
    for ax, (d, title) in zip(axes, SETS.items()):
        for p, (lab, col) in PARTS.items():
            x = R[(R.part == p) & (R.dataset == d)]; ax.plot(x.false_alarm_rate, x.hit_rate, color=col, lw=2, label=f"{lab}: AUROC {r[p][win][d]['auroc']:.2f}")
        ax.plot([0, 1], [0, 1], color=GREY, ls=':', lw=1); ax.set_xlabel('False alarm rate'); ax.set_ylabel('Hit rate'); ax.set_aspect('equal'); ax.set_title(title.split(':')[0] + f'\n{win}, each zone against the rest', loc='left', fontsize=9); ax.legend(loc='lower right', fontsize=7.5)
    fig.tight_layout(); save(fig, out, '2_roc_curves')

    # 3 confusion matrices of the winner
    Cf = pd.DataFrame(conf); fig, axes = plt.subplots(2, 2, figsize=(11, 9.4))
    for row, d in zip(axes, SETS):
        for ax, (p, (lab, _)) in zip(row, PARTS.items()):
            m = Cf[(Cf.part == p) & (Cf.dataset == d)].iloc[:, 3:].to_numpy(float); share = m / np.maximum(m.sum(1, keepdims=True), 1)
            ax.imshow(share, cmap='Blues', vmin=0, vmax=1)
            for i in range(9):
                for j in range(9):
                    if m[i, j]:
                        ax.text(j, i, f'{share[i, j]:.0%}' if share[i, j] >= .005 else '', ha='center', va='center', fontsize=6.5, color='white' if share[i, j] > .55 else INK)
            ax.set_xticks(range(9)); ax.set_xticklabels(ZONES, rotation=45, ha='right', fontsize=7); ax.set_yticks(range(9)); ax.set_yticklabels(ZONES, fontsize=7); ax.tick_params(length=0)
            ax.set_xlabel('Zone the model named'); ax.set_ylabel('Zone looked at'); ax.set_title(f"{SETS[d].split(':')[0]}, {lab.lower()}\nmacro accuracy {r[p][win][d]['macro_accuracy']:.0%}, {int(m.sum()):,} looks (share of each row)", loc='left', fontsize=8.5)
            for s in ax.spines.values():
                s.set_visible(False)
    fig.tight_layout(); save(fig, out, '3_confusion_matrices')

    # 4 where the model's points landed on the screen (WebGazer, window coordinates)
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.9), sharey=True)
    for ax, (p, (lab, col)) in zip(axes, PARTS.items()):
        g = looks[(looks.part == p) & (looks.data == 'webgazer')]; u, v = (g.px - g.left) / (g.right - g.left), (g.py - g.top) / (g.bottom - g.top); ok = (g.called == g.zone).to_numpy()
        ax.scatter(u[~ok], v[~ok], s=14, marker='x', color=GREY, lw=.9, label=f'wrong zone ({(~ok).sum()})', zorder=2); ax.scatter(u[ok], v[ok], s=10, color=col, alpha=.55, lw=0, label=f'right zone ({ok.sum()})', zorder=3)
        tu, tv = (g.x_cm - g.left) / (g.right - g.left), (g.y_cm - g.top) / (g.bottom - g.top); ax.scatter(tu, tv, s=70, marker='+', color=INK, lw=1.2, zorder=4, label='dots looked at')
        for b in (1 / 3, 2 / 3):
            ax.axvline(b, color='#b0b0b0', lw=.8); ax.axhline(b, color='#b0b0b0', lw=.8)
        ax.add_patch(plt.Rectangle((0, 0), 1, 1, fill=False, ec=GREY, lw=1)); ax.set_xlim(-.35, 1.35); ax.set_ylim(1.4, -.4); ax.set_aspect(.6); ax.set_xlabel('Across the browser window (0 left edge, 1 right edge)')
        ax.set_title(f'{lab}: where the one-second looks landed', loc='left', fontsize=9); ax.legend(loc='lower center', bbox_to_anchor=(.5, -.42), ncol=3, fontsize=7.5, handletextpad=.3)
    axes[0].set_ylabel('Down the window (0 top, 1 bottom)'); save(fig, out, '4_where_the_looks_landed')

    # 5 are the zone chances honest, and what "not sure" buys
    U = pd.DataFrame(unsure); fig, axes = plt.subplots(1, 2, figsize=(9.4, 3.8))
    for p, (lab, col) in PARTS.items():
        g = looks[(looks.part == p) & (looks.data == 'webgazer')]; Cg = g[[f'chance {z}' for z in ZONES]].to_numpy(); sure, hit = Cg.max(1), (g.called == g.zone).to_numpy(); bins = np.clip((sure * 5).astype(int), 0, 4)
        xs, ys = [sure[bins == b].mean() for b in range(5) if (bins == b).sum() >= 8], [hit[bins == b].mean() for b in range(5) if (bins == b).sum() >= 8]
        axes[0].plot(xs, ys, 'o-', color=col, lw=2, ms=5, label=lab); x = U[(U.part == p) & (U.dataset == 'webgazer')]; axes[1].plot(x.share_answered, x.accuracy_of_answers, 'o-', color=col, lw=2, ms=4, label=lab)
    axes[0].plot([0, 1], [0, 1], color=GREY, ls=':', lw=1); axes[0].set_xlabel('Chance the model gives its zone'); axes[0].set_ylabel('Share of those looks that were right'); axes[0].set_title('Are the zone chances honest? (WebGazer)', loc='left', fontsize=9); axes[0].legend(fontsize=7.5)
    axes[1].axhline(.9, color=GREY, ls='--', lw=.8); axes[1].set_xlabel('Share of looks answered (the least sure are left as "not sure")'); axes[1].set_ylabel('Accuracy of the answers given'); axes[1].set_title('What "not sure" buys (dashed: 90%)', loc='left', fontsize=9)
    axes[1].set_ylim(min(.6, U.accuracy_of_answers.min() - .02), 1.005); fig.tight_layout(); save(fig, out, '5_calibration_and_not_sure')

    # 6 checks on development people
    c = r['checks']; groups = [('How much calibration?', ['WebGazer, no calibration', 'WebGazer, calibration: the first click on 5 dots', 'WebGazer, calibration: the first click on each dot', 'all clicks (main score)']),
                                ('Who and what?', [k for k in c if k.startswith('WebGazer, ') and k.split(', ')[1] in ('laptop', 'pc', 'normal', 'glasses', 'contacts')] + ['WebGazer, single frames', 'WebGazer, scored by the nearest dot', "WebGazer, a model from the person's own clicks only"]),
                                ('MPIIFaceGaze photos by distance of the target from a zone border', [k for k in c if 'zone border' in k]), ('One dataset to the other', [k for k in c if k.startswith('trained on')])]
    fig, axes = plt.subplots(len(groups), 1, figsize=(8.2, 1 + .36 * sum(len(g[1]) for g in groups) + .5 * len(groups)), gridspec_kw={'height_ratios': [max(len(g[1]), 3) for g in groups]})
    for ax, (title, keys) in zip(axes, groups):
        vals = [r['development'][win]['webgazer'] if k == 'all clicks (main score)' else c[k] for k in keys]
        for i, (k, v) in enumerate(zip(keys, vals)):
            if 'macro_accuracy_low' in v:
                ax.plot([v['macro_accuracy_low'], v['macro_accuracy_high']], [i, i], color=BLUE, lw=2, solid_capstyle='round')
            ax.plot(v['macro_accuracy'], i, 'o', color=BLUE, ms=6); ax.text(1.03, i, f"{v['macro_accuracy']:.0%}" + (f"  ({v['looks']:,} looks)" if v.get('looks') else ''), va='center', fontsize=7.5)
        ax.axvline(1 / 9, color=GREY, ls=':', lw=1); ax.axvline(.8, color=GREY, ls='--', lw=.8); ax.axvline(.9, color=GREY, ls='--', lw=.8); ax.set_xlim(0, 1.3); ax.set_xticks(np.arange(0, 1.01, .2)); ax.set_yticks(range(len(keys)))
        ax.set_yticklabels([k.replace('WebGazer, ', '').replace('MPIIFaceGaze, ', '').replace('calibration: ', '') for k in keys], fontsize=8); ax.invert_yaxis(); ax.tick_params(length=0, axis='y'); ax.set_title(title, loc='left', fontsize=9)
    axes[-1].set_xlabel('Macro accuracy over 9 zones, development people'); fig.tight_layout(); save(fig, out, '6_checks')
    print('report files written', sorted(x.name for x in (out / 'tables').iterdir()), sorted(x.name for x in (out / 'figures').iterdir()))


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
