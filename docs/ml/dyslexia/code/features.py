"""Turn ETDD70 eye-tracking files into reading measures (one row per child and task) and fixation sequences."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

TASKS = {'syllables': 'T1_Syllables', 'text': 'T4_Meaningful_Text', 'made_up_words': 'T5_Pseudo_Text'}
LENGTH = 256  # fixations kept per task for the sequence network


def measures(m, f):
    trial, word = m.iloc[0], m[m.aoi_kind == 'subline']
    seen = word[word.skipped_aoi == 0]
    d = np.log(f.duration_ms.clip(lower=1))
    moves = trial.n_progress_trial + trial.n_regress_trial
    return {'reading_time': np.log(trial.dwell_time_trial), 'fixations': np.log(trial.n_fix_trial), 'fixation_length': np.log(trial.mean_fix_dur_trial),
            'fixation_unevenness': d.std(), 'long_fixations': (f.duration_ms > 800).mean(), 'jump_length': np.log(trial.mean_sacc_ampl_trial), 'jump_time': np.log(trial.mean_sacc_dur_trial),
            'jumps_back': trial.n_regress_trial / moves, 'words_skipped': word.skipped_aoi.mean(), 'fixations_per_word': seen.n_fix_aoi.mean(),
            'words_revisited': (seen.n_revisits_aoi > 0).mean(), 'first_fixation': np.log(seen.first_fix_dur_aoi.clip(lower=1)).mean(),
            'first_landing': seen.first_fix_land_pos_aoi.mean(), 'rereading_share': seen.dwell_time_rereading_aoi.sum() / seen.dwell_time_aoi.sum()}


def sequence(f):
    """Each fixation as: log length, step right, step down (in screen widths), and whether it is a real fixation."""
    f = f.sort_values('start_ms').iloc[:LENGTH]
    s = np.zeros((4, LENGTH), dtype=np.float32)
    n = len(f)
    s[0, :n] = (np.log(f.duration_ms.clip(lower=1)) - 6) / .6
    s[1, 1:n] = np.diff(f.fix_x) / 200
    s[2, 1:n] = np.diff(f.fix_y) / 100
    s[3, :n] = 1
    return s


if __name__ == '__main__':
    data, out = Path(sys.argv[1]), Path(sys.argv[2])
    labels = pd.read_csv(data / 'dyslexia_class_label.csv').sort_values('subject_id')
    rows, seqs = [], []
    for child, dyslexia in zip(labels.subject_id, labels.class_id):
        for task, code in TASKS.items():
            m, f = (pd.read_csv(data / 'x/data' / f'Subject_{child}_{code}_{k}.csv') for k in ('metrics', 'fixations'))
            rows.append({'child': child, 'dyslexia': dyslexia, 'task': task, **measures(m, f)})
            seqs.append(sequence(f))
    table = pd.DataFrame(rows)
    table.to_csv(out / 'measures_by_task.csv', index=False)
    np.save(out / 'sequences.npy', np.stack(seqs).reshape(len(labels), 3, 4, LENGTH))
    print(table.shape, 'missing', int(table.isna().sum().sum()), labels.class_id.value_counts().to_dict())
