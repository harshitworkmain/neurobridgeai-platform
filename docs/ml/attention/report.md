# Attention tournament: results

25 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

Logistic regression wins under the tie rule, but no model passed the locked test. Its AUROC fell from 0.75 in the study it learned from to 0.53 in a new study, where 0.50 is guessing. **It should not be used in the app to suggest ADHD.**

## Data

| Study | Use | Children | With ADHD | Trials used | Task |
|---|---|---|---|---|---|
| [ds002424](https://openneuro.org/datasets/ds002424) | Development | 79 | 35 | 50,778 | Working memory |
| [ds005899](https://openneuro.org/datasets/ds005899) | Locked test | 61 | 26 | 7,936 | Stop signal |
| [ds003500](https://openneuro.org/datasets/ds003500) | Comparison only | 27 | 12 | Block averages | Go/no-go and search |

All three are public domain (CC0). Rest trials and stop trials were left out. Each child became 16 measures of reaction time and mistakes.

## Development scores

10 repeats of 5-fold cross-validation, split by child. AUROC is the average over repeats. The other columns use each child's average prediction and a cut-off of 0.5.

| Model | AUROC (95% interval) | Log loss | Macro F1 | Accuracy | Sensitivity | Specificity | Brier |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 0.75 (0.63–0.85) | 0.606 | 0.69 | 71% | 51% | 86% | 0.207 |
| Mixed-effects model | 0.76 (0.64–0.86) | 0.604 | 0.69 | 71% | 54% | 84% | 0.201 |
| Support vector machine | 0.72 (0.62–0.81) | 0.616 | 0.68 | 70% | 57% | 80% | 0.212 |
| Random forest | 0.73 (0.61–0.83) | 0.608 | 0.68 | 68% | 63% | 73% | 0.210 |
| Gradient boosting | 0.69 (0.58–0.80) | 0.632 | 0.68 | 68% | 60% | 75% | 0.219 |

## Locked test scores

All 61 children, scored once. Always answering "no ADHD" would be right for 57% of them.

| Model | AUROC (95% interval) | Log loss | Macro F1 | Accuracy | Sensitivity | Specificity | Brier |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 0.53 (0.38–0.68) | 0.699 | 0.57 | 61% | 38% | 77% | 0.252 |
| Mixed-effects model | 0.51 (0.35–0.66) | 0.724 | 0.47 | 49% | 35% | 60% | 0.262 |
| Support vector machine | 0.53 (0.38–0.68) | 0.709 | 0.51 | 52% | 38% | 63% | 0.256 |
| Random forest | 0.50 (0.35–0.66) | 0.717 | 0.50 | 51% | 46% | 54% | 0.261 |
| Gradient boosting | 0.50 (0.35–0.66) | 0.714 | 0.51 | 52% | 38% | 63% | 0.260 |

## Figures

![AUROC of every model](figures/1_auroc_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices](figures/3_confusion_matrices.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)
![Group differences by measure](figures/5_group_differences.png)
![Repeatability by measure](figures/6_repeatability.png)

## Checks

- **Tie rule.** The mixed-effects model scored highest (0.756) and logistic regression 0.747. The 95% interval of the difference, -0.02 to 0.03, includes 0, so the simpler model wins.
- **Better than luck in the development study.** With labels shuffled 200 times, no shuffled run matched the real score (p = 0.005).
- **Boys only.** All 35 ADHD children in the development study are boys. With only its 65 boys, logistic regression still scored 0.74, so sex does not explain the result.
- **Age and sex alone** scored 0.67. Age alone scored 0.50.
- **Little signal in the second study.** Models trained and cross-validated inside ds005899 scored 0.41 to 0.59. This was run after the locked test and did not affect the winner.

## Why it probably failed

The measures that separate the groups differ by task. In the working-memory study, ADHD children made more mistakes and varied more in speed. In the stop-signal study these differences were small. The model seems to have learned how children with ADHD do on hard memory tasks, not a general sign of attention. This is an explanation that fits the data, not a proven cause.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | Partly. Star Catcher records reaction times, missed stars and wrong taps. It has no easier and harder part within a round, and only 24 stars a round. |
| What can the app safely show? | The child's own reaction time, how much it varies, and missed stars, compared with that child's earlier rounds. |
| What must it not show? | An ADHD score, risk or label. |
| Licence limit? | None from the data (CC0). |

Reaction-time variation had a run-to-run repeatability of 0.44 to 0.53, where 1 is perfect. These runs were longer than a Star Catcher round, so the app should average several rounds before showing a change.

The winner's inputs, scaling and weights are in [model/winner.json](model/winner.json). The file with all five trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.

## Limits

- The studies are small, so the intervals are wide.
- Diagnosis in the development study was reported by parents.
- Medication at the time of testing was not taken into account.
- Children were tested in a brain scanner, not at home.
- The two studies used different tasks. A locked test on the same task might score higher, but the app's games are different tasks too.
- Measures were centred and scaled within each study using all its children, without their labels.

## Files

- `tables/all_metrics.csv`: every metric for every model, including per-class precision and F1, average precision, calibration error, Matthews correlation and kappa
- `tables/`: confusion matrices, ROC points, predictions per child, measures, checks
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions

## Added on 27 December 2026: macro accuracy and what came after

This report was written before macro accuracy (the average of the accuracy on each class) became the project's main score.

- Macro accuracy, with the cut-off chosen on the development people: **54.1% on the second study (70.7% in development)**.
- No larger public data on play behaviour exists. On 27 December the reverse direction and a pooled fit were tried and stay at guess level on the second study: `../external-validation/`. The model is in the app as advice only.
- All models side by side, with the latest numbers: `../README.md`.
