"""Each expert's own mark for every sound: 0 wrong, 1 heavy accent, 2 right. Extra sounds that a speaker added are left out."""
import json
import re
import sys
from pathlib import Path

import numpy as np


def read_experts(root, sounds):
    detail, rows = json.load(open(root / 'resource/scores-detail.json')), []
    for u in dict.fromkeys(sounds.recording):
        for w in detail[u]['words']:
            marks = [[0 if t[0] == '(' else 1 if t[0] == '{' else 2 for t in re.sub(r'\[[^]]*\]', ' ', p).split()] for p in w['phones']]
            rows += list(zip(*marks)) if len({len(m) for m in marks}) == 1 and len(marks[0]) == len(w['ref-phones'].split()) else [(np.nan,) * 5] * len(w['ref-phones'].split())
    marks = np.array(rows, dtype=float)
    assert len(marks) == len(sounds)
    return marks


if __name__ == '__main__':
    sys.path.insert(0, '.')
    from extract import read_labels
    root = Path(sys.argv[1]); d = read_labels(root); m = read_experts(root, d); ok = np.isfinite(m).all(1)
    print(len(m), 'missing', (~ok).sum(), 'mean matches', np.isclose(m[ok].mean(1), d.score[ok], atol=.11).mean(), np.abs(m[ok].mean(1) - d.score[ok]).max())
    for e in range(5): print(e, (m[ok, e] == 0).mean(), (m[ok, e] == 1).mean())
