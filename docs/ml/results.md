# Machine learning results

**One tournament is done: attention. No model passed, so none is used in the app.** Speech sounds have not been run. An empty cell means not run. Add a row for every run, also the poor ones.

| Tournament | Winner | Score on the study it learned from | Score on a new study | Used in the app |
|---|---|---|---|---|
| [Attention](#attention-first-tournament-adhd-label-or-not) | Logistic regression | AUROC 0.75 | AUROC 0.53, close to guessing | No |
| [Speech sounds](#speech-sounds-first-tournament-r-sound) | Not run | | | |

## Attention, first tournament (ADHD label or not)

Run on 25 December 2026. **Read the [full report](attention/report.md)** and the [plan written before training](attention/protocol.md).

Question: can reaction times and mistakes alone tell children with an ADHD label from children without one? In a new study, no.

Data: OpenNeuro ds002424 for learning (79 children, 35 with ADHD) and ds005899 as the locked test (61 children, 26 with ADHD). Both are CC0. AUROC runs from 0.50 (guessing) to 1.00 (perfect).

| Contender | Learning study, AUROC (95% interval) | Locked test, AUROC (95% interval) | Locked test, balanced accuracy | ADHD missed | False alarms |
|---|---|---|---|---|---|
| **Logistic regression (winner)** | 0.75 (0.63–0.85) | 0.53 (0.38–0.68) | 58% | 16 of 26 | 8 of 35 |
| Mixed-effects model | 0.76 (0.64–0.86) | 0.51 (0.35–0.66) | 47% | 17 of 26 | 14 of 35 |
| Support vector machine | 0.72 (0.62–0.81) | 0.53 (0.38–0.68) | 51% | 16 of 26 | 13 of 35 |
| Random forest | 0.73 (0.61–0.83) | 0.50 (0.35–0.66) | 50% | 14 of 26 | 16 of 35 |
| Gradient boosting | 0.69 (0.58–0.80) | 0.50 (0.35–0.66) | 51% | 16 of 26 | 13 of 35 |

The mixed-effects model scored slightly higher in the learning study, but the difference could be luck, so the simpler model wins.

![AUROC of every model, on the learning study and the locked test](attention/figures/1_auroc_all_models.png)

**What it means for the platform**

- The app must not show an ADHD score, risk or label.
- Star Catcher can show a child's own reaction time, steadiness and missed stars against their earlier rounds. One round is too short to judge a change, so average several.

**For the paper**

| Figure | Files |
|---|---|
| AUROC of every model | [png](attention/figures/1_auroc_all_models.png), [pdf](attention/figures/1_auroc_all_models.pdf) |
| ROC curves | [png](attention/figures/2_roc_curves.png), [pdf](attention/figures/2_roc_curves.pdf) |
| Confusion matrices | [png](attention/figures/3_confusion_matrices.png), [pdf](attention/figures/3_confusion_matrices.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](attention/figures/4_winner_detail.png), [pdf](attention/figures/4_winner_detail.pdf) |
| Group differences by measure | [png](attention/figures/5_group_differences.png), [pdf](attention/figures/5_group_differences.pdf) |
| Repeatability by measure | [png](attention/figures/6_repeatability.png), [pdf](attention/figures/6_repeatability.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](attention/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](attention/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](attention/tables/roc_points.csv) |
| Predictions for each child, by study code | [predictions.csv](attention/tables/predictions.csv) |
| Group difference and repeatability of each measure | [measures.csv](attention/tables/measures.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](attention/tables/not_sure_tradeoff.csv) |
| Checks on age, sex and boys only | [confound_checks.csv](attention/tables/confound_checks.csv) |

## Speech sounds, first tournament ("r" sound)

Data: PERCEPT-R, split by person. Scores come from the 42 people used to choose the winner.

| Contender | Balanced accuracy | Wrong sounds missed | False alarms | Calibration error | Children vs older speakers | Time per recording | Date |
|---|---|---|---|---|---|---|---|
| Logistic regression on audio features | | | | | | | |
| Gradient boosting | | | | | | | |
| CNN | | | | | | | |
| wav2vec2 | | | | | | | |
| WavLM | | | | | | | |
| Whisper | | | | | | | |

## Speech sounds, final test of the winner

Used once.

| Winner | Test | Balanced accuracy | With "not sure" allowed | Specialist-rated only | Date |
|---|---|---|---|---|---|
| | PERCEPT-R, 42 locked people | | | | |
| | A dataset it has never seen | | | | |

## Run log

| Date | Run | Data version and split | Settings | Result | Notes |
|---|---|---|---|---|---|
| 25 December 2026 | Attention tournament, five models | ds002424, 10 repeats of 5-fold cross-validation split by child. Locked test: ds005899 | Tuned inside each training part. [Code](attention/code/tournament.py), [versions](attention/code/requirements.txt) | Winner 0.75, then 0.53 on the locked test | [Report](attention/report.md) |
| 25 December 2026 | Attention, trained and tested inside the second study | ds005899, 3 repeats of 5-fold cross-validation | Same models | AUROC 0.41 to 0.59 | Run after the locked test. Did not affect the winner. [Numbers](attention/tables/within_second_study.json) |
| 25 December 2026 | Attention, comparison of basic measures only, no model | ds003500, 27 children, 12 with ADHD | Block averages | ADHD children were slower (Hedges g 0.99) and made more mistakes (0.86). Their speed did not vary more (-0.41, and the interval includes 0) | [Numbers](attention/tables/third_study.json) |
