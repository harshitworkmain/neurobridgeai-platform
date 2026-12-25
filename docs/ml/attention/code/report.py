"""Every table and figure for the attention tournament, written as csv, png and pdf."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn import metrics as M

from tournament import SIMPLEST_FIRST

BLUE, ORANGE, INK, MUTED, GRID = '#257de0', '#f47230', '#191919', '#666666', '#e6e6e6'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'axes.edgecolor': '#bbbbbb', 'axes.labelcolor': INK, 'text.color': INK,
                     'xtick.color': MUTED, 'ytick.color': MUTED, 'axes.spines.top': False, 'axes.spines.right': False, 'pdf.fonttype': 42})
STUDIES = {'development': 'Development study (cross-validated)', 'locked_test': 'Locked test (new study)'}
SHORT = {'development': 'Development', 'locked_test': 'Locked test'}
LABEL = {'median_rt': 'Typical reaction time', 'rt_variation': 'Reaction-time variation', 'missed': 'Missed answers', 'errors': 'Wrong answers',
         'load_effect_rt': 'Slowing on the harder part', 'load_effect_errors': 'Extra errors on the harder part', 'slow_tail': 'Slow tail',
         'lapses': 'Long lapses', 'too_fast': 'Too-fast answers', 'trial_to_trial': 'Trial-to-trial change', 'drift': 'Slowing over a run',
         'slowing_after_error': 'Slowing after an error'}


def label(m):
    for end, words in (('_low', ', easier part'), ('_high', ', harder part')):
        if m.endswith(end):
            return LABEL[m.removesuffix(end)] + words
    return LABEL[m]


def ece(y, p, bins=5):
    edges = np.quantile(p, np.linspace(0, 1, bins + 1)); which = np.clip(np.searchsorted(edges, p, side='right') - 1, 0, bins - 1)
    return sum(abs(y[which == b].mean() - p[which == b].mean()) * (which == b).mean() for b in range(bins) if (which == b).any())


def detail(y, p):
    q = (p >= .5).astype(int)
    tn, fp, fn, tp = M.confusion_matrix(y, q).ravel()
    rep = M.classification_report(y, q, output_dict=True, zero_division=0)
    return {'children': len(y), 'with_adhd': int(y.sum()), 'auroc': M.roc_auc_score(y, p), 'average_precision': M.average_precision_score(y, p),
            'log_loss': M.log_loss(y, p), 'brier': M.brier_score_loss(y, p), 'calibration_error': ece(y, p), 'accuracy': (tp + tn) / len(y),
            'balanced_accuracy': M.balanced_accuracy_score(y, q), 'macro_f1': rep['macro avg']['f1-score'], 'weighted_f1': rep['weighted avg']['f1-score'],
            'macro_precision': rep['macro avg']['precision'], 'macro_recall': rep['macro avg']['recall'], 'sensitivity': tp / (tp + fn),
            'specificity': tn / (tn + fp), 'precision_adhd': rep['1']['precision'], 'f1_adhd': rep['1']['f1-score'],
            'precision_no_adhd': rep['0']['precision'], 'f1_no_adhd': rep['0']['f1-score'], 'matthews': M.matthews_corrcoef(y, q),
            'cohen_kappa': M.cohen_kappa_score(y, q), 'true_positive': int(tp), 'false_negative': int(fn), 'false_positive': int(fp), 'true_negative': int(tn)}


def interval(y, p, f, n=2000):
    rng, a, b = np.random.default_rng(2026), np.flatnonzero(y == 1), np.flatnonzero(y == 0)
    v = [f(y[i], p[i]) for i in (np.r_[rng.choice(a, len(a)), rng.choice(b, len(b))] for _ in range(n))]
    return np.percentile(v, [2.5, 97.5])


def save(fig, out, name):
    for end in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{end}', dpi=300, bbox_inches='tight', facecolor='white')
    plt.close(fig)


def main(folder, out):
    res, preds = json.load(open(folder / 'results.json')), pd.read_csv(folder / 'predictions.csv')
    meas, winner = pd.read_csv(folder / 'measures.csv'), res['winner']
    (out / 'figures').mkdir(parents=True, exist_ok=True); (out / 'tables').mkdir(exist_ok=True)
    part = {s: preds[preds.study == s] for s in STUDIES}

    rows, curves = [], []
    for s, d in part.items():
        y = d.adhd.to_numpy()
        for n in SIMPLEST_FIRST:
            p = d[n].to_numpy(); m = detail(y, p)
            for key, f in (('auroc', M.roc_auc_score), ('log_loss', M.log_loss), ('macro_f1', lambda a, b: M.f1_score(a, b >= .5, average='macro'))):
                m[key + '_low'], m[key + '_high'] = interval(y, p, f)
            if s == 'development':  # headline score as set in the protocol: the average over the ten repeats
                c = res['development'][n]; m |= {'auroc': c['auc'], 'auroc_low': c['auc_low'], 'auroc_high': c['auc_high']}
            rows.append({'study': s, 'model': n, 'winner': n == winner, **m})
            fpr, tpr, cut = M.roc_curve(y, p)
            curves += [{'study': s, 'model': n, 'false_positive_rate': a, 'true_positive_rate': b, 'threshold': c} for a, b, c in zip(fpr, tpr, cut)]
    table = pd.DataFrame(rows)
    table.round(4).to_csv(out / 'tables' / 'all_metrics.csv', index=False)
    table[['study', 'model', 'true_positive', 'false_negative', 'false_positive', 'true_negative']].to_csv(out / 'tables' / 'confusion_matrices.csv', index=False)
    pd.DataFrame(curves).round(4).to_csv(out / 'tables' / 'roc_points.csv', index=False)
    preds.round(4).to_csv(out / 'tables' / 'predictions.csv', index=False)
    pd.DataFrame([{'check': k, **{a: v for a, v in d.items()}} for k, d in
                  [('Age and sex only', res['age_and_sex_only']), ('Age only', res['age_only'])] + [(f'Boys only: {n}', v) for n, v in res['boys_only'].items()]]
                 ).round(4).to_csv(out / 'tables' / 'confound_checks.csv', index=False)
    meas.assign(name=meas.measure.map(label), study=meas.study.map({'wm': 'development', 'stop': 'locked_test'})).round(4).to_csv(out / 'tables' / 'measures.csv', index=False)

    # 1. AUROC of every model in both studies
    fig, ax = plt.subplots(figsize=(6.6, 3.2)); pos = np.arange(len(SIMPLEST_FIRST))[::-1]
    for s, c, dy in (('development', BLUE, .14), ('locked_test', ORANGE, -.14)):
        t = table[table.study == s].set_index('model').loc[SIMPLEST_FIRST]
        ax.errorbar(t.auroc, pos + dy, xerr=[t.auroc - t.auroc_low, t.auroc_high - t.auroc], fmt='o', color=c, ms=6, lw=2, label=STUDIES[s])
        for (x, hi), yy in zip(t[['auroc', 'auroc_high']].to_numpy(), pos + dy): ax.text(hi + .012, yy, f'{x:.2f}', va='center', fontsize=8)
    ax.axvline(.5, color=MUTED, lw=1, ls=':'); ax.text(.5, len(pos) - .45, 'chance', ha='center', fontsize=8, color=MUTED, bbox=dict(fc='white', ec='none', pad=1))
    ax.set(yticks=pos, yticklabels=[n + (' (winner)' if n == winner else '') for n in SIMPLEST_FIRST], xlabel='AUROC, with 95% interval', xlim=(.3, 1), ylim=(-.6, len(pos) - .2))
    ax.tick_params(axis='y', colors=INK, length=0); ax.legend(frameon=False, loc='upper center', bbox_to_anchor=(.4, -.18), ncol=2); save(fig, out, '1_auroc_all_models')

    # 2. ROC curves, one panel per model
    fig, axes = plt.subplots(1, 5, figsize=(12, 2.9), sharey=True)
    for ax, n in zip(axes, SIMPLEST_FIRST):
        ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
        for s, c in (('development', BLUE), ('locked_test', ORANGE)):
            d = part[s]; f, t, _ = M.roc_curve(d.adhd, d[n]); a = table[(table.study == s) & (table.model == n)].auroc.iloc[0]
            ax.plot(f, t, color=c, lw=2, label=SHORT[s]); ax.text(.98, .14 if s == 'development' else .04, f'{SHORT[s]} {a:.2f}', ha='right', fontsize=8)
        ax.set_title(n + (' (winner)' if n == winner else ''), fontsize=9, loc='left'); ax.set(xlabel='False positive rate', aspect='equal')
    axes[0].set_ylabel('True positive rate'); h, l = axes[0].get_legend_handles_labels()
    fig.legend(h, l, frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.08)); fig.tight_layout(); save(fig, out, '2_roc_curves')

    # 3. Confusion matrices
    cmap = matplotlib.colors.LinearSegmentedColormap.from_list('b', ['#f3f8fe', BLUE])
    fig, axes = plt.subplots(2, 5, figsize=(12, 5.2))
    for r, s in enumerate(STUDIES):
        for ax, n in zip(axes[r], SIMPLEST_FIRST):
            t = table[(table.study == s) & (table.model == n)].iloc[0]
            c = np.array([[t.true_negative, t.false_positive], [t.false_negative, t.true_positive]]).astype(int); share = c / c.sum(1, keepdims=True)
            ax.imshow(share, cmap=cmap, vmin=0, vmax=1)
            for i in range(2):
                for j in range(2): ax.text(j, i, f'{c[i, j]}\n{share[i, j]:.0%}', ha='center', va='center', color='white' if share[i, j] > .6 else INK)
            ax.set(xticks=[0, 1], xticklabels=['No ADHD', 'ADHD'], yticks=[0, 1], yticklabels=['No ADHD', 'ADHD'] if n == SIMPLEST_FIRST[0] else [])
            ax.set_xlabel('Model says' if r else ''); ax.spines[:].set_visible(False); ax.tick_params(length=0)
            if r == 0: ax.set_title(n + (' (winner)' if n == winner else ''), fontsize=9)
        axes[r, 0].set_ylabel(f'{SHORT[s]}\nTrue label')
    fig.tight_layout(); save(fig, out, '3_confusion_matrices')

    # 4. Precision-recall, calibration and "not sure" trade-off for the winner
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4)); cover = []
    for s, c in (('development', BLUE), ('locked_test', ORANGE)):
        y, p = part[s].adhd.to_numpy(), part[s][winner].to_numpy()
        pr, rc, _ = M.precision_recall_curve(y, p); axes[0].plot(rc, pr, color=c, lw=2, label=SHORT[s]); axes[0].axhline(y.mean(), color=c, lw=1, ls=':')
        bins = np.array_split(np.argsort(p), 5); axes[1].plot([p[b].mean() for b in bins], [y[b].mean() for b in bins], 'o-', color=c, lw=2, ms=6)
        order = np.argsort(-np.abs(p - .5)); right = ((p >= .5) == y)[order]; k = np.arange(8, len(y) + 1)
        axes[2].plot(k / len(y), [right[:i].mean() for i in k], color=c, lw=2); cover += [{'study': s, 'share_answered': i / len(y), 'accuracy': right[:i].mean()} for i in k]
    axes[1].plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
    for ax, t, a, b in zip(axes, ('Precision and recall (dotted: chance)', 'Calibration, five equal groups', '“Not sure” trade-off'),
                           ('Recall', 'Predicted chance of ADHD', 'Share of children answered'), ('Precision', 'Share who have ADHD', 'Accuracy when answering')):
        ax.set_title(t, fontsize=9, loc='left'); ax.set(xlabel=a, ylabel=b, xlim=(0, 1), ylim=(0, 1.03))
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.07)); fig.tight_layout(); save(fig, out, '4_winner_detail')
    pd.DataFrame(cover).round(4).to_csv(out / 'tables' / 'not_sure_tradeoff.csv', index=False)

    # 5 and 6. Group difference and repeatability of each measure
    order = meas[meas.study == 'wm'].sort_values('g').measure.tolist()
    for name, val, title, ref in (('5_group_differences', 'g', 'Difference between groups (Hedges’ g; right = higher in ADHD)', 0), ('6_repeatability', 'icc', 'Run-to-run repeatability (ICC; 1 = perfect)', None)):
        fig, ax = plt.subplots(figsize=(7, 5.4)); yy = np.arange(len(order))
        for s, c, dy, lab in (('wm', BLUE, .16, 'Working-memory study'), ('stop', ORANGE, -.16, 'Stop-signal study')):
            t = meas[meas.study == s].set_index('measure').loc[order]
            ax.errorbar(t[val], yy + dy, xerr=[(t[val] - t[val + '_low']).clip(0), (t[val + '_high'] - t[val]).clip(0)], fmt='o', color=c, ms=5, lw=1.8, label=lab)
        if ref is not None: ax.axvline(ref, color=MUTED, lw=1, ls=':')
        ax.set(yticks=yy, yticklabels=[label(m) for m in order], xlabel=title); ax.tick_params(axis='y', colors=INK, length=0); ax.grid(axis='x', color=GRID, lw=.6); ax.set_axisbelow(True)
        ax.legend(frameon=False, loc='upper center', bbox_to_anchor=(.3, -.1), ncol=2); save(fig, out, name)
    print(table[['study', 'model', 'auroc', 'auroc_low', 'auroc_high', 'average_precision', 'log_loss', 'brier', 'calibration_error', 'accuracy', 'balanced_accuracy', 'macro_f1', 'macro_f1_low', 'macro_f1_high', 'sensitivity', 'specificity', 'matthews']].round(3).to_string())


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
