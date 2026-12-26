"""Development runs only (cached), started while the locked speakers' measures are still being worked out."""
import sys
from pathlib import Path
import joblib, numpy as np
import tournament as t
folder, out = Path(sys.argv[1]), Path(sys.argv[2]); d, A, names = t.load(folder); F = t.context_table(d, A); y = d.wrong.to_numpy(); dev = np.flatnonzero(d.part == 'train')
with joblib.Parallel(n_jobs=int(sys.argv[3])) as pool:
    for n in [m for m in t.SIMPLEST_FIRST + [t.FLOOR] if m != t.BLEND]:
        saved = out / f"cv_{n.split(' (')[0].replace(' ', '_')}.npz"
        if not saved.exists():
            import time; s = time.time(); P, Fo = t.cross_validate(n, d, A, F, dev, y, pool); np.savez(saved, P=P, F=Fo)
            C = t.honest_calls(y[dev], P, Fo); print(n, round(time.time() - s), 's', 'macro accuracy', round(float(np.mean([((c[y[dev] == 1] == 1).mean() + (c[y[dev] == 0] == 0).mean()) / 2 for c in C])), 4), flush=True)
