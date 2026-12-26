"""Every table and figure for the speech sounds tournament, written as csv, png and pdf."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn import metrics as M

from experts import read_experts
from tournament import NAME_ONLY, SIMPLEST_FIRST, honest_calls, interval, speaker_weights

BLUE, ORANGE, INK, MUTED, GRID = '#257de0', '#f47230', '#191919', '#666666', '#e6e6e6'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'axes.edgecolor': '#bbbbbb', 'axes.labelcolor': INK, 'text.color': INK,
                     'xtick.color': MUTED, 'ytick.color': MUTED, 'axes.spines.top': False, 'axes.spines.right': False, 'pdf.fonttype': 42})
STUDIES = {'development': ('Development (cross-validated)', BLUE), 'locked_test': ('Locked test (new speakers)', ORANGE)}
NAMES, CLASSES = SIMPLEST_FIRST + [NAME_ONLY], ['Right', 'Wrong']
LIKE = {'AA': 'father', 'AE': 'cat', 'AH': 'cup', 'AO': 'dog', 'AW': 'cow', 'AY': 'my', 'B': 'b', 'CH': 'ch', 'D': 'd', 'DH': 'this', 'EH': 'bed', 'ER': 'bird', 'EY': 'day', 'F': 'f', 'G': 'g', 'HH': 'h', 'IH': 'sit', 'IY': 'see', 'JH': 'j', 'K': 'k', 'L': 'l',
        'M': 'm', 'N': 'n', 'NG': 'ng', 'OW': 'go', 'OY': 'boy', 'P': 'p', 'R': 'r', 'S': 's', 'SH': 'sh', 'T': 't', 'TH': 'think', 'UH': 'book', 'UW': 'too', 'V': 'v', 'W': 'w', 'Y': 'y', 'Z': 'z', 'ZH': 'vision'}


def save(fig, out, name):
    for end in ('png', 'pdf'):
        fig.savefig(out / 'figures' / f'{name}.{end}', dpi=300, bbox_inches='tight', facecolor='white')
    plt.close(fig)


def counts(y, c):
    tn, fp, fn, tp = M.confusion_matrix(y, c, labels=[0, 1]).ravel()
    r = M.classification_report(y, c, output_dict=True, zero_division=0)
    return {'macro_f1': r['macro avg']['f1-score'], 'macro_precision': r['macro avg']['precision'], 'macro_recall': r['macro avg']['recall'], 'precision_wrong': r['1']['precision'], 'recall_wrong': r['1']['recall'], 'f1_wrong': r['1']['f1-score'], 'specificity': tn / (tn + fp),
            'balanced_accuracy': M.balanced_accuracy_score(y, c), 'accuracy': (tn + tp) / len(y), 'cohen_kappa': M.cohen_kappa_score(y, c), 'matthews': M.matthews_corrcoef(y, c), 'true_positive': int(tp), 'false_negative': int(fn), 'false_positive': int(fp), 'true_negative': int(tn)}


def main(folder, out, root):
    res, d, tables = json.load(open(folder / 'results.json')), pd.read_pickle(folder / 'predictions.pkl'), out / 'tables'
    winner, part = res['winner'], {'development': d[d.part == 'train'], 'locked_test': d[d.part == 'test']}
    title = lambda n: n + (' (winner)' if n == winner else '')
    said = {}
    for n in NAMES:
        z = np.load(folder / f'cv_{n.replace(" ", "_")}.npz'); p = z['P'].mean(0)[None]  # average prediction per sound; the cut-off still comes from the other folds of repeat 1
        said['development', n], said['locked_test', n] = honest_calls(part['development'].wrong.to_numpy(), p, z['fold'][:1])[0], (part['locked_test'][n] >= res['cut'][n]).astype(int).to_numpy()
    rows, roc = [], []
    for s, t in part.items():
        for g, m in {'all': np.ones(len(t), bool), 'children': (t.child == 1).to_numpy(), 'adults': (t.child == 0).to_numpy()}.items():
            y, W = t.wrong.to_numpy()[m], speaker_weights(t.speaker.to_numpy()[m], 200)
            for n in NAMES:
                p, c, r = t[n].to_numpy()[m], said[s, n][m], res[s][n][g]
                low, high = interval([M.f1_score(y, c, sample_weight=w) for w in W])
                rows.append({'study': s, 'group': g, 'model': n, 'winner': n == winner, 'speakers': t.speaker[m].nunique(), 'sounds': len(y), 'wrong': int(y.sum()), 'auroc': r['auc'], 'auroc_low': r['auc_low'], 'auroc_high': r['auc_high'], 'auroc_same_sound': r['auc_same_sound'],
                             'average_precision': M.average_precision_score(y, p), 'log_loss': r['log_loss'], 'brier': M.brier_score_loss(y, p), 'correlation_with_expert_score': r['correlation'], **counts(y, c), 'f1_wrong_low': low, 'f1_wrong_high': high})
                f, u, h = M.roc_curve(y, p); i = np.unique(np.linspace(0, len(f) - 1, 300).astype(int)); roc += [{'study': s, 'group': g, 'model': n, 'false_positive_rate': a, 'true_positive_rate': b, 'threshold': v} for a, b, v in zip(f[i], u[i], h[i])]
    T = pd.DataFrame(rows); T.round(4).to_csv(tables / 'all_metrics.csv', index=False); pd.DataFrame(roc).round(4).to_csv(tables / 'roc_points.csv', index=False)
    T[['study', 'group', 'model', 'true_positive', 'false_negative', 'false_positive', 'true_negative']].to_csv(tables / 'confusion_matrices.csv', index=False)
    pd.DataFrame([{'check': k, **v} for k, v in res['checks'].items()]).round(4).to_csv(tables / 'checks_locked_test.csv', index=False)
    d.drop(columns=['score', 'child']).round(4).to_csv(tables / 'predictions.csv', index=False)
    get = lambda s, g, n: T[(T.study == s) & (T.group == g) & (T.model == n)].iloc[0]

    fig, axes = plt.subplots(1, 2, figsize=(10, 4), sharey=True); pos = np.arange(8)[::-1] - np.array([0] * 7 + [.3])
    for ax, g, lab in zip(axes, ('all', 'children'), ('All speakers', 'Children under 16 only')):
        for (s, (name, c)), dy in zip(STUDIES.items(), (.14, -.14)):
            t = T[(T.study == s) & (T.group == g)].set_index('model').loc[NAMES]; ax.errorbar(t.auroc, pos + dy, xerr=[t.auroc - t.auroc_low, t.auroc_high - t.auroc], fmt='o', color=c, ms=6, lw=2, label=name)
            for x, yy in zip(t.auroc, pos + dy): ax.text(1.012, yy, f'{x:.2f}', va='center', fontsize=8)
        ax.axvline(.5, color=MUTED, lw=1, ls=':'); ax.axhline(.35, color=GRID, lw=1); ax.set_title(lab, fontsize=9, loc='left'); ax.set(xlabel='AUROC, with 95% interval (dotted: chance)', xlim=(.45, 1.07), xticks=[.5, .6, .7, .8, .9, 1], ylim=(-.8, 7.6)); ax.tick_params(axis='y', colors=INK, length=0)
    axes[0].set(yticks=pos, yticklabels=[title(n) for n in NAMES]); fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', bbox_to_anchor=(.5, -.06), ncol=2); fig.tight_layout(); save(fig, out, '1_auroc_all_models')

    fig, axes = plt.subplots(2, 4, figsize=(11, 6), sharex=True, sharey=True)
    for ax, n in zip(axes.flat, NAMES):
        ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':')
        for (s, (lab, c)), h in zip(STUDIES.items(), (.14, .04)):
            f, u, _ = M.roc_curve(part[s].wrong, part[s][n]); ax.plot(f, u, color=c, lw=2, label=lab); ax.text(.98, h, f"{lab.split(' (')[0]} {get(s, 'all', n).auroc:.2f}", ha='right', fontsize=8)
        ax.set_title(title(n), fontsize=9, loc='left'); ax.set(aspect='equal', xticks=[0, .5, 1])
    for ax in axes[1]: ax.set_xlabel('Right sounds wrongly flagged')
    for ax in axes[:, 0]: ax.set_ylabel('Wrong sounds found')
    fig.legend(*axes[0, 0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.04)); fig.tight_layout(); save(fig, out, '2_roc_curves')

    cmap = matplotlib.colors.LinearSegmentedColormap.from_list('b', ['#f3f8fe', BLUE]); fig, axes = plt.subplots(2, 8, figsize=(17, 4.7))
    for r, s in enumerate(STUDIES):
        for ax, n in zip(axes[r], NAMES):
            c = M.confusion_matrix(part[s].wrong, said[s, n]); share = c / c.sum(1, keepdims=True); ax.imshow(share, cmap=cmap, vmin=0, vmax=1)
            for i in range(2):
                for j in range(2): ax.text(j, i, f'{c[i, j]:,}\n{share[i, j]:.0%}', ha='center', va='center', color='white' if share[i, j] > .6 else INK)
            ax.set(xticks=[0, 1], xticklabels=CLASSES, yticks=[0, 1], yticklabels=CLASSES if n == NAMES[0] else []); ax.spines[:].set_visible(False); ax.tick_params(length=0, labelsize=8)
            if r == 0: ax.set_title(title(n), fontsize=9)
            else: ax.set_xlabel('Model says')
        axes[r, 0].set_ylabel(f"{('Development', 'Locked test')[r]}\nExperts say")
    fig.tight_layout(); save(fig, out, '3_confusion_matrices')

    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4)); cover = []
    for s, (lab, c) in STUDIES.items():
        y, p = part[s].wrong.to_numpy(), part[s][winner].to_numpy(); pr, rc, _ = M.precision_recall_curve(y, p); keep = rc > .01; axes[0].plot(rc[keep], pr[keep], color=c, lw=2, label=lab)
        bins = np.array_split(np.argsort(p), 15); axes[1].plot([p[b].mean() for b in bins], [y[b].mean() for b in bins], 'o-', color=c, lw=2, ms=5)
        for pct in np.arange(0, 85, 5):  # leave out the sounds nearest the cut-off, half on each side in rank
            cut = res['cut'][winner]; rank = pd.Series(p).rank(pct=True).to_numpy(); at = (p < cut).mean(); far = np.where(p >= cut, (rank - at) / (1 - at), (at - rank) / at); answered = far >= np.quantile(far, pct / 100)
            q = (p >= cut)[answered]; cover.append({'study': s, 'share_answered': answered.mean(), 'precision_wrong': M.precision_score(y[answered], q), 'recall_among_answered': M.recall_score(y[answered], q)})
        u = pd.DataFrame(cover); u = u[u.study == s]; axes[2].plot(u.share_answered, u.precision_wrong, color=c, lw=2)
    axes[0].axhline(d.wrong.mean(), color=MUTED, lw=1, ls=':'); top = 1.05 * max(b for a in axes[1].lines for b in [*a.get_xdata(), *a.get_ydata()]); axes[1].plot([0, top], [0, top], color=MUTED, lw=1, ls=':'); axes[1].set(xlim=(0, top), ylim=(0, top))
    for ax, t, a, b in zip(axes, ('Precision and recall (dotted: chance)', 'Calibration, 15 equal groups', '“Not sure” trade-off'), ('Share of wrong sounds found', 'Predicted chance of a wrong sound', 'Share of sounds answered'), ('Share of flags that are right', 'Share that were wrong', 'Share of flags that are right')):
        ax.set_title(t, fontsize=9, loc='left'); ax.set(xlabel=a, ylabel=b)
    axes[0].set(xlim=(0, 1), ylim=(0, 1.03)); axes[2].set(xlim=(0, 1), ylim=(0, 1.03))
    fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.07)); fig.tight_layout(); save(fig, out, '4_winner_detail'); pd.DataFrame(cover).round(4).to_csv(tables / 'not_sure_tradeoff.csv', index=False)

    marks = read_experts(Path(root), d); ok = np.isfinite(marks).all(1) & (d.part == 'test').to_numpy(); human = []
    fig, axes = plt.subplots(1, 2, figsize=(8.6, 4), sharey=True)
    for ax, (g, lab) in zip(axes, (('all', 'All speakers'), ('children', 'Children under 16 only'))):
        k = ok & ((d.child == 1).to_numpy() | (g == 'all')); y, p = d.wrong.to_numpy()[k], d[winner].to_numpy()[k]; ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=':'); xy = []
        for e in range(5):
            rest = (np.delete(marks[k], e, 1).mean(1) < .5).astype(int); own = (marks[k][:, e] == 0).astype(int); c = counts(rest, own); f, u, _ = M.roc_curve(rest, p); fpr = 1 - c['specificity']
            m = counts(rest, (p >= np.quantile(p, 1 - own.mean())).astype(int)); xy.append((fpr, c['recall_wrong']))
            human.append({'group': g, 'expert': e + 1, 'flagged_share': own.mean(), 'expert_f1': c['f1_wrong'], 'expert_kappa': c['cohen_kappa'], 'expert_recall': c['recall_wrong'], 'expert_precision': c['precision_wrong'], 'winner_recall_at_same_false_flags': np.interp(fpr, f, u), 'winner_f1_same_number_of_flags': m['f1_wrong'], 'winner_kappa_same_number_of_flags': m['cohen_kappa']})
        f, u, _ = M.roc_curve(y, p); ax.plot(f, u, color=ORANGE, lw=2, label=f'Winner ({winner})'); ax.scatter(*zip(*xy), color=INK, s=36, zorder=3, edgecolor='white', lw=1, label='Each expert against the other four')
        ax.set_title(lab, fontsize=9, loc='left'); ax.set(xlabel='Right sounds wrongly flagged', xlim=(-.02, .5), ylim=(0, 1.03))
    axes[0].set_ylabel('Wrong sounds found'); fig.legend(*axes[0].get_legend_handles_labels(), frameon=False, loc='lower center', ncol=2, bbox_to_anchor=(.5, -.06)); fig.tight_layout(); save(fig, out, '5_model_vs_experts'); H = pd.DataFrame(human); H.round(4).to_csv(tables / 'expert_agreement.csv', index=False)

    t = part['locked_test']; S = pd.DataFrame([{'sound': k, 'as_in': LIKE[k], 'said': len(g), 'wrong': int(g.wrong.sum()), 'wrong_children': int(g.wrong[g.child == 1].sum()), 'auroc': M.roc_auc_score(g.wrong, g[winner]) if g.wrong.nunique() > 1 else np.nan} for k, g in t.groupby('sound')]); S.round(4).to_csv(tables / 'by_sound_locked_test.csv', index=False)
    S = S[S.wrong >= 15].sort_values('auroc'); fig, ax = plt.subplots(figsize=(6, 6.4)); ax.hlines(range(len(S)), .5, S.auroc, color=GRID, lw=2); ax.plot(S.auroc, range(len(S)), 'o', color=ORANGE, ms=6)
    for i, r in enumerate(S.itertuples()): ax.text(r.auroc + .012, i, f'{r.auroc:.2f}  ({r.wrong} wrong)', va='center', fontsize=8)
    ax.set(yticks=range(len(S)), yticklabels=[f'{r.sound} ({r.as_in})' if r.as_in not in (r.sound.lower(), 'h') else r.as_in for r in S.itertuples()], xlabel='AUROC of the winner on the locked test, sounds with 15 or more wrong', xlim=(.45, 1.12), xticks=[.5, .6, .7, .8, .9, 1]); ax.tick_params(axis='y', colors=INK, length=0); save(fig, out, '6_by_sound')
    print(T[T.group != 'adults'][['study', 'group', 'model', 'auroc', 'auroc_low', 'auroc_high', 'auroc_same_sound', 'average_precision', 'log_loss', 'macro_f1', 'precision_wrong', 'recall_wrong', 'f1_wrong', 'correlation_with_expert_score', 'true_positive', 'false_positive']].round(3).to_string()); print(H.groupby('group').mean().round(3).to_string()); print(S.round(2).to_string())


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3])
