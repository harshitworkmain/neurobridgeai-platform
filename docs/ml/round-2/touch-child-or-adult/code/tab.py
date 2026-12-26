"""Second-round tournament for a yes/no question with one row per person.

Development people: repeated 5-fold cross-validation. The cut-off for "yes" is the one with the best macro accuracy
(the average of the accuracy on each class) and is always taken from people the model is not being scored on.
Locked people: every model is fitted once on all development people and scored once."""
import json
import sys
import time
import warnings
from pathlib import Path

import joblib
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.metrics import (average_precision_score, brier_score_loss, confusion_matrix, f1_score, log_loss, matthews_corrcoef,
                             precision_recall_curve, roc_auc_score, roc_curve)
from sklearn.model_selection import StratifiedKFold

warnings.filterwarnings('ignore')
SEED, BLUE, ORANGE, GREEN, INK, GREY = 2026, '#257de0', '#f47230', '#1b9e77', '#1a1a1a', '#5f5f5f'
plt.rcParams.update({'font.size': 9, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.edgecolor': '#b0b0b0', 'xtick.color': GREY, 'ytick.color': GREY,
                     'axes.labelcolor': INK, 'text.color': INK, 'savefig.dpi': 300, 'savefig.bbox': 'tight', 'legend.frameon': False, 'pdf.fonttype': 42})


def best_cut(y, p):
    f, t, th = roc_curve(y, p)
    return float(th[np.argmax(t - f)])


def honest_calls(y, P, fold):
    out = np.zeros(P.shape, dtype=int)
    for r in range(len(P)):
        for k in np.unique(fold[r]):
            here = fold[r] == k
            out[r, here] = P[r, here] >= best_cut(y[~here], P[r, ~here])
    return out


def draws(n, B=1000):
    rng = np.random.default_rng(SEED)
    return np.stack([np.bincount(rng.integers(0, n, n), minlength=n) for _ in range(B)]).astype(float)


def boot_macro(y, C, W):
    """Macro accuracy for every bootstrap draw, averaged over the repeats in C."""
    C = np.atleast_2d(C)
    yes, no = W @ y, W @ (1 - y)
    return np.mean([(W @ (y * c)) / yes + (W @ ((1 - y) * (1 - c))) / no for c in C], 0) / 2


def boot_auc(y, P, W, B=300):
    P = np.atleast_2d(P)
    return np.array([np.mean([roc_auc_score(y[w > 0], p[w > 0], sample_weight=w[w > 0]) for p in P]) for w in W[:B]])


def interval(v):
    return [float(x) for x in np.nanpercentile(v, [2.5, 97.5])]  # draws that miss a whole class are left out


def scores(y, P, C, W):
    P, C = np.atleast_2d(P), np.atleast_2d(C)
    cm = np.mean([confusion_matrix(y, c, labels=[0, 1]) for c in C], 0)
    (tn, fp), (fn, tp) = cm
    lo, hi = interval(boot_macro(y, C, W)); alo, ahi = interval(boot_auc(y, P, W))
    return {'people': int(len(y)), 'yes': int(y.sum()), 'macro_accuracy': float((tp / (tp + fn) + tn / (tn + fp)) / 2), 'macro_accuracy_low': lo, 'macro_accuracy_high': hi,
            'auroc': float(np.mean([roc_auc_score(y, p) for p in P])), 'auroc_low': alo, 'auroc_high': ahi, 'accuracy': float((tp + tn) / cm.sum()),
            'macro_f1': float(np.mean([f1_score(y, c, average='macro') for c in C])), 'recall_yes': float(tp / (tp + fn)), 'recall_no': float(tn / (tn + fp)),
            'precision_yes': float(tp / max(tp + fp, 1e-9)), 'f1_yes': float(np.mean([f1_score(y, c) for c in C])), 'matthews': float(np.mean([matthews_corrcoef(y, c) for c in C])),
            'log_loss': float(np.mean([log_loss(y, np.clip(p, 1e-4, 1 - 1e-4)) for p in P])), 'brier': float(np.mean([brier_score_loss(y, p) for p in P])),
            'average_precision': float(np.mean([average_precision_score(y, p) for p in P])), 'true_yes': float(tp), 'missed_yes': float(fn), 'false_yes': float(fp), 'true_no': float(tn)}


def one_fold(model, X, y, tr, te):
    return clone(model).fit(X.iloc[tr], y[tr]).predict_proba(X.iloc[te])[:, 1]


def cross_validate(model, X, y, pool, repeats, seed=SEED):
    jobs = [(r, tr, te) for r in range(repeats) for tr, te in StratifiedKFold(5, shuffle=True, random_state=seed + r).split(X, y)]
    P, fold = np.zeros((repeats, len(y))), np.zeros((repeats, len(y)), dtype=int)
    for k, ((r, _, te), p) in enumerate(zip(jobs, pool(joblib.delayed(one_fold)(model, X, y, tr, te) for r, tr, te in jobs))):
        P[r, te], fold[r, te] = p, k
    return P, fold


def tournament(folder, X, y, part, models, floor, repeats=3, shuffles=19, jobs=4, extra=None):
    """models: {name: estimator}, simplest first. floor: {name: (estimator, columns)} with a deliberately poor input. part: 'development' or a test name."""
    folder, t0 = Path(folder), time.time()
    dev = (part == 'development').to_numpy(); tests = [p for p in pd.unique(part) if p != 'development']
    Xd, yd, W = X[dev], y[dev], draws(dev.sum())
    out = {'models': list(models) + list(floor), 'development': {}, 'cut': {}, 'seconds': {}, **{t: {} for t in tests}}
    P, F, C, T = {}, {}, {}, {}
    with joblib.Parallel(n_jobs=jobs) as pool:
        for n, m in {**models, **{k: v[0] for k, v in floor.items()}}.items():
            cols = floor[n][1] if n in floor else list(X.columns)
            t, saved = time.time(), folder / f"cv_{n.replace(' ', '_')}.npz"
            if saved.exists():
                P[n], F[n] = np.load(saved)['P'], np.load(saved)['F']
            else:
                P[n], F[n] = cross_validate(m, Xd[cols], yd, pool, repeats); np.savez(saved, P=P[n], F=F[n])
            C[n] = honest_calls(yd, P[n], F[n]); out['development'][n] = scores(yd, P[n], C[n], W); out['seconds'][n] = round(time.time() - t)
            print(n, out['seconds'][n], 's', {k: round(v, 3) for k, v in out['development'][n].items() if k in ('macro_accuracy', 'auroc', 'log_loss', 'macro_f1')}, flush=True)
        names = list(models)
        b = {n: boot_macro(yd, C[n], W) for n in out['models']}
        best = max(names, key=lambda n: out['development'][n]['macro_accuracy'])
        out['gap_to_best'] = {n: interval(b[best] - b[n]) for n in out['models']}
        winner = next(n for n in names if out['gap_to_best'][n][0] <= 0)  # simplest model whose gap to the best includes 0
        out['highest'], out['winner'] = best, winner
        print('highest', best, '| winner', winner, flush=True)
        # final models, fitted once on every development person; the cut-off comes from the development predictions
        fits = pool(joblib.delayed(lambda m, c: clone(m).fit(Xd[c], yd))(m, floor[n][1] if n in floor else list(X.columns)) for n, m in {**models, **{k: v[0] for k, v in floor.items()}}.items())
        fitted = dict(zip(out['models'], fits))
        for n in out['models']:
            out['cut'][n] = best_cut(np.tile(yd, len(P[n])), P[n].ravel())
        for t in tests:
            k = (part == t).to_numpy(); Wt = draws(k.sum()); T[t] = {}
            for n in out['models']:
                cols = floor[n][1] if n in floor else list(X.columns)
                T[t][n] = fitted[n].predict_proba(X[k][cols])[:, 1]
                out[t][n] = scores(y[k], T[t][n], (T[t][n] >= out['cut'][n]).astype(int), Wt)
                print(t, n, {a: round(v, 3) for a, v in out[t][n].items() if a in ('macro_accuracy', 'auroc', 'log_loss', 'macro_f1')}, flush=True)
            bt = {n: boot_macro(y[k], (T[t][n] >= out['cut'][n]).astype(int), Wt) for n in out['models']}
            out[f'{t}_winner_minus'] = {n: interval(bt[winner] - bt[n]) for n in out['models']}
        # is the winner better than luck? the whole procedure again with shuffled answers
        rng, real, fake = np.random.default_rng(SEED), out['development'][winner]['macro_accuracy'], []
        for _ in range(shuffles):
            ys = rng.permutation(yd); p, f = cross_validate(models[winner], Xd, ys, pool, 1)
            fake.append(float(scores(ys, p, honest_calls(ys, p, f), W[:2])['macro_accuracy']))
        out['shuffled_labels'] = {'runs': shuffles, 'mean': float(np.mean(fake)), 'max': float(np.max(fake)), 'p': float((1 + sum(f >= real for f in fake)) / (1 + shuffles))}
        if extra:
            out['checks'] = extra(dict(pool=pool, X=X, y=y, part=part, dev=dev, models=models, winner=winner, W=W, P=P, F=F, C=C, T=T, cut=out['cut'], fitted=fitted))
    out['minutes'] = round((time.time() - t0) / 60, 1)
    json.dump(out, open(folder / 'results.json', 'w'), indent=1)
    frame = pd.DataFrame({'person': X.index, 'part': part.to_numpy(), 'answer': y})
    for n in out['models']:
        frame[n] = np.nan; frame.loc[dev, n] = P[n].mean(0)
        for t in tests:
            frame.loc[(part == t).to_numpy(), n] = T[t][n]
    frame.to_pickle(folder / 'predictions.pkl'); joblib.dump({'P': P, 'F': F, 'C': C, 'T': T, 'fitted': fitted}, folder / 'work.joblib', compress=3)
    return out


# ---------- figures and tables ----------
def save(fig, out, name):
    for e in ('png', 'pdf'):
        fig.savefig(Path(out) / 'figures' / f'{name}.{e}')
    plt.close(fig)


def report(folder, out, yes, no, test_names, title_people='people'):
    """Tables (csv) and figures (png, pdf). test_names: {part: label shown}."""
    folder, out = Path(folder), Path(out)
    (out / 'figures').mkdir(parents=True, exist_ok=True); (out / 'tables').mkdir(exist_ok=True)
    r, d, w = json.load(open(folder / 'results.json')), pd.read_pickle(folder / 'predictions.pkl'), joblib.load(folder / 'work.joblib')
    win, names, parts = r['winner'], r['models'], ['development'] + list(test_names)
    label = {'development': 'Development (cross-validated)', **test_names}; colour = dict(zip(parts, [BLUE, ORANGE, GREEN]))
    rows = [{'part': p, 'model': n, 'winner': n == win, **{k: round(v, 4) if isinstance(v, float) else v for k, v in r[p][n].items()}} for p in parts for n in names]
    pd.DataFrame(rows).to_csv(out / 'tables' / 'all_metrics.csv', index=False)
    pd.DataFrame([{'part': p, 'model': n, 'answer': a, f'says_{yes}'.replace(' ', '_'): r[p][n][x], f'says_{no}'.replace(' ', '_'): r[p][n][z]} for p in parts for n in names
                  for a, x, z in ((yes, 'true_yes', 'missed_yes'), (no, 'false_yes', 'true_no'))]).round(1).to_csv(out / 'tables' / 'confusion_matrices.csv', index=False)
    d.round(4).to_csv(out / 'tables' / 'predictions.csv', index=False)
    json.dump(r, open(out / 'tables' / 'results.json', 'w'), indent=1)
    roc = []
    for p in parts:
        k = d.part == p
        for n in names:
            f, t, th = roc_curve(d.answer[k], d[n][k]); roc += [{'part': p, 'model': n, 'false_alarm_rate': a, 'hit_rate': b, 'cut_off': min(c, 1)} for a, b, c in zip(f, t, th)]
    pd.DataFrame(roc).round(4).to_csv(out / 'tables' / 'roc_points.csv', index=False)

    # 1 macro accuracy of every model
    fig, axes = plt.subplots(1, 2, figsize=(10, .42 * len(names) + 1.3), sharey=True)
    for ax, (key, name) in zip(axes, (('macro_accuracy', 'Macro accuracy'), ('auroc', 'AUROC'))):
        for i, n in enumerate(names):
            for j, p in enumerate(parts):
                s, yy = r[p][n], i + (j - (len(parts) - 1) / 2) * .26
                ax.plot([max(s[key + '_low'], .4), s[key + '_high']], [yy, yy], color=colour[p], lw=2, solid_capstyle='round'); ax.plot(s[key], yy, 'o', color=colour[p], ms=6, label=label[p] if i == 0 else None)
                ax.text(1.03 + j * .085, yy, f'{s[key]:.2f}', va='center', fontsize=7.5, color=colour[p])
        ax.axvline(.5, color=GREY, ls=':', lw=1); ax.set_xlim(.4, 1.03 + .085 * len(parts)); ax.set_xticks(np.arange(.5, 1.01, .1)); ax.set_xlabel(f'{name}, with 95% interval (dotted: chance)')
        ax.set_yticks(range(len(names))); ax.set_yticklabels([f'{n} (winner)' if n == win else n for n in names]); ax.invert_yaxis() if ax is axes[0] else None; ax.tick_params(length=0, axis='y')
    axes[0].legend(loc='upper center', bbox_to_anchor=(1.05, -.22), ncol=len(parts)); save(fig, out, '1_macro_accuracy_all_models')

    # 2 ROC curves
    fig, axes = plt.subplots(1, len(parts), figsize=(4.2 * len(parts), 4), squeeze=False)
    for ax, p in zip(axes[0], parts):
        k = d.part == p
        for n in names:
            f, t, _ = roc_curve(d.answer[k], d[n][k]); ax.plot(f, t, color=colour[p] if n == win else '#c4c4c4', lw=2 if n == win else 1, zorder=3 if n == win else 1)
        ax.plot([0, 1], [0, 1], color=GREY, ls=':', lw=1); ax.set_title(f"{label[p]}\n{win}: AUROC {r[p][win]['auroc']:.2f} (others in grey)", loc='left', fontsize=9)
        ax.set_xlabel('False alarm rate'); ax.set_ylabel('Hit rate'); ax.set_aspect('equal')
    fig.tight_layout(); save(fig, out, '2_roc_curves')

    # 3 confusion matrices of the winner
    fig, axes = plt.subplots(1, len(parts), figsize=(3.4 * len(parts), 3.2), squeeze=False)
    for ax, p in zip(axes[0], parts):
        s = r[p][win]; m = np.array([[s['true_yes'], s['missed_yes']], [s['false_yes'], s['true_no']]]); share = m / m.sum(1, keepdims=True)
        ax.imshow(share, cmap='Blues' if p == 'development' else 'Oranges' if colour[p] == ORANGE else 'Greens', vmin=0, vmax=1)
        for i in range(2):
            for j in range(2):
                ax.text(j, i, f'{m[i, j]:.0f}\n{share[i, j]:.0%}', ha='center', va='center', color='white' if share[i, j] > .55 else INK, fontsize=10)
        ax.set_xticks([0, 1]); ax.set_xticklabels([f'says {yes}', f'says {no}']); ax.set_yticks([0, 1]); ax.set_yticklabels([yes, no], rotation=90, va='center')
        ax.set_title(f"{label[p]}\nmacro accuracy {s['macro_accuracy']:.0%}", loc='left', fontsize=9); ax.tick_params(length=0)
        for sp in ax.spines.values():
            sp.set_visible(False)
    fig.tight_layout(); save(fig, out, '3_confusion_matrices_winner')

    # 4 winner in detail
    fig, axes = plt.subplots(1, 3, figsize=(12, 3.6)); trade = []
    for p in parts:
        k = (d.part == p).to_numpy(); yv, pv, cut = d.answer[k].to_numpy(), d[win][k].to_numpy(), r['cut'][win]
        a, b, _ = precision_recall_curve(yv, pv); axes[0].plot(b, a, color=colour[p], lw=2, label=label[p])
        q = pd.qcut(pv, 8, duplicates='drop'); g = pd.DataFrame({'p': pv, 'y': yv}).groupby(q, observed=True).mean(); axes[1].plot(g.p, g.y, 'o-', color=colour[p], lw=2, ms=5)
        doubt = lambda v: np.log(np.clip(v, 1e-4, 1 - 1e-4) / (1 - np.clip(v, 1e-4, 1 - 1e-4)))  # distance from the cut-off on the log-odds scale
        far = np.abs(doubt(pv) - doubt(cut)); order = np.argsort(-far); xs, ys = [], []
        for m in range(max(20, len(yv) // 10), len(yv) + 1, max(1, len(yv) // 100)):
            i = order[:m]
            if 0 < yv[i].sum() < m:
                c = pv[i] >= cut; xs.append(m / len(yv)); ys.append((c[yv[i] == 1].mean() + (~c[yv[i] == 0]).mean()) / 2)
        axes[2].plot(xs, ys, color=colour[p], lw=2); trade += [{'part': p, 'share_answered': x, 'macro_accuracy_when_answering': v} for x, v in zip(xs, ys)]
    axes[0].set(xlabel=f'Share of "{yes}" found (recall)', ylabel=f'Share of "{yes}" calls that are right (precision)', ylim=(0, 1.02)); axes[0].set_title('Precision and recall', loc='left', fontsize=9)
    axes[1].plot([0, 1], [0, 1], color=GREY, ls=':', lw=1); axes[1].set(xlabel=f'Predicted chance of "{yes}"', ylabel=f'Share that really are "{yes}"'); axes[1].set_title('Calibration, eight equal groups', loc='left', fontsize=9)
    axes[2].axhline(.5, color=GREY, ls=':', lw=1); axes[2].set(xlabel=f'Share of {title_people} answered (the rest: "not sure")', ylabel='Macro accuracy when answering', ylim=(.4, 1.02)); axes[2].set_title('"Not sure" trade-off (dotted: chance)', loc='left', fontsize=9)
    axes[0].legend(loc='upper center', bbox_to_anchor=(1.7, -.2), ncol=len(parts)); save(fig, out, '4_winner_detail')
    pd.DataFrame(trade).round(4).to_csv(out / 'tables' / 'not_sure_tradeoff.csv', index=False)
    if 'checks' in r:
        pd.DataFrame([{'check': k, **v} for k, v in r['checks'].items()]).round(4).to_csv(out / 'tables' / 'checks.csv', index=False)
    return r


def table(r, part):
    o = '| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |\n|---|---|---|---|---|---|---|---|\n'
    for n in r['models']:
        s = r[part][n]
        o += (f"| {n}{' (winner)' if n == r['winner'] else ''} | {s['macro_accuracy']:.1%} ({s['macro_accuracy_low']:.0%}–{s['macro_accuracy_high']:.0%}) | {s['auroc']:.2f} ({s['auroc_low']:.2f}–{s['auroc_high']:.2f}) | "
              f"{s['macro_f1']:.2f} | {s['log_loss']:.3f} | {s['recall_yes']:.0%} | {s['recall_no']:.0%} | {s['precision_yes']:.0%} |\n")
    return o


def finish(folder, out, scripts, packages, how):
    """Copies the code, the package versions and the fitted models next to the report."""
    import shutil, subprocess
    folder, out = Path(folder), Path(out)
    (out / 'code').mkdir(exist_ok=True); (out / 'model').mkdir(exist_ok=True)
    for f in scripts:
        shutil.copy(f, out / 'code' / Path(f).name)
    frozen = subprocess.run([sys.executable, '-m', 'pip', 'freeze'], capture_output=True, text=True).stdout.splitlines()
    open(out / 'code' / 'requirements.txt', 'w').write('\n'.join(l for l in frozen if l.split('==')[0].lower() in packages) + '\n')
    r, w = json.load(open(folder / 'results.json')), joblib.load(folder / 'work.joblib')
    joblib.dump({'winner': r['winner'], 'cut': r['cut'], 'models': w['fitted']}, out / 'model' / 'models.joblib', compress=3)
    json.dump({'winner': r['winner'], 'cut_off': r['cut'][r['winner']], **how}, open(out / 'model' / 'winner.json', 'w'), indent=1)
