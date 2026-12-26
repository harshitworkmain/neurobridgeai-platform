"""Game-based dyslexia test (Rello and others, 2020): one row per child, cleaned."""
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

SEED, QUESTIONS = 2026, 32
GROUPS = {'letter names': range(1, 5), 'syllable sounds': range(5, 10), 'word sounds': range(10, 14), 'visual search': range(14, 18), 'made-up words': range(18, 22),
          'fix a letter': range(22, 24), 'find the error': range(24, 27), 'rearrange': range(27, 30), 'letter memory': range(30, 31), 'dictation': range(31, 33)}


def load(folder):
    frames = []
    for study, f in (('desktop', 'Dyt-desktop.csv'), ('tablet', 'Dyt-tablet.csv')):
        d = pd.read_csv(folder / f, sep=';'); d['study'] = study; frames.append(d)
    d = pd.concat(frames, ignore_index=True); d.index.name = 'child'
    X = pd.DataFrame({'boy': (d.Gender == 'Male').astype(float), 'spanish_first': (d.Nativelang == 'Yes').astype(float), 'other_language': (d.Otherlang == 'Yes').astype(float), 'age': d.Age.astype(float)})
    for q in range(1, QUESTIONS + 1):
        c, h, m, s = (d[f'{k}{q}'].astype(float) for k in ('Clicks', 'Hits', 'Misses', 'Score'))
        # the file's own Accuracy and Missrate columns are damaged (values up to 875), so both are worked out again
        X[f'q{q}_clicks'], X[f'q{q}_hits'], X[f'q{q}_misses'], X[f'q{q}_score'] = np.log1p(c), h, np.log1p(m), s
        X[f'q{q}_hit_share'], X[f'q{q}_miss_share'] = (h / c.clip(lower=1)).clip(upper=1), (m / c.clip(lower=1)).clip(upper=1)
    y = (d.Dyslexia == 'Yes').astype(int).to_numpy()
    desk = np.flatnonzero(d.study == 'desktop')
    dev, locked = train_test_split(desk, test_size=.2, stratify=y[desk] * 100 + d.Age.clip(upper=15).to_numpy()[desk].astype(int), random_state=SEED)
    part = pd.Series('tablet', index=d.index); part[dev] = 'development'; part[locked] = 'locked_test'
    return X, y, part
