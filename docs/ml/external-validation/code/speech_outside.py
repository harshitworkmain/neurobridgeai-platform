"""Speech model on L2-ARCTIC: (A) as it is, never having seen the data; (B) after adding half of its speakers to training.

A: AUROC and macro accuracy of the app's model on all 24 speakers, by first language, with 95% intervals from resampling speakers.
B: the same network trained again on the speechocean762 development speakers plus the 12 'train' speakers of L2-ARCTIC (2 per language),
   scored on the 12 speakers it has still not seen (2 per language) and on the 125 locked speechocean762 speakers.

usage: speech_outside.py <folder with sounds_k.csv and inputs_k.npy> <speechocean store> <round-2 code folder> <speech-service folder> <out folder>"""
import json, sys
from pathlib import Path
import joblib, numpy as np, pandas as pd, torch
from sklearn.metrics import balanced_accuracy_score, f1_score, log_loss, precision_score, recall_score, roc_auc_score, roc_curve

src, store, code, service, out = (Path(a) for a in sys.argv[1:6]); out.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(code))
import tournament as T

SET = json.load(open(service / 'gru.json')); CUT = SET['cut']; rng = np.random.default_rng(2026)
parts = sorted(src.glob('sounds_*.csv'), key=lambda p: int(p.stem.split('_')[1]))
L = pd.concat([pd.read_csv(p) for p in parts], ignore_index=True); LX = np.concatenate([np.load(src / f"inputs_{p.stem.split('_')[1]}.npy") for p in parts]); assert len(L) == len(LX)
L['first_language'] = L.first_language.replace({'Chinese': 'Mandarin'})


def best_cut(y, p):
    f, t, th = roc_curve(y, p); return float(th[np.argmax(t - f)])


def scores(y, p, cut, speaker, B=1000):
    names, idx = np.unique(speaker, return_inverse=True); rows = [np.flatnonzero(idx == i) for i in range(len(names))]; a, m = [], []
    for _ in range(B):
        i = np.concatenate([rows[j] for j in rng.integers(0, len(names), len(names))])
        if len(set(y[i])) == 2: a.append(roc_auc_score(y[i], p[i])); m.append(balanced_accuracy_score(y[i], p[i] >= cut))
    c = (p >= cut).astype(int)
    return dict(speakers=len(names), sounds=int(len(y)), wrong=int(y.sum()), auroc=roc_auc_score(y, p), auroc_low=np.quantile(a, .025), auroc_high=np.quantile(a, .975), macro_accuracy=balanced_accuracy_score(y, c),
                macro_accuracy_low=np.quantile(m, .025), macro_accuracy_high=np.quantile(m, .975), macro_f1=f1_score(y, c, average='macro'), wrong_found=recall_score(y, c), right_cleared=recall_score(1 - y, 1 - c),
                flags_that_are_right=precision_score(y, c, zero_division=0), log_loss=log_loss(y, np.clip(p, 1e-6, 1 - 1e-6)), cut=cut)


# ---------- A: the model as it is ----------
y, p, spk = L.wrong.to_numpy(), L.chance_wrong.to_numpy(), L.speaker.to_numpy(); rows = []
other = lambda s: best_cut(y[spk != s], p[spk != s])  # a cut-off for this data, chosen on the other 23 speakers
p_own = np.zeros(len(L), dtype=int)
for s in np.unique(spk):
    p_own[spk == s] = p[spk == s] >= other(s)
for name, k in [('All 24 speakers', np.ones(len(L), bool))] + [(f'First language: {g}', (L.first_language == g).to_numpy()) for g in sorted(L.first_language.unique())] + [(f'Marked as {g}', (L.mark.isin(['correct', g])).to_numpy()) for g in ('substitution', 'deletion')]:
    r = scores(y[k], p[k], CUT, spk[k]); r['macro_accuracy_with_a_cut_from_other_outside_speakers'] = balanced_accuracy_score(y[k], p_own[k]); rows.append(dict(model='as it is in the app (never saw this data)', group=name, **r))
per = [dict(speaker=s, first_language=L.first_language[spk == s].iloc[0], gender=L.gender[spk == s].iloc[0], sounds=int((spk == s).sum()), wrong_share=float(y[spk == s].mean()), auroc=roc_auc_score(y[spk == s], p[spk == s]),
            macro_accuracy_at_the_models_cut=balanced_accuracy_score(y[spk == s], p[spk == s] >= CUT), macro_accuracy_with_a_cut_from_other_outside_speakers=balanced_accuracy_score(y[spk == s], p_own[spk == s])) for s in np.unique(spk)]
f, t, th = roc_curve(y, p); keep = np.unique(np.linspace(0, len(f) - 1, 400).astype(int)); pd.DataFrame({'model': 'as it is', 'false_alarm_rate': f[keep], 'hit_rate': t[keep], 'cut': th[keep]}).to_csv(out / 'speech_roc_points.csv', index=False)
c = (p >= CUT).astype(int); pd.DataFrame([[int(((y == a) & (c == b)).sum()) for b in (0, 1)] for a in (0, 1)], index=['marked right', 'marked wrong'], columns=['model says right', 'model flags']).to_csv(out / 'speech_confusion_matrix_at_the_models_cut.csv')
by_sound = L.assign(p=p).groupby('sound').apply(lambda g: pd.Series(dict(sounds=len(g), wrong_share=g.wrong.mean(), auroc=roc_auc_score(g.wrong, g.p) if g.wrong.nunique() == 2 else np.nan))).reset_index(); by_sound.round(4).to_csv(out / 'speech_by_sound.csv', index=False)

# ---------- B: half of the outside speakers added to training ----------
d, A, names = T.load(store); assert names == sorted(L.sound.unique()) or set(L.sound) <= set(names), 'sound names differ'
small_so = np.c_[A['recogniser'], A['heard'], (d.place / d.sounds_in_word).to_numpy(), (d.place == 0).to_numpy(), np.log(d.end - d.start + .01).to_numpy()].astype(np.float32); assert small_so.shape[1] == LX.shape[1]
D = pd.concat([pd.DataFrame(dict(recording=d.recording.astype(str).to_numpy(), speaker=d.speaker.astype(str).to_numpy(), s=d.s.to_numpy(), wrong=d.wrong.to_numpy(), part=np.where(d.part == 'train', 'so_dev', 'so_locked'), child=d.child.to_numpy().astype(bool))),
               pd.DataFrame(dict(recording=L.utterance.to_numpy(), speaker=L.speaker.to_numpy(), s=L.sound.map({n: i for i, n in enumerate(names)}).to_numpy(), wrong=L.wrong.to_numpy(), part=np.where(L.split == 'train', 'l2_added', 'l2_unseen'), child=False))], ignore_index=True)
X = np.concatenate([small_so, LX]); yy = D.wrong.to_numpy(); part = D.part.to_numpy(); sp = D.speaker.to_numpy()
fit = lambda rows, seed=T.SEED: T.fit_sequence(T.GRU, D, {}, X, rows, yy, seed)
pred = lambda m, rows: T.predict_sequence(T.GRU, m, D, {}, X, rows)
so_dev, so_locked, added, unseen = (np.flatnonzero(part == k) for k in ('so_dev', 'so_locked', 'l2_added', 'l2_unseen'))


def job(kind, fold):
    if kind == 'check':   # the app's model fitted again on speechocean762 only: should repeat the app's file
        m = fit(so_dev); return kind, fold, {k: pred(m, r) for k, r in (('so_locked', so_locked), ('l2_unseen', unseen), ('l2_added', added))}, None
    if kind == 'joint':
        m = fit(np.concatenate([so_dev, added])); return kind, fold, {k: pred(m, r) for k, r in (('so_locked', so_locked), ('l2_unseen', unseen))}, m
    # cut-offs for the joint model from speakers it did not see while fitting: 4 folds over the 12 added speakers and over the speechocean speakers
    g = np.unique(sp[added]); hold_l2 = added[np.isin(sp[added], g[fold::4])]; h = np.unique(sp[so_dev]); hold_so = so_dev[np.isin(sp[so_dev], h[fold::4])]
    m = fit(np.setdiff1d(np.concatenate([so_dev, added]), np.concatenate([hold_l2, hold_so]))); return kind, fold, {'l2_added': (hold_l2, pred(m, hold_l2)), 'so_dev': (hold_so, pred(m, hold_so))}, None


res = joblib.Parallel(n_jobs=4)(joblib.delayed(job)(k, f) for k, f in [('check', 0), ('joint', 0)] + [('fold', f) for f in range(4)])
check = next(r[2] for r in res if r[0] == 'check'); joint = next(r for r in res if r[0] == 'joint'); held = {k: np.full(len(D), np.nan) for k in ('l2_added', 'so_dev')}
for r in res:
    if r[0] == 'fold':
        for k, (rows_, pp) in r[2].items(): held[k][rows_] = pp
cut_l2_joint, cut_so_joint = best_cut(yy[added], held['l2_added'][added]), best_cut(yy[so_dev], held['so_dev'][so_dev])
app_on_unseen = L.chance_wrong.to_numpy()[(L.split != 'train').to_numpy()]; app_on_added = L.chance_wrong.to_numpy()[(L.split == 'train').to_numpy()]; cut_l2_app = best_cut(yy[added], app_on_added)
print('check: refit on speechocean only against the app file on the unseen outside speakers, largest gap', float(np.abs(check['l2_unseen'] - app_on_unseen).max()), 'correlation', float(np.corrcoef(check['l2_unseen'], app_on_unseen)[0, 1]))
B = []
for label, pu, pl, c_l2, c_so in (('as it is in the app (speechocean762 only)', app_on_unseen, check['so_locked'], cut_l2_app, CUT), ('trained again with 12 outside speakers added', joint[2]['l2_unseen'], joint[2]['so_locked'], cut_l2_joint, cut_so_joint)):
    B.append(dict(model=label, group='12 outside speakers not used for training (2 per first language), cut-off from the 12 others', **scores(yy[unseen], pu, c_l2, sp[unseen])))
    for g in sorted(L.first_language.unique()):
        k = (L.first_language[(L.split != 'train').to_numpy()] == g).to_numpy(); B.append(dict(model=label, group=f'unseen outside speakers, first language {g}', **scores(yy[unseen][k], pu[k], c_l2, sp[unseen][k], 300)))
    B.append(dict(model=label, group='125 locked speechocean762 speakers', **scores(yy[so_locked], pl, c_so, sp[so_locked])))
    kid = D.child.to_numpy()[so_locked]; B.append(dict(model=label, group='locked speechocean762 children under 16', **scores(yy[so_locked][kid], pl[kid], c_so, sp[so_locked][kid])))
# paired gap on the unseen outside speakers, speakers resampled
names_u, idx = np.unique(sp[unseen], return_inverse=True); rr = [np.flatnonzero(idx == i) for i in range(len(names_u))]; gaps = []
for _ in range(1000):
    i = np.concatenate([rr[j] for j in rng.integers(0, len(names_u), len(names_u))]); gaps.append(roc_auc_score(yy[unseen][i], joint[2]['l2_unseen'][i]) - roc_auc_score(yy[unseen][i], app_on_unseen[i]))
extra = dict(auroc_gain_on_unseen_outside_speakers=[float(np.quantile(gaps, .025)), float(np.quantile(gaps, .975))], refit_check_largest_gap=float(np.abs(check['l2_unseen'] - app_on_unseen).max()),
             refit_check_correlation=float(np.corrcoef(check['l2_unseen'], app_on_unseen)[0, 1]), sentences=int(L.utterance.nunique()), sounds=int(len(L)), wrong_share=float(y.mean()), cut_of_the_app=CUT,
             alignment_median_gap_to_marked_start_s=float((L.start - L.marked_start).abs().median()), cut_l2_app=cut_l2_app, cut_l2_joint=cut_l2_joint, cut_so_joint=cut_so_joint)
pd.DataFrame(rows).round(4).to_csv(out / 'speech_outside_as_it_is.csv', index=False); pd.DataFrame(per).round(4).to_csv(out / 'speech_outside_per_speaker.csv', index=False)
pd.DataFrame(B).round(4).to_csv(out / 'speech_with_outside_speakers_added.csv', index=False); json.dump(extra, open(out / 'speech_extra.json', 'w'), indent=1)
joblib.dump(dict(model=joint[3], cut_l2=cut_l2_joint, cut_so=cut_so_joint), out / 'speech_joint_model.joblib', compress=3)
pd.set_option('display.width', 260); print(pd.DataFrame(rows).round(3).drop(columns=['model']).to_string()); print(pd.DataFrame(B).round(3)[['model', 'group', 'speakers', 'auroc', 'auroc_low', 'auroc_high', 'macro_accuracy', 'wrong_found', 'right_cleared', 'flags_that_are_right']].to_string()); print(extra)
