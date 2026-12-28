"""Checks that the service repeats the tournament's chances (to within 0.01, and with the same flags) for three recordings of the locked test.
The small differences come from padding: see pad_note in gru.json.

Run: python test_infer.py   (needs the packages in requirements.txt; the first run makes recogniser.safetensors, see prepare.py)"""
import json
from pathlib import Path

import numpy as np
import soundfile as sf

from infer import CUT as scorer_cut, Scorer

HERE = Path(__file__).resolve().parent
scorer, worst = Scorer(), 0
for case in json.load(open(HERE / 'expected.json', encoding='utf8')):
    wav, rate = sf.read(HERE / 'test' / case['file'], dtype='float32'); assert rate == 16000
    got = scorer.score_sounds(wav, [(w['word'], [s['sound'] for s in w['sounds']]) for w in case['words']])
    a = np.array([s['chance_wrong'] for w in got for s in w['sounds']]); b = np.array([s['chance_wrong'] for w in case['words'] for s in w['sounds']])
    t = np.array([[s['start'], s['end']] for w in got for s in w['sounds']]); u = np.array([[s['start'], s['end']] for w in case['words'] for s in w['sounds']])
    worst = max(worst, float(np.abs(a - b).max()))
    assert np.abs(t - u).max() < .011, f'{case["file"]}: times differ'
    assert np.abs(a - b).max() < 1e-2 and ((a >= scorer_cut) == (b >= scorer_cut)).all(), f'{case["file"]}: chances differ by {np.abs(a - b).max():.4f}'
    same = [scorer.sounds_of(w['word']) == [s['sound'] for s in w['sounds']] for w in case['words']]
    print(case['file'], f'age {case["age"]}, {len(a)} sounds, largest difference {np.abs(a - b).max():.5f}, flagged {int((a >= scorer_cut).sum())}, marked wrong by the experts {case["wrong_by_experts"]},',
          f'CMU dictionary gives the same sounds for {sum(same)} of {len(same)} words')
assert scorer.recogniser is not None
scorer.rest(now=True); assert scorer.recogniser is None  # the recogniser's numbers are let go, and the next recording brings them back
again = scorer.score_sounds(wav, [(w['word'], [s['sound'] for s in w['sounds']]) for w in case['words']])
assert again == got, 'after a rest the same recording must get the same chances'
assert scorer.sounds_of('Bear') == ['B', 'EH', 'R'] and scorer.sounds_of("don't") == ['D', 'OW', 'N', 'T'] and scorer.sounds_of('zzzqq') is None and scorer.sounds_of('!') is None
print('passed; largest difference in a chance', f'{worst:.5f}')
