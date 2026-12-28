"""Puts the test-side chances of the service beside the chances saved when the reported figures were made, sound by sound.

    python join_test_side.py <reported_chances.csv> <folder of the full run> <out folder> [<folder of the paired run with 16-bit sums>]

The reported chances come from the tournament's own code (speech_last_retraining.py, round of 27 December); the service's from compare_versions.py."""
import glob, sys
from pathlib import Path

import pandas as pd

read = lambda folder: pd.concat([pd.read_csv(f, dtype={'speaker': str, 'recording': str}) for f in sorted(glob.glob(folder + '/sounds_*.csv'))], ignore_index=True)
old = pd.read_csv(sys.argv[1], dtype={'recording': str}); new = read(sys.argv[2]); out = Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
both = new.merge(old, on=['source', 'recording', 'place'], how='inner')
print('sounds: reported', len(old), '| service', len(new), '| in both', len(both), '| same expert marks', bool((both.wrong == both.wrong_saved).all()))
print('recordings reported but not scored by the service:', sorted(set(old.recording) - set(new.recording))[:10], len(set(old.recording) - set(new.recording)))
both = both[both.wrong == both.wrong_saved]
cols = ['source', 'speaker', 'child', 'recording', 'seconds', 'place', 'sound', 'wrong', 'chance_reported'] + [c for c in new.columns if c.startswith(('chance_', 'took_'))]
both[cols].to_csv(out / 'sounds_0.csv', index=False, float_format='%.9g')
if len(sys.argv) > 4:
    ref = read(sys.argv[4]); keep = [c for c in ref.columns if c.startswith(('chance_', 'start_', 'took_'))]
    three = both.merge(ref[['source', 'recording', 'place'] + keep], on=['source', 'recording', 'place'], how='inner', suffixes=('', '_again'))
    (out.parent / (out.name + '_paired')).mkdir(exist_ok=True)
    three[[c for c in three.columns if not c.endswith('_again') and c not in ('wrong_saved',) and not c.startswith('start_sums32')]].to_csv(out.parent / (out.name + '_paired') / 'sounds_0.csv', index=False, float_format='%.9g')
    print('paired sample:', three.recording.nunique(), 'recordings', len(three), 'sounds')
