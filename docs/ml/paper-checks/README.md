# Checks made for the two papers

Analyses that were added while the papers were written. The model comparisons themselves are in the other folders of `docs/ml/`. Everything here uses public data. The data files are not in the repository, and git ignores the `data/` and `models/` folders used below.

| Folder | Paper | What it holds |
|---|---|---|
| `dyslexia-devices/` | Dyslexia screening games across computers and tablets | plan, code, and result tables for the test between devices, the split of the loss, the question analysis and the learning curves |
| `eeg-leakage/` | The weakest evidence decides | plan, code and results of the swapped-label check on the EEG data, and the code of the paper's figures |

The plans were written before the first runs. Analyses added after seeing results are listed under their own headings in `dyslexia-devices/plan.md`. No plan was registered publicly.

## Dyslexia across devices

1. Download the data of Rello and others (2020) from https://www.kaggle.com/datasets/luzrello/dyslexia and put `Dyt-desktop.csv` and `Dyt-tablet.csv` in `dyslexia-devices/data/`.
2. Install numpy, pandas, scikit-learn, statsmodels, joblib and matplotlib.
3. In `dyslexia-devices/code/`, run:

| Script | Makes | In the paper |
|---|---|---|
| `transfer.py` | `transfer.csv` | Fig. 1, Table II |
| `post.py` (after `curve.py`) | `post.csv`, `paired_*.csv` | case mix, age bands, shared questions |
| `items.py`, `items2.py`, `ability.py` | `items.csv`, `items_ability.csv` | Table IV, Fig. 3 |
| `curve.py tablet`, `curve.py computer` | `curve_*.csv` | Table V, Fig. 4 |
| `curve_pooled.py tablet 0 20`, the same for `computer` | `pool_*.csv` | the "old and new children" way in Table V |
| `curve_age.py tablet`, the same for `computer`; `curve_band.py` | `curve_age_*.csv`, `curve_band.csv` | update by age, curves inside age bands |
| `review.py`, `review_pooled.py` | `review_*.csv` | joint intervals, weights, random forest, calibration (printed) |
| `sex.py` | `by_sex.csv` | girls and boys, equal false alarms |
| `figures_ieee.py` | the four figures | |

`speech_groups.py` makes the speech rows of the group table in the other paper. It needs rows of L2-ARCTIC, which are not in the repository because of their licence.

**A corrected mistake.** In the first run of `curve.py` the model on old and new children together had a much weaker penalty than the others. Those tables are kept as `first_run_with_weak_penalty_curve_*.csv`. `curve_pooled.py` repeats that way with the same penalty, and its rows replace the old ones in `curve_*.csv`. The other four ways did not change.

## Swapped labels on EEG

1. Download the children's EEG data as one csv file (source and licence in [`eeg-leakage/DATA_LICENSE.txt`](eeg-leakage/DATA_LICENSE.txt)).
2. In `eeg-leakage/code/`, run `load.py <file>`, then `prepare.py ../data`.
3. Run `leak.py <RF|EEGNet|CNNGRU> <child|window> <real|permuted> <number>`. `leak_nooverlap.py` does the same with windows that do not overlap.

Each run writes one small file to `results/`. The plan also asked for three runs with swapped labels for the CNN with GRU (`CNNGRU`). Only its two runs with the real labels are here.

`figures_springer.py` draws the figures of that paper from the tables in the other folders of `docs/ml/`. Its figures `evidence` and `rule` show the models as they were before [round five](../round-5/report.md), so the movement and speech rows are not the models now in the app.
