"""Every table and figure for the movement tournament, written as csv, png and pdf."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn import metrics as M

from features import ACTIVITIES
from tournament import LENGTH, SIMPLEST_FIRST, answer, child_weights, interval, load

BLUE, ORANGE, INK, MUTED, GRID = '#257de0', '#f47230', '#191919', '#666666', '#e6e6e6'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'axes.edgecolor': '#bbbbbb', 'axes.labelcolor': INK, 'text.color': INK,
                     'xtick.color': MUTED, 'ytick.color': MUTED, 'axes.spines.top': False, 'axes.spines.right': False, 'pdf.fonttype': 42})
STUDIES = {'development': ('Development (cross-validated)', BLUE), 'locked_test': ('Locked test (new children)', ORANGE)}
NAMES, KEYS, LABELS = SIMPLEST_FIRST + [LENGTH], list(ACTIVITIES), list(ACTIVITIES.values())
SHORT = ['Turns', 'Imitate', 'Joint att.']


def save(fig, out, name):
    for end in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{end}', dpi=300, bbox_inches='tight', facecolor='white')
    plt.close(fig)


def main(folder, out):
    res, z, tables = json.load(open(folder / 'results.json')), np.load(folder / 'predictions.npz'), out / 'tables'
    if (folder / 'one_piece.json').exists():
        res['checks'] |= json.load(open(folder / 'one_piece.json'))
    d, data, y, child, dev, locked, columns = load(folder)
    winner, prior, rows_of = res['winner'], np.array(res['prior']), {'development': dev, 'locked_test': locked}
    title = lambda n: n + (' (winner)' if n == winner else '')
    overall, each, roc, conf = [], [], [], []
    for s, r in rows_of.items():
        W = child_weights(child[r], 300)
        for n in NAMES:
            p = z[n][r]; said = answer(p, prior); c = res[s][n]
            rep = M.classification_report(y[r], said, labels=[0, 1, 2], output_dict=True, zero_division=0)
            low, high = interval([M.f1_score(y[r], said, average='macro', sample_weight=w) for w in W])
            overall.append({'study': s, 'model': n, 'winner': n == winner, 'recordings': len(r), 'children': len(set(child[r])), **c, 'macro_f1': rep['macro avg']['f1-score'], 'macro_f1_low': low, 'macro_f1_high': high, 'macro_precision': rep['macro avg']['precision'],
                            'accuracy': (said == y[r]).mean(), 'balanced_accuracy': M.balanced_accuracy_score(y[r], said), 'brier': ((p - np.eye(3)[y[r]]) ** 2).sum(1).mean(), 'cohen_kappa': M.cohen_kappa_score(y[r], said), 'matthews': M.matthews_corrcoef(y[r], said)})
            cm = M.confusion_matrix(y[r], said, labels=[0, 1, 2])
            for k in range(3):
                q = rep[str(k)]; tn = cm.sum() - cm[k].sum() - cm[:, k].sum() + cm[k, k]
                each.append({'study': s, 'model': n, 'activity': LABELS[k], 'recordings': int(q['support']), 'auroc': c[f'auc_{KEYS[k]}'], 'average_precision': M.average_precision_score(y[r] == k, p[:, k]), 'precision': q['precision'], 'recall': q['recall'], 'specificity': tn / (cm.sum() - cm[k].sum()), 'f1': q['f1-score']})
                conf.append({'study': s, 'model': n, 'true_activity': LABELS[k], **{f'model_says_{LABELS[j]}': cm[k, j] for j in range(3)}})
                f, t, h = M.roc_curve(y[r] == k, p[:, k]); roc += [{'study': s, 'model': n, 'activity': LABELS[k], 'false_positive_rate': a, 'true_positive_rate': b, 'threshold': v} for a, b, v in zip(f, t, h)]
    T, E = pd.DataFrame(overall).rename(columns={k: k.replace('auc', 'auroc') for k in overall[0]}), pd.DataFrame(each)
    for name, t in (('all_metrics', T), ('metrics_by_activity', E), ('roc_points', pd.DataFrame(roc)), ('confusion_matrices', pd.DataFrame(conf))):
        t.round(4).to_csv(tables / f'{name}.csv', index=False)
    pd.DataFrame([{'check': k, **v} for k, v in res['checks'].items()]).round(4).to_csv(tables / 'checks.csv', index=False)
    people = pd.concat([pd.DataFrame({'study': s, 'recording': d.k[r], 'child': child[r], 'model': n, 'true_activity': [LABELS[k] for k in y[r]], 'model_says': [LABELS[k] for k in answer(z[n][r], prior)], **{f'chance_{LABELS[k]}': z[n][r][:, k] for k in range(3)}}) for s, r in rows_of.items() for n in NAMES])
    people.round(4).to_csv(tables / 'predictions.csv', index=False)

    fig, ax = plt.subplots(figsize=(6.8, 4)); pos = np.arange(8)[::-1] - np.array([0] * 7 + [.3])
    for (s, (lab, c)), dy in zip(STUDIES.items(), (.14, -.14)):
        t = T[T.study == s].set_index('model').loc[NAMES]; ax.errorbar(t.auroc, pos + dy, xerr=[t.auroc - t.auroc_low, t.auroc_high - t.auroc], fmt='o', color=c, ms=6, lw=2, label=lab)
        for x, yy in zip(t.auroc, pos + dy): ax.text(1.0, yy, f'{x:.2f}', va='center', fontsize=8)
    ax.plot([.5, .5], [-.8, 7.35], color=MUTED, lw=1, ls=':'); ax.text(.5, 7.45, 'chance', fontsize=8, color=MUTED, ha='center'); ax.axhline(.35, color=GRID, lw=1)
    ax.set(yticks=pos, yticklabels=[title(n) for n in NAMES], xlabel='AUROC averaged over the three activities, with 95% interval', xlim=(.45, 1.05), xticks=[.5, .6, .7, .8, .9], ylim=(-.8, 7.7)); ax.tick_params(axis='y', colors=INK, length=0)
    ax.legend(frameon=False, loc='upper center', bbox_to_anchor=(.35, -.13), ncol=2); save(fig, out, '1_auroc_all_models')

    fig, axes = plt.subplots(1, 3, figsize=(9, 3.4), sharey=True)
    for k, ax in enumerate(axes):
        ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
        for (s, (lab, c)), h in zip(STUDIES.items(), (.13, .04)):
            f, t, _ = M.roc_curve(y[rows_of[s]] == k, z[winner][rows_of[s]][:, k]); ax.plot(f, t, color=c, lw=2, label=lab); ax.text(.98, h, f"{lab.split(' (')[0]} {res[s][winner][f'auc_{KEYS[k]}']:.2f}", ha='right', fontsize=8)
        ax.set_title(f'{LABELS[k]} against the rest', fontsize=9, loc='left'); ax.set(xlabel='False positive rate', aspect='equal', xticks=[0, .5, 1])
    axes[0].set_ylabel('True positive rate'); fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.06)); fig.tight_layout(); save(fig, out, '2_roc_curves_winner')

    cmap = matplotlib.colors.LinearSegmentedColormap.from_list('b', ['#f3f8fe', BLUE]); fig, axes = plt.subplots(2, 8, figsize=(17, 4.9))
    for row, s in enumerate(STUDIES):
        for ax, n in zip(axes[row], NAMES):
            c = M.confusion_matrix(y[rows_of[s]], answer(z[n][rows_of[s]], prior), labels=[0, 1, 2]); share = c / c.sum(1, keepdims=True); ax.imshow(share, cmap=cmap, vmin=0, vmax=1)
            for i in range(3):
                for j in range(3): ax.text(j, i, f'{c[i, j]}\n{share[i, j]:.0%}', ha='center', va='center', fontsize=8, color='white' if share[i, j] > .6 else INK)
            ax.set(xticks=range(3), xticklabels=SHORT, yticks=range(3), yticklabels=SHORT if n == NAMES[0] else []); ax.spines[:].set_visible(False); ax.tick_params(length=0, labelsize=7.5)
            if row == 0: ax.set_title(title(n), fontsize=9)
            else: ax.set_xlabel('Model says')
        axes[row, 0].set_ylabel(f"{('Development', 'Locked test')[row]}\nTrue activity")
    fig.tight_layout(); save(fig, out, '3_confusion_matrices')

    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4)); cover = []
    for s, (lab, c) in STUDIES.items():
        r = rows_of[s]; p = z[winner][r]; there, q = np.eye(3)[y[r]].ravel(), p.ravel()
        pr, rc, _ = M.precision_recall_curve(there, q); axes[0].plot(rc, pr, color=c, lw=2, label=lab); bins = np.array_split(np.argsort(q), 10); axes[1].plot([q[b].mean() for b in bins], [there[b].mean() for b in bins], 'o-', color=c, lw=2, ms=6)
        fair = p / prior; fair /= fair.sum(1, keepdims=True); o = np.argsort(-fair.max(1)); said = fair.argmax(1); k = np.arange(len(r) // 7, len(r) + 1, 5)
        acc = [M.recall_score(y[r][o[:i]], said[o[:i]], labels=np.unique(y[r][o[:i]]), average='macro', zero_division=0) for i in k]; axes[2].plot(k / len(r), acc, color=c, lw=2); cover += [{'study': s, 'share_answered': i / len(r), 'balanced_accuracy': a} for i, a in zip(k, acc)]
    axes[0].axhline(1 / 3, color=MUTED, lw=1, ls=':'); axes[1].plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':'); axes[2].axhline(1 / 3, color=MUTED, lw=1, ls=':')
    for ax, t, a, b in zip(axes, ('Precision and recall (dotted: chance)', 'Calibration, ten equal groups', '“Not sure” trade-off (dotted: chance)'), ('Recall', 'Predicted chance of the activity', 'Share of recordings answered'), ('Precision', 'Share with that activity', 'Balanced accuracy when answering')):
        ax.set_title(t, fontsize=9, loc='left'); ax.set(xlabel=a, ylabel=b, xlim=(0, 1), ylim=(0, 1.03))
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.07)); fig.tight_layout(); save(fig, out, '4_winner_detail'); pd.DataFrame(cover).round(4).to_csv(tables / 'not_sure_tradeoff.csv', index=False)

    C = res['checks']; fig, ax = plt.subplots(figsize=(7.2, 4.4)); lab = ['All development recordings'] + list(C); v = [res['development'][winner]] + list(C.values()); pos = np.arange(len(lab))[::-1]; a = np.array([[x['auc'], x['auc_low'], x['auc_high']] for x in v])
    ax.errorbar(a[:, 0], pos, xerr=[a[:, 0] - a[:, 1], a[:, 2] - a[:, 0]], fmt='o', color=BLUE, ms=6, lw=2); ax.axvline(.5, color=MUTED, lw=1, ls=':'); ax.set(yticks=pos, yticklabels=lab, xlabel='AUROC of the winner in development, with 95% interval (dotted: chance)', xlim=(.45, 1)); ax.tick_params(axis='y', colors=INK, length=0)
    ax.grid(axis='x', color=GRID, lw=.6); ax.set_axisbelow(True); save(fig, out, '5_checks')

    A = pd.DataFrame(data['averages'][dev], columns=columns); g = (A - A.mean()) / A.std(); rows = [{'measure': m, **{LABELS[k]: g.loc[y[dev] == k, m].mean() for k in range(3)}} for m in columns]
    G = pd.DataFrame(rows).set_index('measure'); G.round(4).to_csv(tables / 'measures_by_activity.csv'); top = G.loc[(G.max(1) - G.min(1)).sort_values(ascending=False).index[:14]]
    fig, ax = plt.subplots(figsize=(5.6, 5)); div = matplotlib.colors.LinearSegmentedColormap.from_list('d', [ORANGE, '#f2f2f2', BLUE]); m = np.abs(top.to_numpy()).max(); im = ax.imshow(top, cmap=div, vmin=-m, vmax=m, aspect='auto')
    for i in range(len(top)):
        for j in range(3): ax.text(j, i, f'{top.iloc[i, j]:+.2f}'.replace('-', '−'), ha='center', va='center', fontsize=8, color='white' if abs(top.iloc[i, j]) > .75 * m else INK)
    ax.set(xticks=range(3), xticklabels=LABELS, yticks=range(len(top)), yticklabels=[c[0].upper() + c[1:] for c in top.index], xlabel='Average, in standard deviations from the mean of all recordings'); ax.tick_params(length=0, colors=INK); ax.spines[:].set_visible(False); save(fig, out, '6_what_differs')
    print(T.drop(columns=['winner']).round(3).to_string()); print(E[E.model == winner].round(3).to_string()); print(top.round(2))


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
