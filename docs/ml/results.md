# Machine learning results

**Two tournaments are done, attention and touch. No model is used in the app.** Speech sounds have not been run. An empty cell means not run. Add a row for every run, also the poor ones.

| Tournament | Winner | Score in development | Score on the locked test | Used in the app |
|---|---|---|---|---|
| [Attention](#attention-first-tournament-adhd-label-or-not) | Logistic regression | AUROC 0.75 | AUROC 0.53 on a new study, close to guessing | No |
| [Touch](#touch-first-tournament-which-age-group) | Random forest | AUROC 0.73 | AUROC 0.71 on new children from the same study | No. Not exact enough |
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

## Touch, first tournament (which age group)

Run on 25 December 2026. **Read the [full report](touch/report.md)** and the [plan written before training](touch/protocol.md).

Question: can taps and drags alone tell whether a child is 3, 4, or 5 to 6 years old? Partly. The models separate the youngest from the oldest, but cannot pick out 4-year-olds.

Data: Children's Touch Input, 89 children. 66 for development and 23 locked. Both groups come from the same study, so this does not show that a model works elsewhere. Guessing gives an AUROC of 0.50 and an accuracy of about 33%.

| Contender | Development, AUROC (95% interval) | Locked test, AUROC (95% interval) | Locked test, accuracy | Locked test, macro F1 |
|---|---|---|---|---|
| Linear model | 0.73 (0.65–0.80) | 0.70 (0.57–0.83) | 61% | 0.61 |
| Support vector machine | 0.72 (0.65–0.78) | 0.72 (0.60–0.85) | 52% | 0.49 |
| **Random forest (winner)** | 0.73 (0.65–0.80) | 0.71 (0.56–0.83) | 52% | 0.52 |
| Gradient boosting | 0.67 (0.60–0.74) | 0.71 (0.53–0.85) | 48% | 0.46 |
| Small neural network | 0.77 (0.69–0.84) | 0.72 (0.58–0.86) | 52% | 0.53 |

The small neural network scored highest in development. Random forest is the simplest model whose gap to it could be luck, so it wins, but narrowly. On the locked test the five cannot be told apart.

![AUROC of every model, in development and on the locked test](touch/figures/1_auroc_all_models.png)

**The useful part: typical values by age.** Older children tap closer to the target and drag with less wobble. Middle value of all 89 children, and of 30 adults:

| | Age 3 | Age 4 | Age 5–6 | Adult |
|---|---|---|---|---|
| Tap distance from target, phone | 32 px | 23 px | 18 px | 13 px |
| Tap distance from target, tablet | 37 px | 29 px | 23 px | 18 px |
| Drag wobble, phone (share of the path) | 7.8% | 5.1% | 3.7% | 3.0% |
| Drag wobble, tablet (share of the path) | 4.9% | 3.2% | 2.7% | 2.2% |

**What it means for the platform**

- The app must not show a "touch age", a delay or a sign of any condition.
- Bubble Pop and Trace Trail can show a child's own tap accuracy and steadiness over time.
- These typical values cannot be shown to families yet. The app's games have other shapes and sizes, so a range must first be checked on them.
- Ask the authors before using the data in a paid product.

**For the paper**

| Figure | Files |
|---|---|
| AUROC of every model | [png](touch/figures/1_auroc_all_models.png), [pdf](touch/figures/1_auroc_all_models.pdf) |
| ROC curves | [png](touch/figures/2_roc_curves.png), [pdf](touch/figures/2_roc_curves.pdf) |
| Confusion matrices | [png](touch/figures/3_confusion_matrices.png), [pdf](touch/figures/3_confusion_matrices.pdf) |
| Winner: ROC by age, calibration, "not sure" | [png](touch/figures/4_winner_detail.png), [pdf](touch/figures/4_winner_detail.pdf) |
| Typical values by age | [png](touch/figures/5_typical_values_by_age.png), [pdf](touch/figures/5_typical_values_by_age.pdf) |
| Each measure: link with age, and agreement between phone and tablet | [png](touch/figures/6_measures.png), [pdf](touch/figures/6_measures.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](touch/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](touch/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](touch/tables/roc_points.csv) |
| Predictions for each child, by study number | [predictions.csv](touch/tables/predictions.csv) |
| Typical values by age | [typical_values_by_age.csv](touch/tables/typical_values_by_age.csv) |
| Link with age and agreement between devices | [measures.csv](touch/tables/measures.csv) |
| Every measure for each person and device | [measures_by_device.csv](touch/tables/measures_by_device.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](touch/tables/not_sure_tradeoff.csv) |
| Checks on device, sex, completion and adults | [checks.csv](touch/tables/checks.csv) |

Keep the [dataset's licence notice](touch/DATA_LICENSE.txt) with these files.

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
| 25 December 2026 | Touch tournament, five models | Children's Touch Input, 66 children, 10 repeats of 5-fold cross-validation split by child. Locked test: 23 other children of the same study | Tuned inside each training part. [Code](touch/code/tournament.py), [versions](touch/code/requirements.txt) | Winner 0.73, then 0.71 on the locked test | [Report](touch/report.md) |
| 25 December 2026 | Touch, only the measures the app could supply | The 66 development children, 5 repeats | Random forest | AUROC 0.72 | Run after the locked test. Did not affect the winner. [Numbers](touch/tables/checks.csv) |
