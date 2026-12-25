"""Every table and figure for the touch tournament, written as csv, png and pdf."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn import metrics as M

from tournament import AGES, SIMPLEST_FIRST, auc

BLUE, ORANGE, INK, MUTED, GRID = '#257de0', '#f47230', '#191919', '#666666', '#e6e6e6'
STEPS = ['#8fbdf2', '#257de0', '#0f3f7a']  # youngest to oldest
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'axes.edgecolor': '#bbbbbb', 'axes.labelcolor': INK, 'text.color': INK,
                     'xtick.color': MUTED, 'ytick.color': MUTED, 'axes.spines.top': False, 'axes.spines.right': False, 'pdf.fonttype': 42})
NAMES = {3: 'Age 3', 4: 'Age 4', 5: 'Age 5–6'}
STUDIES = {'development': ('Development (cross-validated)', BLUE), 'locked_test': ('Locked test (new children)', ORANGE)}
LABEL = {'tap_time': 'Tap: time the finger moved', 'tap_miss': 'Tap: distance from target', 'tap_miss_spread': 'Tap: uneven aim', 'tap_slide': 'Tap: finger slides',
         'double_tap_done': 'Double tap: number completed', 'double_tap_gap': 'Double tap: gap between taps', 'double_tap_shift': 'Double tap: distance between taps',
         'double_tap_miss': 'Double tap: distance from target', 'drag_done': 'Drag: number completed', 'drag_time': 'Drag: time', 'drag_extra_path': 'Drag: extra path',
         'drag_wobble': 'Drag: wobble', 'drag_end_miss': 'Drag: end distance from target', 'drag_start_miss': 'Drag: start distance from target',
         'drag_uneven_speed': 'Drag: uneven speed', 'drag_pauses': 'Drag: pauses', 'drag_time_spread': 'Drag: uneven timing', 'two_finger_done': 'Two fingers: number completed',
         'two_finger_time': 'Two fingers: time', 'two_finger_wobble': 'Two fingers: wobble', 'two_finger_extra_path': 'Two fingers: extra path'}
SHOWN = {'tap_time': ('Time the finger moved in a tap (ms)', lambda x: np.expm1(x)), 'tap_miss': ('Tap distance from target (px)', None), 'double_tap_shift': ('Distance between double taps (px)', None),
         'drag_time': ('Drag time (s)', lambda x: np.exp(x) / 1000), 'drag_wobble': ('Drag wobble (% of path)', lambda x: 100 * x), 'two_finger_done': ('Two-finger drags completed (of 5)', None)}


def one_vs_rest(y, p):
    """Average ROC curve over the age groups."""
    x, curves = np.linspace(0, 1, 101), []
    for i, a in enumerate(AGES):
        f, t, _ = M.roc_curve(y == a, p[:, i])
        c = np.interp(x, f, t); c[0] = 0; curves.append(c)
    return x, np.mean(curves, axis=0)


def detail(y, p):
    g = AGES[p.argmax(1)]
    r = M.classification_report(y, g, output_dict=True, zero_division=0)
    m = {'children': len(y), 'auroc': auc(y, p), 'log_loss': M.log_loss(y, p, labels=AGES), 'accuracy': (g == y).mean(), 'balanced_accuracy': M.balanced_accuracy_score(y, g),
         'macro_f1': r['macro avg']['f1-score'], 'weighted_f1': r['weighted avg']['f1-score'], 'macro_precision': r['macro avg']['precision'], 'macro_recall': r['macro avg']['recall'],
         'average_precision': np.mean([M.average_precision_score(y == a, p[:, i]) for i, a in enumerate(AGES)]), 'brier': ((p - (y[:, None] == AGES)) ** 2).sum(1).mean(),
         'weighted_kappa': M.cohen_kappa_score(y, g, weights='quadratic'), 'matthews': M.matthews_corrcoef(y, g), 'mean_group_error': np.abs(g - y).mean(), 'two_groups_out': int((np.abs(g - y) == 2).sum())}
    for i, a in enumerate(AGES):
        m |= {f'auroc_age{a}': M.roc_auc_score(y == a, p[:, i]), **{f'{k.replace("-score", "")}_age{a}': r[str(a)][k] for k in ('precision', 'recall', 'f1-score')}}
    return m


def interval(y, p, f, n=1000):
    rng = np.random.default_rng(2026); groups = [np.flatnonzero(y == a) for a in AGES]
    return np.percentile([f(y[i], p[i]) for i in (np.concatenate([rng.choice(g, len(g)) for g in groups]) for _ in range(n))], [2.5, 97.5])


def save(fig, out, name):
    for end in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{end}', dpi=300, bbox_inches='tight', facecolor='white')
    plt.close(fig)


def main(folder, out):
    res, preds = json.load(open(folder / 'results.json')), pd.read_csv(folder / 'predictions.csv')
    winner = res['winner']
    title = lambda n: n + (' (winner)' if n == winner else '')
    P = {(s, n): preds[preds.study == s][[f'{n}|{k}' for k in AGES]].to_numpy() for s in STUDIES for n in SIMPLEST_FIRST}
    Y = {s: preds[preds.study == s].age.to_numpy() for s in STUDIES}
    rows, points, cms = [], [], []
    for (s, n), p in P.items():
        y = Y[s]; m = detail(y, p); c = res[s][n]
        m |= {'auroc': c['auc'], 'auroc_low': c['auc_low'], 'auroc_high': c['auc_high']}
        for k, f in (('macro_f1', lambda a, b: M.f1_score(a, AGES[b.argmax(1)], average='macro')), ('log_loss', lambda a, b: M.log_loss(a, b, labels=AGES))):
            m[k + '_low'], m[k + '_high'] = interval(y, p, f)
        rows.append({'study': s, 'model': n, 'winner': n == winner, **m})
        for i, a in enumerate(AGES):
            f, t, cut = M.roc_curve(y == a, p[:, i]); points += [{'study': s, 'model': n, 'age': a, 'false_positive_rate': u, 'true_positive_rate': v, 'threshold': w} for u, v, w in zip(f, t, cut)]
        cm = M.confusion_matrix(y, AGES[p.argmax(1)], labels=AGES)
        cms += [{'study': s, 'model': n, 'true_age': a, **{f'model_says_{b}': int(cm[i, j]) for j, b in enumerate(AGES)}} for i, a in enumerate(AGES)]
    T = pd.DataFrame(rows); tables = out / 'tables'
    T.round(4).to_csv(tables / 'all_metrics.csv', index=False); pd.DataFrame(cms).to_csv(tables / 'confusion_matrices.csv', index=False)
    pd.DataFrame(points).round(4).to_csv(tables / 'roc_points.csv', index=False); preds.round(4).to_csv(tables / 'predictions.csv', index=False)
    pd.DataFrame([{'check': k, **v} for k, v in (res['checks'] | {f'Winner, {k}s only': v for k, v in res['by_gender'].items()}).items()]).round(4).to_csv(tables / 'checks.csv', index=False)

    fig, ax = plt.subplots(figsize=(6.6, 3.2)); pos = np.arange(5)[::-1]
    for (s, (lab, c)), dy in zip(STUDIES.items(), (.14, -.14)):
        t = T[T.study == s].set_index('model').loc[SIMPLEST_FIRST]
        ax.errorbar(t.auroc, pos + dy, xerr=[t.auroc - t.auroc_low, t.auroc_high - t.auroc], fmt='o', color=c, ms=6, lw=2, label=lab)
        for (x, hi), yy in zip(t[['auroc', 'auroc_high']].to_numpy(), pos + dy): ax.text(hi + .012, yy, f'{x:.2f}', va='center', fontsize=8)
    ax.axvline(.5, color=MUTED, lw=1, ls=':'); ax.text(.505, 4.5, 'chance', fontsize=8, color=MUTED)
    ax.set(yticks=pos, yticklabels=[title(n) for n in SIMPLEST_FIRST], xlabel='AUROC averaged over the three age groups, with 95% interval', xlim=(.4, 1.05), ylim=(-.6, 4.8))
    ax.tick_params(axis='y', colors=INK, length=0); ax.legend(frameon=False, loc='upper center', bbox_to_anchor=(.4, -.18), ncol=2); save(fig, out, '1_auroc_all_models')

    fig, axes = plt.subplots(1, 5, figsize=(12, 2.9), sharey=True)
    for ax, n in zip(axes, SIMPLEST_FIRST):
        ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
        for (s, (lab, c)), h in zip(STUDIES.items(), (.14, .04)):
            ax.plot(*one_vs_rest(Y[s], P[s, n]), color=c, lw=2, label=lab); ax.text(.98, h, f"{lab.split(' (')[0]} {res[s][n]['auc']:.2f}", ha='right', fontsize=8)
        ax.set_title(title(n), fontsize=9, loc='left'); ax.set(xlabel='False positive rate', aspect='equal', xticks=[0, .5, 1])
    axes[0].set_ylabel('True positive rate'); fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.08)); fig.tight_layout(); save(fig, out, '2_roc_curves')

    cmap = matplotlib.colors.LinearSegmentedColormap.from_list('b', ['#f3f8fe', BLUE]); fig, axes = plt.subplots(2, 5, figsize=(12.5, 5.4))
    for r, s in enumerate(STUDIES):
        for ax, n in zip(axes[r], SIMPLEST_FIRST):
            c = M.confusion_matrix(Y[s], AGES[P[s, n].argmax(1)], labels=AGES); share = c / c.sum(1, keepdims=True); ax.imshow(share, cmap=cmap, vmin=0, vmax=1)
            for i in range(3):
                for j in range(3): ax.text(j, i, f'{c[i, j]}\n{share[i, j]:.0%}', ha='center', va='center', fontsize=8, color='white' if share[i, j] > .6 else INK)
            ax.set(xticks=range(3), xticklabels=['3', '4', '5–6'], yticks=range(3), yticklabels=['3', '4', '5–6'] if n == SIMPLEST_FIRST[0] else []); ax.spines[:].set_visible(False); ax.tick_params(length=0)
            if r == 0: ax.set_title(title(n), fontsize=9)
            else: ax.set_xlabel('Age the model says')
        axes[r, 0].set_ylabel(f"{('Development', 'Locked test')[r]}\nTrue age")
    fig.tight_layout(); save(fig, out, '3_confusion_matrices')

    fig, axes = plt.subplots(2, 2, figsize=(8, 7.4)); axes, cover = axes.flat, []
    for ax, (s, (lab, _)) in zip(axes, STUDIES.items()):
        ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
        for i, a in enumerate(AGES):
            f, t, _ = M.roc_curve(Y[s] == a, P[s, winner][:, i]); ax.plot(f, t, color=STEPS[i], lw=2, label=NAMES[a]); ax.text(.98, .22 - .08 * i, f'{NAMES[a]}: {M.roc_auc_score(Y[s] == a, P[s, winner][:, i]):.2f}', ha='right', fontsize=8)
        ax.set_title(f'{lab.split(" (")[0]}: ROC by age', fontsize=9, loc='left'); ax.set(xlabel='False positive rate', ylabel='True positive rate')
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='center', ncol=3, bbox_to_anchor=(.5, .5))
    for s, (lab, c) in STUDIES.items():
        p, y = P[s, winner], Y[s]; conf, right = p.max(1), AGES[p.argmax(1)] == y; bins = np.array_split(np.argsort(conf), 5 if len(y) > 40 else 3)
        axes[2].plot([conf[b].mean() for b in bins], [right[b].mean() for b in bins], 'o-', color=c, lw=2, label=lab)
        o = np.argsort(-conf); k = np.arange(6, len(y) + 1); axes[3].plot(k / len(y), [right[o[:i]].mean() for i in k], color=c, lw=2); cover += [{'study': s, 'share_answered': i / len(y), 'accuracy': right[o[:i]].mean()} for i in k]
    axes[2].plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':'); axes[2].set_title('Calibration of the top answer', fontsize=9, loc='left'); axes[2].set(xlabel='Model confidence', ylabel='Share correct', xlim=(.3, 1), ylim=(0, 1.03))
    axes[3].set_title('“Not sure” trade-off', fontsize=9, loc='left'); axes[3].set(xlabel='Share of children answered', ylabel='Accuracy when answering', xlim=(0, 1), ylim=(0, 1.03))
    fig.legend(*axes[2].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.03)); fig.tight_layout(h_pad=4); save(fig, out, '4_winner_detail'); pd.DataFrame(cover).round(4).to_csv(tables / 'not_sure_tradeoff.csv', index=False)

    d = pd.read_csv(folder / 'measures_by_device.csv'); kids = d[d.age != 'adult'].assign(age=lambda t: t.age.astype(int)); cols = list(LABEL)
    norm = d.groupby(['device', 'age'])[cols].quantile([.25, .5, .75]).stack().unstack(2).reset_index(); norm.columns = ['device', 'age', 'measure', 'quarter_below', 'median', 'quarter_above']
    norm['measure_name'] = norm.measure.map(LABEL); norm.round(4).to_csv(tables / 'typical_values_by_age.csv', index=False)
    fig, axes = plt.subplots(2, 3, figsize=(10, 5.4))
    for ax, (m, (lab, f)) in zip(axes.flat, SHOWN.items()):
        for dev, c, dx in (('Smartphone', BLUE, -.08), ('Tablet', ORANGE, .08)):
            q = norm[(norm.device == dev) & (norm.measure == m)].set_index('age').loc[['3', '4', '5', 'adult'], ['quarter_below', 'median', 'quarter_above']].to_numpy(float); q = f(q) if f else q
            ax.errorbar(np.arange(4) + dx, q[:, 1], yerr=[q[:, 1] - q[:, 0], q[:, 2] - q[:, 1]], fmt='o', color=c, ms=5, lw=2, label='Phone' if dev == 'Smartphone' else 'Tablet')
        ax.set_title(lab, fontsize=9, loc='left'); ax.set(xticks=range(4), xticklabels=['3', '4', '5–6', 'Adult'], ylim=(0, None)); ax.grid(axis='y', color=GRID, lw=.6); ax.set_axisbelow(True)
    fig.supxlabel('Age group (dot: middle value; bar: middle half of people)', fontsize=9); fig.legend(*axes[0, 0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.06)); fig.tight_layout(); save(fig, out, '5_typical_values_by_age')

    rows, rng = [], np.random.default_rng(2026); a, b = (kids[kids.device == k].set_index('person') for k in ('Smartphone', 'Tablet'))
    for m in cols:
        both = pd.concat([a[m], b[m].rename('t')], axis=1).dropna(); mean = pd.concat([((x[m] - x[m].mean()) / x[m].std()) for x in (a, b)], axis=1).mean(axis=1).dropna()
        for kind, u, v in (('age', a.age[mean.index].to_numpy(), mean.to_numpy()), ('devices', both[m].to_numpy(), both.t.to_numpy())):
            boot = [spearmanr(u[i], v[i])[0] for i in (rng.integers(0, len(u), len(u)) for _ in range(300))]
            rows.append({'measure': m, 'name': LABEL[m], 'kind': kind, 'children': len(u), 'r': spearmanr(u, v)[0], 'low': np.nanpercentile(boot, 2.5), 'high': np.nanpercentile(boot, 97.5)})
    R = pd.DataFrame(rows); R.round(4).to_csv(tables / 'measures.csv', index=False); order = R[R.kind == 'age'].assign(s=lambda t: t.r.abs()).sort_values('s').measure
    fig, axes = plt.subplots(1, 2, figsize=(9.5, 5.6), sharey=True)
    for ax, k, lab in zip(axes, ('age', 'devices'), ('Link with age (rank correlation)', 'Agreement between phone and tablet (rank correlation)')):
        t = R[R.kind == k].set_index('measure').loc[order]; ax.errorbar(t.r, range(len(t)), xerr=[t.r - t.low, t.high - t.r], fmt='o', color=BLUE, ms=5, lw=1.8); ax.axvline(0, color=MUTED, lw=1, ls=':')
        ax.set(yticks=range(len(t)), yticklabels=[LABEL[m] for m in order], xlabel=lab, xlim=(-1, 1), xticks=[-1, -.5, 0, .5, 1]); ax.grid(axis='x', color=GRID, lw=.6); ax.set_axisbelow(True); ax.tick_params(axis='y', colors=INK, length=0)
    fig.tight_layout(); save(fig, out, '6_measures')
    print(T[['study', 'model', 'auroc', 'auroc_low', 'auroc_high', 'log_loss', 'accuracy', 'macro_f1', 'macro_f1_low', 'macro_f1_high', 'weighted_kappa', 'mean_group_error', 'two_groups_out']].round(3).to_string())
    print(R.pivot(index='name', columns='kind', values='r').round(2).sort_values('age').to_string())


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
