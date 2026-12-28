"""EEG of 61 children with ADHD and 60 without (Nasrabadi and others, 2020): windows and measures per child.

19 channels at 128 Hz, recorded while the child counted characters in pictures. Each recording is filtered to 1-45 Hz,
re-referenced to the average of all channels and cut into 4-second windows that overlap by half."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.linalg import logm
from scipy.signal import butter, sosfiltfilt, welch

RATE, WINDOW, STEP = 128, 512, 256
CHANNELS = 'Fp1 Fp2 F3 F4 C3 C4 P3 P4 O1 O2 F7 F8 T7 T8 P7 P8 Fz Cz Pz'.split()
BANDS = {'delta': (1, 4), 'theta': (4, 8), 'alpha': (8, 13), 'beta': (13, 30), 'gamma': (30, 45)}


def main(folder):
    raw, info = np.load(folder / 'raw.npy'), pd.read_csv(folder / 'children.csv')
    sos, rows, windows, owner = butter(4, [1, 45], btype='band', fs=RATE, output='sos'), [], [], []
    for k, c in info.iterrows():
        x = sosfiltfilt(sos, raw[c.start:c.start + c.n].astype(np.float64), axis=0); x = x - x.mean(1, keepdims=True)
        w = np.stack([x[a:a + WINDOW] for a in range(0, len(x) - WINDOW + 1, STEP)])  # windows x time x channel
        size = np.abs(w).max((1, 2)); keep = size <= 5 * np.median(size)  # drop windows with large jumps (movement, blinks)
        w = w[keep]
        f, p = welch(w, RATE, nperseg=256, axis=1); total = p[:, (f >= 1) & (f <= 45)].sum(1)
        band = {b: p[:, (f >= lo) & (f < hi)].sum(1) for b, (lo, hi) in BANDS.items()}
        m = {'child': c.ID, 'adhd': int(c.cls == 'ADHD'), 'seconds': c.n / RATE, 'windows': len(w), 'windows_dropped': int((~keep).sum())}
        for b, v in band.items():
            for j, ch in enumerate(CHANNELS):
                m[f'b_{b}_{ch}'], m[f'b_{b}_share_{ch}'], m[f'b_{b}_spread_{ch}'] = np.log(v[:, j]).mean(), (v[:, j] / total[:, j]).mean(), np.log(v[:, j]).std()
        for j, ch in enumerate(CHANNELS):
            m[f'b_theta_beta_{ch}'] = np.log(band['theta'][:, j] / band['beta'][:, j]).mean()
        # how the channels move together: the average over windows of the matrix logarithm of the covariance (18 dimensions after average reference)
        z = w / w.std((0, 1), keepdims=True)
        L = np.mean([logm(np.cov(a.T) + 1e-3 * np.eye(19)).real for a in z[::2]], 0); i, j = np.triu_indices(19)
        for a, b_, v in zip(i, j, L[i, j] * np.where(i == j, 1, np.sqrt(2))):
            m[f't_{CHANNELS[a]}_{CHANNELS[b_]}'] = v
        rows.append(m); windows.append((z[:, ::2] if False else z).astype(np.float16)); owner += [k] * len(w)
        if k % 20 == 0:
            print(k, len(w), flush=True)
    d = pd.DataFrame(rows); d['child_index'] = np.arange(len(d)); d.to_pickle(folder / 'children.pkl')
    np.save(folder / 'windows.npy', np.concatenate(windows).transpose(0, 2, 1)); np.save(folder / 'owner.npy', np.array(owner))
    print('done', d.shape, len(owner), d.windows_dropped.sum(), flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
