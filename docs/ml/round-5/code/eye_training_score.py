"""Round 5, part A: the training score of the eye-tracking model in the app: the saved network scored on the development people it was fitted on (WebGazer final dot test, after the 9-dot calibration), next to its cross-validation score.
Usage: eye_training_score.py <round-3 gaze code folder> <data folder> <run folder> <eyes_cnn.onnx> <out json>"""
import json, sys
from pathlib import Path

import numpy as np
import onnxruntime as ort

sys.path.insert(0, sys.argv[1])
import tournament as t

S = t.store(sys.argv[2]); F = S['F']; fold = t.folds(F); dev = np.flatnonzero(fold >= 0); people = F.person[dev].unique(); run = Path(sys.argv[3])
o = ort.SessionOptions(); o.intra_op_num_threads = 2; net = ort.InferenceSession(sys.argv[4], o); P = np.zeros((len(F), 2))
for i in range(0, len(dev), 4096):
    j = dev[i:i + 4096]; P[j] = net.run(None, {'eye_a': np.asarray(S['right'][j], dtype=np.float32)[:, None], 'eye_b': np.asarray(S['left'][j], dtype=np.float32)[:, None], 'head': S['head'][j].astype(np.float32)})[0]
train = t.both(F, P, people)[0]; C = np.zeros((len(F), 2))
for k in range(t.FOLDS):
    C[fold == k] = np.load(run / f'pred_Small_CNN_on_{k}.npy')
cv = t.both(F, C, people)[0]; keep = lambda s: {k: round(float(v), 4) for k, v in s.items() if k in ('macro_accuracy', 'error_cm', 'looks', 'people')}
res = {'training': {d: keep(s) for d, s in train.items()}, 'cross_validation': {d: keep(s) for d, s in cv.items()}, 'frames': int(len(dev)), 'people': int(len(people))}
json.dump(res, open(sys.argv[5], 'w'), indent=1); print(json.dumps(res))
