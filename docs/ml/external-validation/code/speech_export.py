"""Writes the retrained speech model in the form the speech service loads: gru.safetensors, gru.json and expected.json (the same three locked recordings, with this model's chances).

To switch the service to it, copy gru.safetensors and gru.json over the files of the same name in the service folder and expected.json into its test folder.
The expected chances are those of the scoring run over all locked recordings (speech_retraining_chances.npz), as for the first model: sentences are padded in batches there, to 40 sounds in the service.
usage: speech_export.py <speech_chosen_model.joblib> <speech_retraining_results.csv> <speechocean store> <round-2 code folder> <speech-service folder> <out folder> <speech_retraining_chances.npz>"""
import json, sys
from pathlib import Path
import joblib, numpy as np, pandas as pd
from safetensors.torch import save_file

saved, results, store, code, service, out = (Path(a) for a in sys.argv[1:7]); out.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(code))
import tournament as T
import __main__; __main__.Tagger = T.Tagger

m = joblib.load(saved); nets, stats = m['model']; old = json.load(open(service / 'gru.json')); r = pd.read_csv(results); r = r[r.version == m['chosen']]
row = lambda group, rule: {k: round(float(v), 4) for k, v in r[(r.tested_on == group) & (r.cut_off == rule)].iloc[0].items() if k in ('speakers', 'macro_accuracy', 'macro_accuracy_low', 'macro_accuracy_high', 'auroc', 'auroc_low', 'auroc_high')}
save_file({f'{k}.{n}': v.contiguous() for k, net in enumerate(nets) for n, v in net.state_dict().items()}, str(out / 'gru.safetensors'))
new = dict(old); new.update({'variant': 'GRU over the sounds of the sentence, trained again with 12 speakers of L2-ARCTIC added (27 December 2026)', 'members': len(nets), 'mean': [float(v) for v in stats[0][0]], 'sd': [float(v) for v in stats[0][1]],
    'cut': m['cuts']['one'], 'cut_child': m['cuts']['child'],
    'cut_note': 'cut: the value with the best average of the two macro accuracies on speakers held out of training (L2-ARCTIC training speakers, speechocean762 development speakers). cut_child: best macro accuracy on held-out speechocean762 development children.',
    'pad_note': 'The service pads each sentence to 40 sounds, as before.',
    'scores': {'new_speakers_speechocean762_locked_test': row('125 locked speechocean762 speakers', 'single cut-off'), 'new_children_speechocean762_locked_test_at_cut_child': row('locked speechocean762 children under 16', "children's cut-off"),
               'new_speakers_l2_arctic': row('12 L2-ARCTIC speakers never used for training', 'single cut-off'),
               'note': 'L2-ARCTIC is part of the training data of this model, so its 12 test speakers are new people from a known source, not an outside dataset. The model before this one scored 0.534 on L2-ARCTIC as an outside dataset.'},
    'trained_on': 'speechocean762 training speakers (125; Mandarin speakers of English, half of them children; CC BY 4.0) and 12 speakers of L2-ARCTIC (2 each with first language Arabic, Hindi, Korean, Mandarin, Spanish, Vietnamese; adults; CC BY-NC 4.0, so non-commercial)'})
json.dump(new, open(out / 'gru.json', 'w'), indent=1)
# the three test recordings of the service, with this model's chances from the training code
d, A, names = T.load(store); locked = np.flatnonzero((d.part != 'train').to_numpy()); z = np.load(sys.argv[7]); scored = z['1_so_locked' if m['chosen'].startswith('attempt 3') else '0_so_locked']; assert len(scored) == len(locked)
D = pd.DataFrame(dict(recording=d.recording.astype(str).to_numpy(), s=d.s.to_numpy())); at = {r: i for i, r in enumerate(locked)}
cases = json.load(open(service / 'test' / 'expected.json'))
for c in cases:
    rows = np.flatnonzero(D.recording.to_numpy() == c['file'].split('.')[0]); p = scored[[at[r] for r in rows]]; assert len(rows) == sum(len(w['sounds']) for w in c['words']); i = 0
    for w in c['words']:
        for s in w['sounds']:
            assert names[D.s.to_numpy()[rows[i]]] == s['sound']; s['chance_wrong'] = float(p[i]); i += 1
json.dump(cases, open(out / 'expected.json', 'w'), indent=1); print('written', sorted(f.name for f in out.iterdir()), 'cut', new['cut'], 'cut_child', new['cut_child'])
