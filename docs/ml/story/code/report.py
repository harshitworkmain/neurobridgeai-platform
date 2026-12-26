"""Every table and figure for the story tournament, written as csv, png and pdf."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn import metrics as M

from features import ELEMENTS
from tournament import CUT, LENGTH, SIMPLEST_FIRST, final_score, interval, kappa, load, weights

BLUE, ORANGE, INK, MUTED, GRID = '#257de0', '#f47230', '#191919', '#666666', '#e6e6e6'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'axes.edgecolor': '#bbbbbb', 'axes.labelcolor': INK, 'text.color': INK,
                     'xtick.color': MUTED, 'ytick.color': MUTED, 'axes.spines.top': False, 'axes.spines.right': False, 'pdf.fonttype': 42})
STUDIES = {'development': ('Development (cross-validated)', BLUE), 'locked_test': ('Locked test (new children)', ORANGE)}
PARTS, NAMES = list(ELEMENTS.values()), SIMPLEST_FIRST + [LENGTH]
HUMAN = 'first rater vs expert'


def save(fig, out, name):
    for end in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{end}', dpi=300, bbox_inches='tight', facecolor='white')
    plt.close(fig)


def detail(y, p, cut):
    """One model, one part of the story. `clear` columns are about the yes/no question "is it clearly there"."""
    s, there, chance = final_score(p), y >= cut, p[:, cut:].sum(1)
    said = s >= cut
    tn, fp, fn, tp = M.confusion_matrix(there, said, labels=[False, True]).ravel()
    return {'children': len(y), 'kappa': kappa(y[:, None], s[:, None])[0], 'exact': (s == y).mean(), 'within_one': (abs(s - y) <= 1).mean(), 'mean_absolute_error': abs(s - y).mean(),
            'macro_f1': M.f1_score(y, s, average='macro', labels=np.unique(y), zero_division=0), 'macro_precision': M.precision_score(y, s, average='macro', labels=np.unique(y), zero_division=0),
            'macro_recall': M.recall_score(y, s, average='macro', labels=np.unique(y), zero_division=0), 'log_loss': -np.log(p[np.arange(len(y)), y]).mean(),
            'clear_auroc': M.roc_auc_score(there, chance), 'clear_average_precision': M.average_precision_score(there, chance), 'clear_brier': M.brier_score_loss(there, chance),
            'clear_sensitivity': tp / (tp + fn), 'clear_specificity': tn / (tn + fp), 'clear_balanced_accuracy': (tp / (tp + fn) + tn / (tn + fp)) / 2,
            'clear_true_positive': tp, 'clear_false_negative': fn, 'clear_false_positive': fp, 'clear_true_negative': tn}


def main(folder, out):
    res, z, tables = json.load(open(folder / 'results.json')), np.load(folder / 'predictions.npz'), out / 'tables'
    a, _, Y, dev, locked = load(folder)
    winner, rows_of = res['winner'], {'development': dev, 'locked_test': locked}
    assert (z['dev'] == dev).all() and (z['locked'] == locked).all()
    P = {s: {n: z[f'dev_{n}'].mean(0) if s == 'development' else z[f'locked_{n}'] for n in NAMES} for s in STUDIES}
    title = lambda n: n.replace(' (fine-tuned)', '') + (' (winner)' if n == winner else '')

    parts, overall, roc, conf, people = [], [], [], [], []
    for s, r in rows_of.items():
        for n in NAMES:
            d = [detail(Y[r, k], P[s][n][:, k], CUT[k]) for k in range(len(PARTS))]
            parts += [{'study': s, 'model': n, 'part': PARTS[k], 'clear_from_score': CUT[k], **d[k]} for k in range(len(PARTS))]
            c, mean = res[s][n], pd.DataFrame(d).mean()
            f1 = lambda i: np.mean([M.f1_score(Y[r[i], k], final_score(P[s][n][i, k]), average='macro', labels=np.unique(Y[r[i], k]), zero_division=0) for k in range(len(PARTS))])
            rng = np.random.default_rng(2026)
            low, high = interval([f1(rng.integers(0, len(r), len(r))) for _ in range(300)])
            overall.append({'study': s, 'model': n, 'winner': n == winner, 'children': len(r), **{k: c[k] for k in ('kappa', 'kappa_low', 'kappa_high', 'auroc', 'log_loss', 'exact', 'within_one')},
                            'macro_f1': mean.macro_f1, 'macro_f1_low': low, 'macro_f1_high': high, 'macro_precision': mean.macro_precision, 'macro_recall': mean.macro_recall, 'mean_absolute_error': mean.mean_absolute_error,
                            'average_precision': mean.clear_average_precision, 'brier': mean.clear_brier, 'sensitivity': mean.clear_sensitivity, 'specificity': mean.clear_specificity, 'balanced_accuracy': mean.clear_balanced_accuracy})
            for k, part in enumerate(PARTS):
                p = P[s][n][:, k]
                roc += [{'study': s, 'model': n, 'part': part, 'false_positive_rate': f, 'true_positive_rate': t, 'threshold': h} for f, t, h in zip(*M.roc_curve(Y[r, k] >= CUT[k], p[:, CUT[k]:].sum(1)))]
                c4 = M.confusion_matrix(Y[r, k], final_score(p), labels=range(4))
                conf += [{'study': s, 'model': n, 'part': part, 'rater_score': i, **{f'model_{j}': c4[i, j] for j in range(4)}} for i in range(4)]
                people += [{'study': s, 'child': c, 'model': n, 'part': part, 'rater_score': t, 'model_score': g, **{f'chance_{j}': v[j] for j in range(4)}} for c, t, g, v in zip(a.ID.to_numpy()[r], Y[r, k], final_score(p), p)]
    T, D = pd.DataFrame(overall), pd.DataFrame(parts)
    for name, t in (('all_metrics', T), ('metrics_by_part', D), ('roc_points', pd.DataFrame(roc)), ('confusion_matrices', pd.DataFrame(conf)), ('predictions', pd.DataFrame(people))):
        t.round(4).to_csv(tables / f'{name}.csv', index=False)
    flat = lambda v: {k: x for k, x in v.items() if not isinstance(x, dict)}
    pd.DataFrame([{'check': k, **flat(v)} for k, v in res['checks'].items()]).round(4).to_csv(tables / 'checks.csv', index=False)
    E = res['expert_50']
    agree = [('First rater vs expert', E[HUMAN])] + [(f'{n} {k}', E[n][k]) for n in NAMES for k in ('vs first rater', 'vs expert')]
    pd.DataFrame([{'pair': k, 'kappa': v['kappa'], 'kappa_low': v['interval'][0], 'kappa_high': v['interval'][1], 'exact': v['exact'], 'within_one': v['within_one'], **{ELEMENTS[e]: x for e, x in v['by_part'].items()}} for k, v in agree]).round(4).to_csv(tables / 'human_agreement.csv', index=False)

    fig, axes = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
    pos = np.arange(len(NAMES))[::-1] - np.array([0] * 7 + [.3])
    for (s, (lab, c)), dy in zip(STUDIES.items(), (.14, -.14)):
        t = T[T.study == s].set_index('model').loc[NAMES]
        axes[0].errorbar(t.kappa, pos + dy, xerr=[t.kappa - t.kappa_low, t.kappa_high - t.kappa], fmt='o', color=c, ms=6, lw=2, label=lab); axes[1].plot(t.auroc, pos + dy, 'o', color=c, ms=6)
        for ax, v, x in ((axes[0], t.kappa, .72), (axes[1], t.auroc, .92)):
            for u, yy in zip(v, pos + dy): ax.text(x, yy, f'{u:.2f}', va='center', fontsize=8)
    axes[0].set(yticks=pos, yticklabels=[title(n) for n in NAMES], xlabel='Agreement with the rater (weighted kappa, 95% interval)', xlim=(0, .77), ylim=(-.8, 7.7)); axes[1].set(xlabel='AUROC, “is this part clearly there”', xlim=(.5, .95), xticks=[.5, .6, .7, .8, .9])
    axes[0].plot([E[HUMAN]['kappa']] * 2, [-.8, 7.35], color=INK, lw=1, ls='--'); axes[0].text(E[HUMAN]['kappa'], 7.45, 'second human, 50 stories', fontsize=8, ha='center')
    for ax in axes: ax.tick_params(axis='y', colors=INK, length=0); ax.axhline(.35, color=GRID, lw=1); ax.grid(axis='x', color=GRID, lw=.6); ax.set_axisbelow(True)
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', bbox_to_anchor=(.5, -.06), ncol=2); fig.tight_layout(); save(fig, out, '1_kappa_and_auroc_all_models')

    fig, axes = plt.subplots(1, 7, figsize=(15.5, 2.9), sharey=True)
    for k, ax in enumerate(axes):
        ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
        for (s, (lab, c)), h in zip(STUDIES.items(), (.14, .04)):
            y, p = Y[rows_of[s], k] >= CUT[k], P[s][winner][:, k, CUT[k]:].sum(1); f, t, _ = M.roc_curve(y, p); ax.plot(f, t, color=c, lw=2, label=lab)
            ax.text(.98, h, f"{lab.split(' (')[0]} {res[s][winner]['auroc_by_part'][list(ELEMENTS)[k]]:.2f}", ha='right', fontsize=8)
        ax.set_title(f'{PARTS[k]} ({CUT[k]} or more)', fontsize=9, loc='left'); ax.set(xlabel='False positive rate', aspect='equal', xticks=[0, .5, 1])
    axes[0].set_ylabel('True positive rate'); fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.09)); fig.tight_layout(); save(fig, out, '2_roc_curves_winner')

    cmap = matplotlib.colors.LinearSegmentedColormap.from_list('b', ['#f3f8fe', BLUE]); fig, axes = plt.subplots(2, 7, figsize=(16, 5.3))
    for row, s in enumerate(STUDIES):
        for k, ax in enumerate(axes[row]):
            c = M.confusion_matrix(Y[rows_of[s], k], final_score(P[s][winner][:, k]), labels=range(4)); share = c / np.maximum(c.sum(1, keepdims=True), 1); ax.imshow(share, cmap=cmap, vmin=0, vmax=1)
            for i in range(4):
                for j in range(4): ax.text(j, i, c[i, j], ha='center', va='center', fontsize=8, color='white' if share[i, j] > .6 else INK)
            ax.set(xticks=range(4), yticks=range(4)); ax.spines[:].set_visible(False); ax.tick_params(length=0, labelsize=8)
            if row == 0: ax.set_title(PARTS[k], fontsize=9)
            else: ax.set_xlabel('Model’s score')
        axes[row, 0].set_ylabel(f"{('Development', 'Locked test')[row]}\nRater’s score")
    fig.tight_layout(); save(fig, out, '3_confusion_matrices_winner')

    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4)); cover = []
    for s, (lab, c) in STUDIES.items():
        r, p = rows_of[s], P[s][winner]; there = np.concatenate([Y[r, k] >= CUT[k] for k in range(7)]); q = np.concatenate([p[:, k, CUT[k]:].sum(1) for k in range(7)])
        pr, rc, _ = M.precision_recall_curve(there, q); axes[0].plot(rc, pr, color=c, lw=2, label=lab); bins = np.array_split(np.argsort(q), 10); axes[1].plot([q[b].mean() for b in bins], [there[b].mean() for b in bins], 'o-', color=c, lw=2, ms=6)
        sure = p.max(-1).ravel(); right = (final_score(p) == Y[r]).ravel()[np.argsort(-sure)]; k = np.arange(20, len(right) + 1); acc = np.cumsum(right)[k - 1] / k; axes[2].plot(k / len(right), acc, color=c, lw=2)
        cover += [{'study': s, 'share_scored': i / len(right), 'exact_agreement': v} for i, v in zip(k[::5], acc[::5])]
    axes[0].axhline(np.mean(Y >= CUT), color=MUTED, lw=1, ls=':'); axes[1].plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
    for ax, t, x, y in zip(axes, ('Precision and recall (dotted: chance)', 'Calibration, ten equal groups', '“Not sure” trade-off'), ('Recall', 'Predicted chance the part is clearly there', 'Share of scores given'), ('Precision', 'Share where it is', 'Same score as the rater')):
        ax.set_title(t, fontsize=9, loc='left'); ax.set(xlabel=x, ylabel=y, xlim=(0, 1), ylim=(0, 1.03))
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.07)); fig.tight_layout(); save(fig, out, '4_winner_detail'); pd.DataFrame(cover).round(4).to_csv(tables / 'not_sure_tradeoff.csv', index=False)

    both = a.expert_Char.notna().to_numpy()[locked]; first, expert, guess, w = Y[locked][both], a[['expert_' + e for e in ELEMENTS]].to_numpy()[locked][both].astype(int), final_score(P['locked_test'][winner][both]), weights(50)
    fig, ax = plt.subplots(figsize=(7, 4)); pos = np.arange(8)[::-1] + np.array([0] * 7 + [-.3])
    for who, c, dy, lab in ((expert, INK, .14, 'Second human (expert)'), (guess, BLUE, -.14, f'Winner ({winner.split(" (")[0]})')):
        v = kappa(first, who); b = np.array([kappa(first, who, i) for i in w]); v, b = np.append(v, v.mean()), np.column_stack([b, b.mean(1)]); lo, hi = np.percentile(b, [2.5, 97.5], axis=0)
        ax.errorbar(v, pos + dy, xerr=[np.maximum(v - lo, 0), np.maximum(hi - v, 0)], fmt='o', color=c, ms=6, lw=2, label=lab)
        for x, yy in zip(v, pos + dy): ax.text(1.03, yy, f'{x:.2f}', va='center', fontsize=8)
    ax.axvline(0, color=MUTED, lw=1, ls=':'); ax.axhline(.35, color=GRID, lw=1); ax.set(yticks=pos, yticklabels=PARTS + ['Average'], xlabel='Agreement with the first rater on 50 locked stories (weighted kappa)', xlim=(-.35, 1.12)); ax.tick_params(axis='y', colors=INK, length=0)
    ax.legend(frameon=False, loc='upper center', bbox_to_anchor=(.4, -.13), ncol=2); save(fig, out, '5_model_vs_human')

    fig, ax = plt.subplots(figsize=(8.6, 4)); G = np.array([list(res['development'][n]['kappa_by_part'].values()) for n in NAMES]); ax.imshow(G, cmap=cmap, vmin=0, vmax=1, aspect='auto')
    for i in range(len(NAMES)):
        for j in range(7): ax.text(j, i, f'{G[i, j]:.2f}', ha='center', va='center', color='white' if G[i, j] > .6 else INK)
    ax.set(xticks=range(7), xticklabels=[p.replace('Describing ', 'Describing\n') for p in PARTS], yticks=range(len(NAMES)), yticklabels=[title(n) for n in NAMES]); ax.xaxis.tick_top(); ax.tick_params(length=0, colors=INK); ax.spines[:].set_visible(False)
    ax.set_xlabel('Weighted kappa in development (0 is luck, 1 is perfect)'); save(fig, out, '6_kappa_by_part')
    print(T.drop(columns=['winner', 'children']).round(3).to_string()); print(D[D.model == winner].round(2).to_string())


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
