"""Read the DREAM recordings once and keep the ten body points, the head direction and the session details in small files."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

JOINTS = ['head', 'sholder_center', 'sholder_left', 'elbow_left', 'wrist_left', 'hand_left', 'sholder_right', 'elbow_right', 'wrist_right', 'hand_right']


def one(file, k, out):
    d = json.load(open(file))
    f = lambda a: np.array(a, dtype=np.float32)
    n = len(d['skeleton']['head']['x'])
    body = np.stack([np.stack([f(d['skeleton'][j][c]) for c in ('x', 'y', 'z', 'confidence')], -1) for j in JOINTS], 1)
    head = np.stack([f(d['head_gaze'][c]) for c in ('rx', 'ry', 'rz')], -1)
    np.savez(out / f'{k}.npz', body=body, head=head)
    a, t, p = d.get('ados') or {}, d['task'], d['participant']
    seen = np.isfinite(body[..., 0]).all(1)
    return {'k': k, 'file': file.name, 'stage': file.name.split('_')[2], 'child': p['id'], 'sex': p.get('gender'), 'age_months': p.get('ageInMonths'), 'condition': d['condition'], 'ability': t.get('ability'), 'level': t.get('difficultyLevel'),
            'index': t.get('index'), 'start': t.get('start'), 'end': t.get('end'), 'frames': n, 'rate': d['frame_rate'], 'seen': float(seen.mean()) if n else 0, 'ados_total': (a.get('preTest') or {}).get('total')}


if __name__ == '__main__':
    root, out = Path(sys.argv[1]), Path(sys.argv[2])
    files = sorted(root.rglob('*.json'))
    pd.DataFrame(joblib.Parallel(n_jobs=int(sys.argv[3]))(joblib.delayed(one)(f, k, out) for k, f in enumerate(files))).to_csv(out / 'sessions.csv', index=False)
    print('done', len(files))
