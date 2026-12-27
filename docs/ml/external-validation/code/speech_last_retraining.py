"""Speech model: the last retraining, as planned in protocol_speech_retraining.md.

Attempt 2: speechocean762 development speakers + the first 60 marked sentences of the 12 L2-ARCTIC training speakers.
Attempt 3: the same + all 150 marked sentences of those 12 speakers.
Both are compared on speakers held out of training (4 folds), then scored on the 12 L2-ARCTIC speakers no attempt has seen and on the 125 locked speechocean762 speakers.

usage: speech_last_retraining.py <first run folder> <second run folder> <speechocean store> <round-2 code folder> <speech-service folder> <out folder>"""
import json, sys
from pathlib import Path
import joblib, numpy as np, pandas as pd
from sklearn.metrics import balanced_accuracy_score, roc_auc_score, roc_curve

first, more, store, code, service, out = (Path(a) for a in sys.argv[1:7]); out.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(code))
import tournament as T

SET = json.load(open(service / 'gru.json')); rng = np.random.default_rng(2026)


def read(folder):
    parts = sorted(folder.glob('sounds_*.csv'), key=lambda p: int(p.stem.split('_')[1]))
    return pd.concat([pd.read_csv(p) for p in parts], ignore_index=True), np.concatenate([np.load(folder / f"inputs_{p.stem.split('_')[1]}.npy") for p in parts])


L1, X1 = read(first); L2, X2 = read(more); L1['run'], L2['run'] = 'first 60 sentences', 'sentences 61 to 150'; assert set(L2.split) == {'train'} and not set(L2.utterance) & set(L1.utterance)
L = pd.concat([L1, L2], ignore_index=True); LX = np.concatenate([X1, X2]); L['first_language'] = L.first_language.replace({'Chinese': 'Mandarin'})
d, A, names = T.load(store); assert set(L.sound) <= set(names)
small_so = np.c_[A['recogniser'], A['heard'], (d.place / d.sounds_in_word).to_numpy(), (d.place == 0).to_numpy(), np.log(d.end - d.start + .01).to_numpy()].astype(np.float32); assert small_so.shape[1] == LX.shape[1]
D = pd.concat([pd.DataFrame(dict(recording=d.recording.astype(str).to_numpy(), speaker=d.speaker.astype(str).to_numpy(), s=d.s.to_numpy(), wrong=d.wrong.to_numpy(), part=np.where(d.part == 'train', 'so_dev', 'so_locked'), child=d.child.to_numpy().astype(bool))),
               pd.DataFrame(dict(recording=L.utterance.to_numpy(), speaker=L.speaker.to_numpy(), s=L.sound.map({n: i for i, n in enumerate(names)}).to_numpy(), wrong=L.wrong.to_numpy(),
                                 part=np.where(L.split != 'train', 'l2_test', np.where(L.run == 'first 60 sentences', 'l2_train_60', 'l2_train_rest')), child=False))], ignore_index=True)
X = np.concatenate([small_so, LX]); y = D.wrong.to_numpy(); part = D.part.to_numpy(); sp = D.speaker.to_numpy()
rows = {k: np.flatnonzero(part == k) for k in ('so_dev', 'so_locked', 'l2_test', 'l2_train_60', 'l2_train_rest')}; print({k: len(v) for k, v in rows.items()}, {k: len(np.unique(sp[v])) for k, v in rows.items()}, flush=True)
TRAIN = {'attempt 2 (60 sentences per added speaker)': np.concatenate([rows['so_dev'], rows['l2_train_60']]), 'attempt 3 (all 150 sentences per added speaker)': np.concatenate([rows['so_dev'], rows['l2_train_60'], rows['l2_train_rest']])}
fit = lambda r: T.fit_sequence(T.GRU, D, {}, X, r, y, T.SEED); pred = lambda m, r: T.predict_sequence(T.GRU, m, D, {}, X, r)
g, h = np.unique(sp[rows['l2_train_60']]), np.unique(sp[rows['so_dev']])


def job(name, fold):
    if fold < 0:
        m = fit(TRAIN[name]); return name, fold, {k: pred(m, rows[k]) for k in ('l2_test', 'so_locked')}, m
    hold_sp = np.concatenate([g[fold::4], h[fold::4]]); m = fit(TRAIN[name][~np.isin(sp[TRAIN[name]], hold_sp)])
    a, b = rows['l2_train_60'][np.isin(sp[rows['l2_train_60']], hold_sp)], rows['so_dev'][np.isin(sp[rows['so_dev']], hold_sp)]; return name, fold, {'l2': (a, pred(m, a)), 'so': (b, pred(m, b))}, None


res = joblib.Parallel(n_jobs=4)(joblib.delayed(job)(n, f) for n in TRAIN for f in (-1, 0, 1, 2, 3))
macro = lambda t, p, c: balanced_accuracy_score(t, p >= c)


def interval(t, p, cut, speaker, B=500):
    u, idx = np.unique(speaker, return_inverse=True); rr = [np.flatnonzero(idx == i) for i in range(len(u))]; a, m = [], []
    for _ in range(B):
        i = np.concatenate([rr[j] for j in rng.integers(0, len(u), len(u))])
        if len(set(t[i])) == 2: a.append(roc_auc_score(t[i], p[i])); m.append(macro(t[i], p[i], cut))
    c = (p >= cut)
    return dict(speakers=len(u), sounds=int(len(t)), wrong=int(t.sum()), macro_accuracy=macro(t, p, cut), macro_accuracy_low=np.quantile(m, .025), macro_accuracy_high=np.quantile(m, .975), auroc=roc_auc_score(t, p), auroc_low=np.quantile(a, .025),
                auroc_high=np.quantile(a, .975), wrong_found=float(c[t == 1].mean()), right_cleared=float((~c)[t == 0].mean()), flags_that_are_right=float(t[c].mean()) if c.any() else np.nan, cut=cut)


best = lambda t, p: float((lambda f, s, th: th[np.argmax(s - f)])(*roc_curve(t, p)))
side, table, keep, models = [], [], {}, {}
for name in TRAIN:
    held = {k: np.full(len(D), np.nan) for k in ('l2', 'so')}
    for n, f, o, m in res:
        if n != name: continue
        if f < 0: final, models[name] = o, m; continue
        for k, (r, p) in o.items(): held[k][r] = p
    a, b = rows['l2_train_60'], rows['so_dev']; kid = b[D.child.to_numpy()[b]]
    grid = np.unique(np.quantile(np.concatenate([held['l2'][a], held['so'][b]]), np.linspace(.3, .999, 400)))
    one = float(grid[np.argmax([(macro(y[a], held['l2'][a], c) + macro(y[b], held['so'][b], c)) / 2 for c in grid])]); cuts = dict(one=one, l2=best(y[a], held['l2'][a]), so=best(y[b], held['so'][b]), child=best(y[kid], held['so'][kid]))
    side.append(dict(version=name, held_out_auroc_outside_speakers=roc_auc_score(y[a], held['l2'][a]), held_out_auroc_speechocean762=roc_auc_score(y[b], held['so'][b]), held_out_macro_accuracy_outside_speakers_at_the_single_cut=macro(y[a], held['l2'][a], one),
                     held_out_macro_accuracy_speechocean762_at_the_single_cut=macro(y[b], held['so'][b], one), **{f'cut_{k}': v for k, v in cuts.items()}))
    t = rows['l2_test']; s = rows['so_locked']; k2 = D.child.to_numpy()[s]; lang = L.first_language.to_numpy()[(L.split != 'train').to_numpy()]
    for group, tt, pp, ss, c, rule in (('12 L2-ARCTIC speakers never used for training', y[t], final['l2_test'], sp[t], cuts['one'], 'single cut-off'), ('12 L2-ARCTIC speakers never used for training', y[t], final['l2_test'], sp[t], cuts['l2'], 'cut-off for this source'),
                                       ('125 locked speechocean762 speakers', y[s], final['so_locked'], sp[s], cuts['one'], 'single cut-off'), ('125 locked speechocean762 speakers', y[s], final['so_locked'], sp[s], cuts['so'], 'cut-off for this source'),
                                       ('locked speechocean762 children under 16', y[s][k2], final['so_locked'][k2], sp[s][k2], cuts['child'], "children's cut-off"), ('locked speechocean762 children under 16', y[s][k2], final['so_locked'][k2], sp[s][k2], cuts['one'], 'single cut-off')):
        table.append(dict(version=name, tested_on=group, cut_off=rule, **interval(tt, pp, c, ss)))
    for q in sorted(set(lang)):
        table.append(dict(version=name, tested_on=f'the 2 unseen speakers with first language {q}', cut_off='single cut-off', **interval(y[t][lang == q], final['l2_test'][lang == q], cuts['one'], sp[t][lang == q], 200)))
    keep[name] = dict(l2_test=final['l2_test'], so_locked=final['so_locked'], cuts=cuts)
side = pd.DataFrame(side); a2, a3 = side.iloc[0], side.iloc[1]
chosen = a3.version if (a3.held_out_auroc_outside_speakers >= a2.held_out_auroc_outside_speakers and a3.held_out_auroc_speechocean762 >= a2.held_out_auroc_speechocean762 - .01) else a2.version
side['offered_to_the_app'] = side.version == chosen; side.round(4).to_csv(out / 'speech_retraining_chosen_on_the_training_side.csv', index=False); pd.DataFrame(table).round(4).to_csv(out / 'speech_retraining_results.csv', index=False)
f, t_, th = roc_curve(y[rows['l2_test']], keep[chosen]['l2_test']); pick = np.unique(np.linspace(0, len(f) - 1, 400).astype(int)); pd.DataFrame({'model': 'trained again with 12 of its speakers (tested on the 12 others)', 'false_alarm_rate': f[pick], 'hit_rate': t_[pick]}).to_csv(out / 'speech_roc_points_retrained.csv', index=False)
joblib.dump(dict(chosen=chosen, model=models[chosen], cuts=keep[chosen]['cuts'], trained_rows=int(len(TRAIN[chosen]))), out / 'speech_chosen_model.joblib', compress=3)
np.savez_compressed(out / 'speech_retraining_chances.npz', **{f'{i}_{k}': v for i, n in enumerate(TRAIN) for k, v in keep[n].items() if k != 'cuts'}, y_l2_test=y[rows['l2_test']], y_so_locked=y[rows['so_locked']])
pd.set_option('display.width', 260); pd.set_option('display.max_colwidth', 50); print(side.round(4).T.to_string()); print(pd.DataFrame(table).round(3)[['version', 'tested_on', 'cut_off', 'speakers', 'macro_accuracy', 'macro_accuracy_low', 'macro_accuracy_high', 'auroc', 'wrong_found', 'right_cleared', 'flags_that_are_right']].to_string()); print('chosen:', chosen)
