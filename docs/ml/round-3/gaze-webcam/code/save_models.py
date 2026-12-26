"""Fits the winner once more on all development people, checks that it gives the tournament's locked-test points, and saves it in forms the platform can use.

usage: save_models.py <data folder> <run folder> <model folder>"""
import json, sys
from pathlib import Path

import joblib
import numpy as np
import torch
from safetensors.torch import save_file
from torch import nn

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tournament as t

data, run, out = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
S = t.store(data); F = S['F']; fold = t.folds(F); dev, locked = np.flatnonzero(fold >= 0), np.flatnonzero(fold < 0); r = json.load(open(run / 'results.json'))
CNN, RIDGE = 'Small CNN on the eyes', 'Ridge on eye and head measures'


class Whole(nn.Module):
    """The network with its own preparation inside: takes the grey eye pictures as 0 to 255 and the 10 head measures as they are, gives the screen point in cm."""

    def __init__(self, deep):
        super().__init__()
        self.net = deep.net
        for k in ('low', 'high', 'mean', 'scale', 'centre'):
            self.register_buffer(k, torch.tensor(np.asarray(getattr(deep, k), dtype=np.float32)))

    @staticmethod
    def level(x):
        return (x - x.mean(dim=(1, 2, 3), keepdim=True)) / (x.std(dim=(1, 2, 3), keepdim=True) + 1e-3)

    def forward(self, eye_a, eye_b, head):
        h = (torch.minimum(torch.maximum(head, self.low), self.high) - self.mean) / self.scale
        return self.net(self.level(eye_a), self.level(eye_b), None, h) * 10 + self.centre


p, _, deep = t.fit_predict(data, CNN, dev, locked, keep=True); old = np.load(run / 'pred_Small_CNN_on_-1.npy'); print('CNN refit: largest difference from the tournament in cm', float(np.abs(p - old).max()), flush=True)
assert np.abs(p - old).max() < 1e-3
whole = Whole(deep).eval(); save_file({k: v.contiguous() for k, v in whole.state_dict().items()}, str(out / 'eyes_cnn.safetensors'))
i = locked[:64]; a, b, h = (torch.from_numpy(np.ascontiguousarray(S[k][i])).float().unsqueeze(1) for k in ('right', 'left')) if False else (None, None, None)
a = torch.from_numpy(np.ascontiguousarray(S['right'][i])).float().unsqueeze(1); b = torch.from_numpy(np.ascontiguousarray(S['left'][i])).float().unsqueeze(1); h = torch.from_numpy(S['head'][i].astype(np.float32))
with torch.no_grad():
    q = whole(a, b, h).numpy()
print('whole network against the tournament points:', float(np.abs(q - old[:64]).max()))
torch.onnx.export(whole, (a[:1], b[:1], h[:1]), str(out / 'eyes_cnn.onnx'), input_names=['eye_a', 'eye_b', 'head'], output_names=['point_cm'], dynamic_axes={'eye_a': {0: 'n'}, 'eye_b': {0: 'n'}, 'head': {0: 'n'}, 'point_cm': {0: 'n'}}, opset_version=17, dynamo=False)
import onnxruntime as ort
o = ort.InferenceSession(str(out / 'eyes_cnn.onnx')).run(None, {'eye_a': a.numpy(), 'eye_b': b.numpy(), 'head': h.numpy()})[0]; print('ONNX against PyTorch, largest difference in cm:', float(np.abs(o - q).max()))
assert np.abs(o - q).max() < 1e-2
pr, _, ridge = t.fit_predict(data, RIDGE, dev, locked, keep=True); assert np.abs(pr - np.load(run / 'pred_Ridge_on_eye_-1.npy')).max() < 1e-6
joblib.dump({RIDGE: ridge, 'inputs': S['names']}, out / 'ridge_on_measures.joblib', compress=3)
clip, sc, rg = ridge.named_steps['clip'], ridge.named_steps['standardscaler'], ridge.named_steps['ridgecv']
json.dump({'model': RIDGE, 'inputs': S['names'], 'clip_low': clip.low_.tolist(), 'clip_high': clip.high_.tolist(), 'mean': sc.mean_.tolist(), 'scale': sc.scale_.tolist(), 'coef': rg.coef_.tolist(), 'intercept': rg.intercept_.tolist(),
           'how': 'x = min(max(x, clip_low), clip_high); z = (x - mean) / scale; point in cm (across, down) = coef . z + intercept', 'scores': {k: {d: {m: round(v, 4) for m, v in r[k][RIDGE][d].items() if isinstance(v, float)} for d in r[k][RIDGE]} for k in ('development', 'locked_test')}},
          open(out / 'ridge_on_measures.json', 'w'), indent=1)
ex = [{'eye_a': np.asarray(S['right'][j]).tolist(), 'eye_b': np.asarray(S['left'][j]).tolist(), 'head': [float(v) for v in S['head'][j]], 'point_cm': [float(v) for v in old[k]], 'measures': [float(v) for v in S['M'][j]], 'ridge_point_cm': [float(v) for v in pr[k]]} for k, j in enumerate(locked[:3])]
short = lambda s: {m: (round(v, 4) if isinstance(v, float) else v) for m, v in s.items()}
json.dump({'winner': CNN, 'highest_development_score': r['highest_score'], 'question': 'Which of 9 screen zones (3 by 3) is the person looking at, from one webcam picture?',
           'files': {'eyes_cnn.onnx': 'the winner for the browser (ONNX, opset 17): inputs eye_a and eye_b (n x 1 x 32 x 64, grey 0 to 255), head (n x 10); output point_cm (n x 2: across, down)', 'eyes_cnn.safetensors': 'the same weights for PyTorch (class Whole in save_models.py)',
                     'ridge_on_measures.json': 'the simplest model as plain numbers (40 measures in, point out)', 'ridge_on_measures.joblib': 'the same as a scikit-learn pipeline'},
           'head_inputs': t.HEAD[:10], 'measure_inputs': S['names'], 'units': 'cm from the camera, taken to be at the top middle of the screen: x to the right as the person sees the screen, y down',
           'calibration': {'what': 'the person looks at and clicks 9 dots (corners, edge middles, centre) once; frames of the half second before each click are kept',
                           'fit': 'P = model points of the calibration frames (n x 2), T = the dots in cm. X = [P, 1]. A = solve(X\'X + diag(1, 1, 0) * 0.05 * n * mean variance of P\'s two columns, X\'(T - P)). corrected point Q = Q + [Q, 1] A'},
           'looks': 'take the median of the corrected points over one second (at least 8 frames)', 'zones': 'thirds of the window or screen; a point outside counts for the nearest edge zone',
           'zone_chances': {'what': 'a bell curve around the point, cut by the zone borders, separately across and down', 'spread_cm_across_down': r['spread_cm'][CNN]},
           'scores': {k: {d: short(r[k][CNN][d]) for d in r[k][CNN]} for k in ('development', 'locked_test')}, 'examples': ex,
           'use': 'Experimental. 76% on new people is under the 80% minimum. Adults at laptops and desktop screens only; no children, phones or tablets in the data. Not for reading research (word-level eye movements).',
           'licences': 'MPIIFaceGaze is CC BY-NC-SA 4.0 (research only); the trained weights inherit that. MediaPipe face model: Apache 2.0.'}, open(out / 'winner.json', 'w'), indent=1)
print('saved', sorted(x.name for x in out.iterdir()), [round(x.stat().st_size / 1e6, 2) for x in sorted(out.iterdir())])
