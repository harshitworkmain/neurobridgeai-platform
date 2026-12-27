import json, sys
from pathlib import Path
import joblib, numpy as np, pandas as pd
from sklearn.metrics import balanced_accuracy_score, roc_auc_score, roc_curve

first, more, store, code, service = (Path(a) for a in sys.argv[1:6])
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
# Round 5, part A: the training scores of the two speech models (each scored on the speakers it was fitted on, at its own cut-off)
macro = lambda t, p, c: float(balanced_accuracy_score(t, p >= c)); pred = lambda m, r: T.predict_sequence(T.GRU, m, D, {}, X, r)
new = joblib.load(sys.argv[6]); cut = new['cuts']['one']; res = {}
for k in ('so_dev', 'l2_train_60', 'l2_train_rest'):
    p = pred(new['model'], rows[k]); res[f'retrained model on its training rows: {k}'] = dict(macro_accuracy=macro(y[rows[k]], p, cut), auroc=float(roc_auc_score(y[rows[k]], p)), sounds=int(len(p)))
json.dump(res, open(sys.argv[8], "w"), indent=1); print(json.dumps(res, indent=0), flush=True)
import __main__
for k_, v_ in vars(T).items():
    if not k_.startswith("__"): setattr(__main__, k_, v_)
old = joblib.load(sys.argv[7]); print(type(old), list(old)[:8] if isinstance(old, dict) else "", flush=True)
for k_ in (list(old) if isinstance(old, dict) else []): print(k_, type(old[k_]), list(old[k_])[:8] if isinstance(old[k_], dict) else "")
p = pred(old['Sequence network (GRU)'], rows['so_dev']); res['model before on its training rows: so_dev'] = dict(macro_accuracy=macro(y[rows['so_dev']], p, SET['cut']), auroc=float(roc_auc_score(y[rows['so_dev']], p)), sounds=int(len(p)), cut=SET['cut'])
json.dump(res, open(sys.argv[8], 'w'), indent=1); print(json.dumps(res['model before on its training rows: so_dev']))
