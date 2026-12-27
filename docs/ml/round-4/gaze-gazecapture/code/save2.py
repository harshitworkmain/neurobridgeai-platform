"""Saves a trained network of the round-4 gaze tournament in the form the app loads: ONNX with the same inputs and output as the round-3 file
(eye_a and eye_b: n x 1 x 32 x 64 grey 0 to 255; head: n x 10; point_cm: n x 2), and checks it against PyTorch and against the tournament's points.

usage: save2.py <store folder> <run folder> <shape> <variant> <model folder>"""
import json, sys
from pathlib import Path

import numpy as np
import torch
from torch import nn

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gaze2 import load_deep, rows, store

data, run, shape, variant, out = sys.argv[1], Path(sys.argv[2]), sys.argv[3], sys.argv[4], Path(sys.argv[5]); out.mkdir(parents=True, exist_ok=True)
S = store(data); F = S['F']; R = rows(F); deep = load_deep(run / f'net_{shape}_{variant}.pt'); assert not deep.face, 'the app has no face-picture input'


class Whole(nn.Module):
    """The network with its own preparation inside: takes the grey eye pictures as 0 to 255 and the 10 head numbers as they are, gives the screen point in cm."""

    def __init__(self, deep):
        super().__init__(); self.net = deep.net
        for k in ('low', 'high', 'mean', 'scale', 'centre'):
            self.register_buffer(k, torch.tensor(np.asarray(getattr(deep, k), dtype=np.float32)))

    @staticmethod
    def level(x):
        return (x - x.mean(dim=(1, 2, 3), keepdim=True)) / (x.std(dim=(1, 2, 3), keepdim=True) + 1e-3)

    def forward(self, eye_a, eye_b, head):
        h = (torch.minimum(torch.maximum(head, self.low), self.high) - self.mean) / self.scale
        return self.net(self.level(eye_a), self.level(eye_b), None, h) * 10 + self.centre


whole = Whole(deep).eval(); i = np.flatnonzero(R['locked'] & (F.data == 'webgazer').to_numpy())[:256]; old = np.load(run / f'pred_{shape}_{variant}.npy')[i]
a = torch.from_numpy(np.ascontiguousarray(S['right'][i])).float().unsqueeze(1); b = torch.from_numpy(np.ascontiguousarray(S['left'][i])).float().unsqueeze(1); h = torch.from_numpy(S['head'][i].astype(np.float32))
with torch.no_grad():
    q = whole(a, b, h).numpy()
print('whole network against the tournament points, largest difference in cm:', float(np.abs(q - old).max())); assert np.abs(q - old).max() < 1e-2
torch.onnx.export(whole, (a[:1], b[:1], h[:1]), str(out / 'eyes_cnn.onnx'), input_names=['eye_a', 'eye_b', 'head'], output_names=['point_cm'], dynamic_axes={'eye_a': {0: 'n'}, 'eye_b': {0: 'n'}, 'head': {0: 'n'}, 'point_cm': {0: 'n'}}, opset_version=17, dynamo=False)
import onnxruntime as ort
o = ort.InferenceSession(str(out / 'eyes_cnn.onnx')).run(None, {'eye_a': a.numpy(), 'eye_b': b.numpy(), 'head': h.numpy()})[0]; print('ONNX against PyTorch, largest difference in cm:', float(np.abs(o - q).max())); assert np.abs(o - q).max() < 1e-2
ex = [{'eye_a': np.asarray(S['right'][j]).tolist(), 'eye_b': np.asarray(S['left'][j]).tolist(), 'head': [float(v) for v in S['head'][j]], 'point_cm': [float(v) for v in o[k]]} for k, j in enumerate(i[:3])]
json.dump({'file': 'eyes_cnn.onnx', 'bytes': (out / 'eyes_cnn.onnx').stat().st_size, 'network': f'{shape} ({"width 2" if deep.width == 2 else "as round 3"})', 'trained_on': variant, 'examples_from_locked_webgazer_people': ex,
           'checks': {'onnx_against_pytorch_cm': float(np.abs(o - q).max()), 'pytorch_against_tournament_cm': float(np.abs(q - old).max())}}, open(out / 'check.json', 'w'), indent=1)
print('saved', (out / 'eyes_cnn.onnx').stat().st_size, 'bytes')
