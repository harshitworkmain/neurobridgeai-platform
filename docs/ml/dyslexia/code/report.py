"""Every table and figure for the dyslexia reading tournament, written as csv, png and pdf."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn import metrics as M

from tournament import SIMPLEST_FIRST, TASKS

BLUE, ORANGE, INK, MUTED, GRID = '#257de0', '#f47230', '#191919', '#666666', '#e6e6e6'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'axes.edgecolor': '#bbbbbb', 'axes.labelcolor': INK, 'text.color': INK,
                     'xtick.color': MUTED, 'ytick.color': MUTED, 'axes.spines.top': False, 'axes.spines.right': False, 'pdf.fonttype': 42})
STUDIES = {'development': ('Development (cross-validated)', BLUE), 'locked_test': ('Locked test (new children)', ORANGE)}
WATCH, CLASSES = 'Stopwatch only', ['No dyslexia', 'Dyslexia']
LABEL = {'reading_time': 'Reading time', 'fixations': 'Number of pauses', 'fixation_length': 'Average pause length', 'fixation_unevenness': 'Uneven pause length', 'long_fixations': 'Very long pauses',
         'jump_length': 'Jump length', 'jump_time': 'Jump time', 'jumps_back': 'Jumps back', 'words_skipped': 'Words skipped', 'fixations_per_word': 'Pauses per word', 'words_revisited': 'Words revisited',
         'first_fixation': 'First pause on a word', 'first_landing': 'Landing place in a word', 'rereading_share': 'Time spent rereading'}


def ece(y, p, bins=5):
    return sum(abs(y[b].mean() - p[b].mean()) * len(b) / len(y) for b in np.array_split(np.argsort(p), bins))


def detail(y, p):
    q = (p >= .5).astype(int); tn, fp, fn, tp = M.confusion_matrix(y, q).ravel(); r = M.classification_report(y, q, output_dict=True, zero_division=0)
    return {'children': len(y), 'with_dyslexia': int(y.sum()), 'auroc': M.roc_auc_score(y, p), 'average_precision': M.average_precision_score(y, p), 'log_loss': M.log_loss(y, p), 'brier': M.brier_score_loss(y, p),
            'calibration_error': ece(y, p), 'accuracy': (tp + tn) / len(y), 'balanced_accuracy': M.balanced_accuracy_score(y, q), 'macro_f1': r['macro avg']['f1-score'], 'macro_precision': r['macro avg']['precision'],
            'macro_recall': r['macro avg']['recall'], 'sensitivity': tp / (tp + fn), 'specificity': tn / (tn + fp), 'precision_dyslexia': r['1']['precision'], 'f1_dyslexia': r['1']['f1-score'],
            'precision_no_dyslexia': r['0']['precision'], 'f1_no_dyslexia': r['0']['f1-score'], 'matthews': M.matthews_corrcoef(y, q), 'cohen_kappa': M.cohen_kappa_score(y, q),
            'true_positive': int(tp), 'false_negative': int(fn), 'false_positive': int(fp), 'true_negative': int(tn)}


def interval(y, p, f, n=1000):
    rng, g = np.random.default_rng(2026), [np.flatnonzero(y == c) for c in (0, 1)]
    return np.percentile([f(y[i], p[i]) for i in (np.concatenate([rng.choice(a, len(a)) for a in g]) for _ in range(n))], [2.5, 97.5])


def hedges(a, b):
    n, m = len(a), len(b); s = np.sqrt(((n - 1) * a.var() + (m - 1) * b.var()) / (n + m - 2)); g = (a.mean() - b.mean()) / s * (1 - 3 / (4 * (n + m) - 9)); se = np.sqrt((n + m) / (n * m) + g ** 2 / (2 * (n + m)))
    return g, g - 1.96 * se, g + 1.96 * se


def save(fig, out, name):
    for end in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{end}', dpi=300, bbox_inches='tight', facecolor='white')
    plt.close(fig)


def main(folder, out):
    res, preds, tables = json.load(open(folder / 'results.json')), pd.read_csv(folder / 'predictions.csv'), out / 'tables'
    winner, names, part = res['winner'], SIMPLEST_FIRST + [WATCH], {s: preds[preds.study == s] for s in STUDIES}
    title = lambda n: n + (' (winner)' if n == winner else '')
    rows, points = [], []
    for s, d in part.items():
        y = d.dyslexia.to_numpy()
        for n in names:
            p, c = d[n].to_numpy(), res['stopwatch'][s] if n == WATCH else res[s][n]
            m = detail(y, p) | {'auroc': c['auc'], 'auroc_low': c['auc_low'], 'auroc_high': c['auc_high']}
            for k, f in (('macro_f1', lambda a, b: M.f1_score(a, b >= .5, average='macro')), ('log_loss', M.log_loss), ('accuracy', lambda a, b: ((b >= .5) == a).mean())):
                m[k + '_low'], m[k + '_high'] = interval(y, p, f)
            rows.append({'study': s, 'model': n, 'winner': n == winner, **m})
            points += [{'study': s, 'model': n, 'false_positive_rate': a, 'true_positive_rate': b, 'threshold': t} for a, b, t in zip(*M.roc_curve(y, p))]
    T = pd.DataFrame(rows); T.round(4).to_csv(tables / 'all_metrics.csv', index=False); pd.DataFrame(points).round(4).to_csv(tables / 'roc_points.csv', index=False); preds.round(4).to_csv(tables / 'predictions.csv', index=False)
    T[['study', 'model', 'true_positive', 'false_negative', 'false_positive', 'true_negative']].to_csv(tables / 'confusion_matrices.csv', index=False)
    pd.DataFrame([{'check': k, **v} for k, v in (res['checks'] | {'Early-numbered children only': res['recording_order']['early_children_only']}).items()]).round(4).to_csv(tables / 'checks.csv', index=False)

    fig, ax = plt.subplots(figsize=(6.8, 4)); pos = np.arange(len(names))[::-1] - np.array([0] * 6 + [.3])
    for (s, (lab, c)), dy in zip(STUDIES.items(), (.14, -.14)):
        t = T[T.study == s].set_index('model').loc[names]; ax.errorbar(t.auroc, pos + dy, xerr=[t.auroc - t.auroc_low, t.auroc_high - t.auroc], fmt='o', color=c, ms=6, lw=2, label=lab)
        for x, yy in zip(t.auroc, pos + dy): ax.text(1.012, yy, f'{x:.2f}', va='center', fontsize=8)
    ax.axvline(.5, color=MUTED, lw=1, ls=':'); ax.text(.505, 6.5, 'chance', fontsize=8, color=MUTED); ax.axhline(.35, color=GRID, lw=1)
    ax.set(yticks=pos, yticklabels=[title(n) for n in names], xlabel='AUROC, with 95% interval', xlim=(.45, 1.06), xticks=[.5, .6, .7, .8, .9, 1], ylim=(-.8, 6.8)); ax.tick_params(axis='y', colors=INK, length=0)
    ax.legend(frameon=False, loc='upper center', bbox_to_anchor=(.35, -.13), ncol=2); save(fig, out, '1_auroc_all_models')

    fig, axes = plt.subplots(1, 7, figsize=(15.5, 2.8), sharey=True)
    for ax, n in zip(axes, names):
        ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
        for (s, (lab, c)), h in zip(STUDIES.items(), (.14, .04)):
            f, t, _ = M.roc_curve(part[s].dyslexia, part[s][n]); ax.plot(f, t, color=c, lw=2, label=lab); ax.text(.98, h, f"{lab.split(' (')[0]} {T[(T.study == s) & (T.model == n)].auroc.iloc[0]:.2f}", ha='right', fontsize=8)
        ax.set_title(title(n), fontsize=9, loc='left'); ax.set(xlabel='False positive rate', aspect='equal', xticks=[0, .5, 1])
    axes[0].set_ylabel('True positive rate'); fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.09)); fig.tight_layout(); save(fig, out, '2_roc_curves')

    cmap = matplotlib.colors.LinearSegmentedColormap.from_list('b', ['#f3f8fe', BLUE]); fig, axes = plt.subplots(2, 7, figsize=(16, 5))
    for r, s in enumerate(STUDIES):
        for ax, n in zip(axes[r], names):
            c = M.confusion_matrix(part[s].dyslexia, part[s][n] >= .5); share = c / c.sum(1, keepdims=True); ax.imshow(share, cmap=cmap, vmin=0, vmax=1)
            for i in range(2):
                for j in range(2): ax.text(j, i, f'{c[i, j]}\n{share[i, j]:.0%}', ha='center', va='center', color='white' if share[i, j] > .6 else INK)
            ax.set(xticks=[0, 1], xticklabels=CLASSES, yticks=[0, 1], yticklabels=CLASSES if n == names[0] else []); ax.spines[:].set_visible(False); ax.tick_params(length=0, labelsize=8)
            if r == 0: ax.set_title(title(n), fontsize=9)
            else: ax.set_xlabel('Model says')
        axes[r, 0].set_ylabel(f"{('Development', 'Locked test')[r]}\nTrue label")
    fig.tight_layout(); save(fig, out, '3_confusion_matrices')

    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4)); cover = []
    for s, (lab, c) in STUDIES.items():
        y, p = part[s].dyslexia.to_numpy(), part[s][winner].to_numpy(); pr, rc, _ = M.precision_recall_curve(y, p); axes[0].plot(rc, pr, color=c, lw=2, label=lab)
        bins = np.array_split(np.argsort(p), 5 if len(y) > 40 else 3); axes[1].plot([p[b].mean() for b in bins], [y[b].mean() for b in bins], 'o-', color=c, lw=2, ms=6)
        o = np.argsort(-np.abs(p - .5)); right = ((p >= .5) == y)[o]; k = np.arange(5, len(y) + 1); axes[2].plot(k / len(y), [right[:i].mean() for i in k], color=c, lw=2); cover += [{'study': s, 'share_answered': i / len(y), 'accuracy': right[:i].mean()} for i in k]
    axes[0].axhline(.5, color=MUTED, lw=1, ls=':'); axes[1].plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
    for ax, t, a, b in zip(axes, ('Precision and recall (dotted: chance)', 'Calibration, equal groups', '“Not sure” trade-off'), ('Recall', 'Predicted chance of dyslexia', 'Share of children answered'), ('Precision', 'Share who have dyslexia', 'Accuracy when answering')):
        ax.set_title(t, fontsize=9, loc='left'); ax.set(xlabel=a, ylabel=b, xlim=(0, 1), ylim=(0, 1.03))
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.07)); fig.tight_layout(); save(fig, out, '4_winner_detail'); pd.DataFrame(cover).round(4).to_csv(tables / 'not_sure_tradeoff.csv', index=False)

    d = pd.read_csv(folder / 'measures_by_task.csv'); d.round(5).to_csv(tables / 'measures_by_task.csv', index=False); z = d.copy(); z[list(LABEL)] = d.groupby('task')[list(LABEL)].transform(lambda x: (x - x.mean()) / x.std())
    a = z.groupby('child').mean(numeric_only=True); G = pd.DataFrame([{'measure': m, 'name': LABEL[m], **dict(zip(('g', 'g_low', 'g_high'), hedges(a[a.dyslexia == 1][m], a[a.dyslexia == 0][m]))), 'auroc_alone': M.roc_auc_score(a.dyslexia, a[m])} for m in LABEL]).sort_values('g')
    G.round(4).to_csv(tables / 'measures.csv', index=False); fig, ax = plt.subplots(figsize=(6.6, 4.6)); ax.errorbar(G.g, range(len(G)), xerr=[G.g - G.g_low, G.g_high - G.g], fmt='o', color=BLUE, ms=6, lw=2); ax.axvline(0, color=MUTED, lw=1, ls=':')
    ax.set(yticks=range(len(G)), yticklabels=G.name, xlabel='Difference between groups (Hedges’ g; right = higher in dyslexia)'); ax.tick_params(axis='y', colors=INK, length=0); ax.grid(axis='x', color=GRID, lw=.6); ax.set_axisbelow(True); save(fig, out, '5_group_differences')

    fig, axes = plt.subplots(1, 3, figsize=(9, 3.4), sharey=True); rng = np.random.default_rng(1)
    for ax, t, lab in zip(axes, TASKS, ('Syllables', 'Meaningful text', 'Made-up words')):
        for k, c in ((0, BLUE), (1, ORANGE)):
            v = np.exp(d[(d.task == t) & (d.dyslexia == k)].reading_time) / 1000; ax.scatter(k + rng.uniform(-.15, .15, len(v)), v, s=26, color=c, edgecolor='white', lw=.8); ax.plot([k - .28, k + .28], [v.median()] * 2, color=INK, lw=2); ax.text(k + .32, v.median(), f'{v.median():.0f} s', va='center', fontsize=8)
        ax.set_title(lab, fontsize=9, loc='left'); ax.set(xticks=[0, 1], xticklabels=CLASSES, xlim=(-.5, 1.65)); ax.tick_params(axis='x', colors=INK, length=0); ax.grid(axis='y', color=GRID, lw=.6); ax.set_axisbelow(True)
    axes[0].set_ylim(0, 1.05 * np.exp(d.reading_time.max()) / 1000); axes[0].set_ylabel('Reading time in seconds (line: middle value)'); fig.tight_layout(); save(fig, out, '6_reading_time')
    print(T[['study', 'model', 'auroc', 'auroc_low', 'auroc_high', 'log_loss', 'accuracy', 'macro_f1', 'sensitivity', 'specificity', 'true_positive', 'false_negative', 'false_positive', 'true_negative']].round(3).to_string()); print(G.round(2).to_string())


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
