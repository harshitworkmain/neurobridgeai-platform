"""Round 5, movement: the app's logistic regression fitted with varied copies of every training clip (turn, lean, depth, part of the clip, noise, joints set a little off, legs not seen, an arm held still, left and right swapped).
Step 'choose': cross-validation by child on the development children, on unvaried clips and on strongly varied clips, both scored as the app scores (no depth for where the body is in the room).
Step 'final': the chosen setting fitted on all development children, scored on the locked children and on the outside clips, written as a file for the app.
Usage: movement_varied.py choose|final <round-2 movement code> <portable code> <round-2 work folder> <out folder> [setting] [old json] [ucf npz ...]"""
import json, sys
from pathlib import Path

import joblib
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.preprocessing import StandardScaler

step, out = sys.argv[1], Path(sys.argv[5]); sys.path[:0] = [sys.argv[2], sys.argv[3]]; out.mkdir(parents=True, exist_ok=True)
import mp13 as V
from tournament import ACTIVITIES, SEED, SETS, child_draws, interval, load, macro, scores, within

NAMES = V.measure_names(); DEPTH = [i for i, n in enumerate(NAMES) if n.endswith('travel_z')]; COPIES = 6
SETTINGS = {'as it is': None, 'no variation': 0, 'mild': 1, 'strong': 2}


def turn(a, b, c):
    """Rotation: a about the upright axis (y), b about the sideways axis (x), c about the camera's axis (z); degrees, one per row."""
    a, b, c = np.deg2rad(a), np.deg2rad(b), np.deg2rad(c); o, z = np.ones_like(a), np.zeros_like(a)
    Ry = np.stack([np.cos(a), z, np.sin(a), z, o, z, -np.sin(a), z, np.cos(a)], 1).reshape(-1, 3, 3)
    Rx = np.stack([o, z, z, z, np.cos(b), -np.sin(b), z, np.sin(b), np.cos(b)], 1).reshape(-1, 3, 3)
    Rz = np.stack([np.cos(c), -np.sin(c), z, np.sin(c), np.cos(c), z, z, z, o], 1).reshape(-1, 3, 3)
    return Ry @ Rx @ Rz


def vary(P, T, rng, s):
    """P: n x 64 x 13 x 3 body points, T: n x 64 x 3 travel (x right, y down, z away). s: 0 none, 1 mild, 2 strong. Returns varied copies."""
    P, T, n = P.copy(), T.copy(), len(P)
    if s:
        flip = rng.random(n) < .5; P[flip] = P[flip][:, :, V.SWAP] * np.array([-1., 1, 1]); T[flip] = T[flip] * np.array([-1., 1, 1])
        R = turn(rng.uniform(-25 * s, 25 * s, n), rng.uniform(-8 * s, 8 * s, n), rng.uniform(-4 * s, 4 * s, n)).astype(np.float32)
        P, T = np.einsum('ntjk,nlk->ntjl', P, R), np.einsum('ntk,nlk->ntl', T, R)
        P[..., 2] *= rng.uniform(1 - .25 * s, 1 + .25 * s, (n, 1, 1))
        part = rng.uniform(1 - .2 * s, 1, n); start = rng.uniform(0, 1 - part); at = (start[:, None] + part[:, None] * np.linspace(0, 1, 64)[None]) * 63
        lo = np.clip(np.floor(at).astype(int), 0, 62); w = (at - lo)[..., None]; r = np.arange(n)[:, None]
        T = T[r, lo] * (1 - w) + T[r, lo + 1] * w; P = P[r, lo] * (1 - w[..., None]) + P[r, lo + 1] * w[..., None]
        unit = np.median(np.linalg.norm(P[:, :, [1, 2]].mean(2) - P[:, :, [7, 8]].mean(2), axis=2), 1)[:, None, None, None]
        P = P + unit * (rng.normal(0, 1, P.shape) * np.array([.02, .02, .06]) * s + rng.normal(0, .04 * s, (n, 1, 13, 3)))
        for i in np.flatnonzero(rng.random(n) < .15 * s):  # legs out of the picture: the tracker then draws them straight down
            for hip, knee, ankle in ((7, 9, 11), (8, 10, 12)):
                thigh, shin = np.median(np.linalg.norm(P[i, :, knee] - P[i, :, hip], axis=1)), np.median(np.linalg.norm(P[i, :, ankle] - P[i, :, knee], axis=1))
                P[i, :, knee] = P[i, :, hip] + np.array([0, thigh, 0]) + rng.normal(0, .03 * unit[i, 0, 0, 0], (64, 3)); P[i, :, ankle] = P[i, :, knee] + np.array([0, shin, 0]) + rng.normal(0, .03 * unit[i, 0, 0, 0], (64, 3))
        for i in np.flatnonzero(rng.random(n) < .15 * s):  # an arm the tracker loses for a while
            side, a, m = rng.integers(2), rng.integers(0, 40), rng.integers(10, 30)
            for j in (3 + side, 5 + side):
                P[i, a:a + m, j] = P[i, a, j]
    return P.astype(np.float32), T.astype(np.float32)


def as_the_app(P, T, depth=False):
    """The 64 x 42 input and its 139 measures; without depth, travel has no z, as from one camera."""
    both = [V.mp13(p, t) for p, t in zip(P, T)]; pose, travel = np.stack([b[0] for b in both]), np.stack([b[1] for b in both])
    if not depth:
        travel[:, :, 2] = 0
    return V.measures(np.concatenate([pose.reshape(len(pose), 64, 39), travel], 2).astype(np.float32))


def fit(P, T, y, s, seed):
    rng = np.random.default_rng(seed)
    X = as_the_app(P, T, True) if s is None else np.concatenate([as_the_app(*vary(P, T, rng, 0))] + [as_the_app(*vary(P, T, rng, s)) for _ in range(COPIES if s else 0)])
    sc = StandardScaler().fit(X); clf = LogisticRegression(C=.05, class_weight='balanced', max_iter=3000).fit(sc.transform(X), np.tile(y, len(X) // len(y)))
    return sc, clf


def chances(model, X, c, n):
    """Chances per clip (the average over the people followed in it), with the depth of travel left out as in the app."""
    sc, clf = model; Z = sc.transform(X); Z[:, DEPTH] = 0; p = np.zeros((len(X), V.K)); p[:, clf.classes_] = clf.predict_proba(Z)
    return np.stack([np.bincount(c, p[:, k], minlength=n) for k in range(V.K)], 1) / np.maximum(np.bincount(c, minlength=n), 1)[:, None]


def one_fold(name, s, r, tr, te, P, T, c, y):
    a, b = np.isin(c, tr), np.isin(c, te); m = fit(P[a], T[a], y[c[a]], s, SEED + r); n = len(y); rng = np.random.default_rng(1000 + r)
    plain = chances(m, as_the_app(P[b], T[b]), c[b], n)[te]
    hard = [chances(m, as_the_app(*vary(P[b], T[b], rng, 2)), c[b], n)[te] for _ in range(3)]
    return name, r, te, plain, hard


d, x24, clips = load(Path(sys.argv[4])); y, child, sets, c = clips.y.to_numpy(), clips.child.to_numpy(), clips.group.to_numpy(), d.c.to_numpy()
P = x24[:, :, :72].reshape(len(x24), 64, 24, 3)[:, :, V.POINTS]; T = x24[:, :, 72:]
dev, locked = np.flatnonzero(clips.part == 'development'), np.flatnonzero(clips.part == 'locked_test'); W, WL = child_draws(child[dev]), child_draws(child[locked])
keep = lambda s: {k: round(float(v), 4) for k, v in s.items() if k in ('macro_accuracy', 'macro_accuracy_low', 'macro_accuracy_high', 'macro_accuracy_within_group', 'within_low', 'within_high', 'auroc', 'macro_f1', 'log_loss', 'clips')}

if step == 'choose':
    jobs = [(name, s, r, dev[tr], dev[te]) for name, s in SETTINGS.items() for r in range(3) for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=SEED + r).split(dev, y[dev], child[dev])]
    plain = {n: np.zeros((3, len(y), V.K)) for n in SETTINGS}; hard = {n: np.zeros((9, len(y), V.K)) for n in SETTINGS}
    for name, r, te, p, h in joblib.Parallel(n_jobs=int(sys.argv[6]), verbose=5)(joblib.delayed(one_fold)(name, s, r, tr, te, P, T, c, y) for name, s, r, tr, te in jobs):
        plain[name][r, te] = p
        for k in range(3):
            hard[name][3 * r + k, te] = h[k]
    np.savez(out / 'movement_cv_chances.npz', **{f'plain_{n}': v[:, dev] for n, v in plain.items()}, **{f'hard_{n}': v[:, dev] for n, v in hard.items()}, y=y[dev], child=child[dev])
    res = {}; base = {k: plain['as it is'][:, dev].argmax(2) for k in ('plain',)}; base['hard'] = hard['as it is'][:, dev].argmax(2)
    for n in SETTINGS:
        res[n] = {'unvaried clips': keep(scores(y[dev], plain[n][:, dev], sets[dev], W)), 'strongly varied clips': keep(scores(y[dev], hard[n][:, dev], sets[dev], W))}
        for kind, Pn in (('unvaried clips', plain[n]), ('strongly varied clips', hard[n])):
            call, ref = Pn[:, dev].argmax(2), base['plain' if kind == 'unvaried clips' else 'hard']
            diff = [np.mean([macro(y[dev], a, w) for a in call]) - np.mean([macro(y[dev], a, w) for a in ref]) for w in W[:300]]
            res[n][kind]['difference_to_the_apps_model'] = round(float(np.mean([macro(y[dev], a) for a in call]) - np.mean([macro(y[dev], a) for a in ref])), 4); res[n][kind]['difference_interval'] = [round(v, 4) for v in interval(diff)]
        print(n, json.dumps(res[n]), flush=True)
    ok = [n for n in ('mild', 'strong', 'no variation') if res[n]['unvaried clips']['difference_interval'][1] >= 0]
    res['chosen'] = next((n for n in ('strong', 'mild') if n in ok), 'as it is'); res['rule'] = 'the strongest setting whose result on unvaried clips is not worse than the app\'s model (the interval of the difference reaches 0)'
    json.dump(res, open(out / 'movement_choice.json', 'w'), indent=1); print('chosen:', res['chosen'])

if step == 'final':
    import pandas as pd
    setting, old = sys.argv[6], json.load(open(sys.argv[7])); choice = json.load(open(out / 'movement_choice.json')); assert setting == choice['chosen']
    APP = ['Arm swing', 'Body swing', 'Chest expansion', 'Squat', 'Sing and clap', 'Frog pose', 'Tree pose', 'Twist pose']; app = [ACTIVITIES.index(a) for a in APP]; n = len(y)
    a, b = np.isin(c, dev), np.isin(c, locked); models = {'the app\'s model': fit(P[a], T[a], y[c[a]], None, SEED), f'trained with varied copies ({setting})': fit(P[a], T[a], y[c[a]], SETTINGS[setting], SEED)}
    sc0, clf0 = models['the app\'s model']; assert np.abs(clf0.coef_ - np.array(old['coef'])).max() < 1e-3, 'the refit of the app\'s model differs from its file'
    res, clip_rows = {}, []
    for name, m in models.items():
        res[name] = {'training (the development children it was fitted on)': keep(scores(y[dev], chances(m, as_the_app(P[a], T[a]), c[a], n)[dev], sets[dev], W)),
                     'locked children': keep(scores(y[locked], chances(m, as_the_app(P[b], T[b]), c[b], n)[locked], sets[locked], WL))}
        rng = np.random.default_rng(77); hard = np.stack([chances(m, as_the_app(*vary(P[b], T[b], rng, 2)), c[b], n)[locked] for _ in range(3)])
        res[name]['locked children, strongly varied clips'] = keep(scores(y[locked], hard, sets[locked], WL))
        for path, shown in zip(sys.argv[8::2], sys.argv[9::2]):
            z = [np.load(f) for f in sorted(Path(path).parent.glob(Path(path).name))]; names_, x, info = np.concatenate([q['names'] for q in z]), np.concatenate([q['x'] for q in z]), np.concatenate([q['info'] for q in z])
            ok = ~np.isnan(x[:, 0, 0]); X = V.measures(x[ok]); Z = m[0].transform(X); Z[:, DEPTH] = 0; p = np.zeros((ok.sum(), V.K)); p[:, m[1].classes_] = m[1].predict_proba(Z); k = ACTIVITIES.index(shown)
            source = np.array([s.split('/')[-1].split('_clap_')[0] if '_clap_' in s else '_'.join(s.split('/')[-1].split('_')[:3]) for s in names_[ok]])
            hit = {'among all 11 moves': p.argmax(1) == k, 'among the app\'s 8 moves': np.array(app)[p[:, app].argmax(1)] == k}
            if shown in ('Squat',):
                hit['within the game\'s group of moves'] = np.array(SETS['Robot'])[p[:, SETS['Robot']].argmax(1)] == k
            u, idx = np.unique(source, return_inverse=True); rr = [np.flatnonzero(idx == i) for i in range(len(u))]; rng = np.random.default_rng(5)
            draws_ = [np.concatenate([rr[j] for j in rng.integers(0, len(u), len(u))]) for _ in range(1000)]
            res[name][f'outside clips: {shown} ({Path(path).name.split("_")[0]})'] = {'clips': int(len(ok)), 'clips_followed': int(ok.sum()), 'source_videos': int(len(u)),
                **{kind: {'named_right': round(float(h.mean()), 4), 'low': round(float(np.quantile([h[i].mean() for i in draws_], .025)), 4), 'high': round(float(np.quantile([h[i].mean() for i in draws_], .975)), 4)} for kind, h in hit.items()}}
            for s, src_, q, legs in zip(names_[ok], source, p, info[ok, 3]):
                clip_rows.append(dict(model=name, clip=s, source_video=src_, shown=shown, named=ACTIVITIES[int(q.argmax())], named_among_app_moves=APP[int(q[app].argmax())], chance_of_shown=round(float(q[k]), 4), legs_seen=round(float(legs), 2)))
        print(name, json.dumps(res[name], indent=0)[:3000], flush=True)
    json.dump(res, open(out / 'movement_final.json', 'w'), indent=1); pd.DataFrame(clip_rows).to_csv(out / 'movement_outside_clips_round5.csv', index=False)
    sc, clf = models[f'trained with varied copies ({setting})']; new = dict(old)
    new.update(variant='mp13, logistic regression on 139 measures of 13 body points, trained with varied copies of every clip (round 5, 27 December 2026)', fill=[float(v) for v in sc.mean_], mean=[float(v) for v in sc.mean_], scale=[float(v) for v in sc.scale_],
               coef=[[float(v) for v in r] for r in clf.coef_], intercept=[float(v) for v in clf.intercept_], classes=[ACTIVITIES[k] for k in clf.classes_],
               scores={'development': choice[setting]['unvaried clips'], 'development_strongly_varied_clips': choice[setting]['strongly varied clips'], 'locked_test': res[f'trained with varied copies ({setting})']['locked children'], 'cross_validation_repeats': 3},
               trained_on=old['trained_on'] + f'; each clip also in {COPIES} varied copies (turned, leaned, part of the clip, noise, joints set off, legs not seen, an arm held still, left and right swapped); travel without depth, as the app supplies it')
    new.pop('transformer_scores_on_the_same_input', None); ex = []
    for e in old['examples']:
        z = (np.array([e['raw'][nm] for nm in new['inputs']]) - sc.mean_) / sc.scale_; s = clf.coef_ @ z + clf.intercept_; q = np.exp(s - s.max()); q /= q.sum(); e = dict(e); e['proba'] = [float(v) for v in q]; e.pop('transformer_proba', None); ex.append(e)
    new['examples'] = ex; json.dump(new, open(out / 'mp13-logistic.json', 'w'), indent=1); print('file written; example moves', [e['true_move'] for e in ex], [new['classes'][int(np.argmax(e['proba']))] for e in ex])
