"""Round 5, touch from taps alone: the chosen set (average miss and its spread, how long the finger stays down and its spread, how far it slides; logistic regression) fitted on the 88 development people,
scored once on the 31 locked people (their third use), and written in the app's file format.
Usage: touch_taps_final.py <folder with measures_by_device.csv> <round-2 folder with tab.py and to/tournament.py> <portable code folder> <folder with tap_measures_*.csv> <out folder> <device> <tag>"""
import sys
from pathlib import Path

import pandas as pd

work, tables, out, device, tag = Path(sys.argv[1]), Path(sys.argv[4]), Path(sys.argv[5]), sys.argv[6], sys.argv[7]; sys.path[:0] = [sys.argv[3], sys.argv[2], str(Path(sys.argv[2]) / 'to')]
from portable import binary_variant, write
from tournament import load, logistic

COLS = ['tap_miss_w', 'tap_miss_spread_w', 'tap_hold_ln', 'tap_hold_spread', 'tap_slide_w']
NOTES = ('For every tap: miss = the distance from where the finger first lands to the middle of the target, in screen widths. hold = ln(1 + milliseconds from finger down to finger up). '
         'slide = the length of the finger\'s path while it is down, in screen widths. tap_miss_w: average miss. tap_miss_spread_w: standard deviation of the misses. tap_hold_ln: average hold. tap_hold_spread: standard deviation of hold. '
         'tap_slide_w: average of ln(1 + 100 x slide). Standard deviations divide by the number of taps. The study gave 19 or more taps per person.')
X0, y, part, age = load(work); dev, locked = (part == 'development').to_numpy(), (part == 'locked_test').to_numpy(); t = pd.read_csv(tables / f'tap_measures_{device.lower()}.csv', index_col=0)
f, cut, s = binary_variant(logistic(), t[COLS], y, dev, locked, repeats=10, jobs=3)
write(out / f'{tag}-taps.json', 'touch', f'{tag}, taps with lift-off (round 5, 27 December 2026)', f, COLS, t[locked][COLS].iloc[[0, 1, 2, 8, 9, 10, 11]], cut, 'development people of the Children\'s Touch Input set (66 children aged 3 to 6, 22 adults)', s,
      extra={'class_names': ['child (3 to 6 years)', 'adult'], 'input_notes': NOTES, 'games_per_person': {'taps': float(t.taps.median())}, 'needs': 'the game must save, for every tap, when the finger lifted and how far it moved while it was down'})
print(s)
