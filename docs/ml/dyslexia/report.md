# Dyslexia reading tournament: results

25 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

Logistic regression wins, with an AUROC of 0.94 in development and 0.78 on 18 new children, where 0.50 is guessing. **Timing the reading did just as well without any eye-movement measures: 0.95 in development and 0.89 on the new children.** In this dataset, eye movements added nothing that could be shown beyond how long the child took to read.

## Data

[ETDD70](https://zenodo.org/records/13332134) (CC BY 4.0): 70 Czech children aged 9–10, 35 with dyslexia. Each read syllables, a meaningful text and a made-up-word text. Development used 52 children (26 with dyslexia) and the locked test 18 (9 with dyslexia).

## Development scores

10 repeats of 5-fold cross-validation, split by child. AUROC is the average over repeats. The other columns use each child's average prediction and a cut-off of 0.5.

| Model | AUROC (95% interval) | Log loss | Macro F1 | Accuracy | Dyslexia found | Wrongly flagged |
|---|---|---|---|---|---|---|
| Logistic regression (winner) | 0.94 (0.88–0.99) | 0.279 | 0.88 | 88% | 21 of 26 | 1 of 26 |
| Support vector machine | 0.94 (0.87–0.99) | 0.298 | 0.90 | 90% | 22 of 26 | 1 of 26 |
| Random forest | 0.92 (0.83–0.98) | 0.345 | 0.86 | 87% | 21 of 26 | 2 of 26 |
| Gradient boosting | 0.91 (0.83–0.97) | 0.334 | 0.83 | 83% | 21 of 26 | 4 of 26 |
| Small neural network | 0.93 (0.85–0.98) | 0.308 | 0.86 | 87% | 21 of 26 | 2 of 26 |
| Sequence network (CNN) | 0.93 (0.85–0.98) | 0.332 | 0.85 | 85% | 20 of 26 | 2 of 26 |
| Stopwatch only | 0.95 (0.87–1.00) | 0.309 | 0.88 | 88% | 22 of 26 | 2 of 26 |

## Locked test scores

18 new children from the same study, scored once. Guessing would be right for 50%.

| Model | AUROC (95% interval) | Log loss | Macro F1 | Accuracy | Dyslexia found | Wrongly flagged |
|---|---|---|---|---|---|---|
| Logistic regression (winner) | 0.78 (0.52–0.95) | 0.542 | 0.66 | 67% | 5 of 9 | 2 of 9 |
| Support vector machine | 0.85 (0.64–1.00) | 0.457 | 0.67 | 67% | 6 of 9 | 3 of 9 |
| Random forest | 0.81 (0.58–0.98) | 0.530 | 0.72 | 72% | 6 of 9 | 2 of 9 |
| Gradient boosting | 0.83 (0.58–1.00) | 0.630 | 0.72 | 72% | 7 of 9 | 3 of 9 |
| Small neural network | 0.84 (0.63–0.98) | 0.475 | 0.77 | 78% | 5 of 9 | 0 of 9 |
| Sequence network (CNN) | 0.86 (0.63–1.00) | 0.489 | 0.71 | 72% | 5 of 9 | 1 of 9 |
| Stopwatch only | 0.89 (0.70–1.00) | 0.427 | 0.72 | 72% | 7 of 9 | 3 of 9 |

With 18 children, one child changes accuracy by about 6 points. The models cannot be ranked on this test.

"Stopwatch only" is logistic regression on the three reading times. The times come from the eye tracker's record of time spent on the text, which should be close to what a stopwatch would give.

## Figures

![AUROC of every model](figures/1_auroc_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices](figures/3_confusion_matrices.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)
![Group differences by measure](figures/5_group_differences.png)
![Reading time by task](figures/6_reading_time.png)

## Checks on the development children

| Check | AUROC (95% interval) |
|---|---|
| Only syllables | 0.90 (0.80–0.97) |
| Only text | 0.96 (0.92–0.99) |
| Only made up words | 0.89 (0.80–0.96) |
| Without reading time and number of fixations | 0.94 (0.87–0.99) |

- **Winner.** Logistic regression scored highest and is also the simplest, so the tie rule was not needed.
- **Eye movements against the stopwatch.** The 95% interval of the difference is -0.05 to 0.05, so neither is shown to be better.
- **Without reading time and number of pauses** the score stays high. Longer pauses and more jumps back carry much of the same information as slow reading.
- **Better than luck.** None of 99 runs with shuffled labels matched the real score (p = 0.01).
- **Recording order.** The highest child numbers all belong to children with dyslexia, which could mean they were recorded later. The winner found 79% of these 19 children and 86% of the 7 with earlier numbers. It is not relying on late recording, but the check is small.

## Why the locked score is lower

With 9 children in each group, a few unusual readers move the score a lot. The intervals of the two scores overlap (0.88–0.99 and 0.52–0.95), so this may be chance, or the development score may be a little too hopeful.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | No. The winner needs an eye tracker. None of the 14 games is a timed reading task either. |
| Could the app do something similar? | Yes, possibly. A short timed read-aloud task needs only a screen and a clock. |
| What could it safely show? | The child's own reading time on texts of matched difficulty, over time. |
| What must it not show? | A dyslexia score or label. This study covers one age group and one language. |
| Licence limit? | None that blocks use. CC BY 4.0 requires credit to the authors. |

The file with all the trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again. The winner's and the stopwatch model's inputs, scaling and weights are in [model/winner.json](model/winner.json).

## Limits

- The study is small and all children are Czech and aged 9–10. English and Hindi are written differently, so results may not carry over.
- Slow reading is commonly part of how dyslexia is identified. Reading time may score well partly for that reason. The dataset page does not say how the diagnosis was made.
- The locked children come from the same study, so this does not show the models work elsewhere.
- Middle values of the dataset's summary columns were looked at for all 70 children before training.
- The CNN was trained with one fixed setting. A tuned network might do better, but 52 children is very few for one.

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per child, checks, measures, "not sure" trade-off
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors, which must stay with these files

## Added on 27 December 2026: macro accuracy and what came after

This report was written before macro accuracy (the average of the accuracy on each class) became the project's main score.

- Macro accuracy, with the cut-off chosen on the development people: **61.1% on 18 new children (90.4% in development; reading time alone: 72.2%)**.
- Round two (`../round-2/dyslexia-games/`, desktop) and round three (`../round-3/dyslexia-tablet/`) use the larger game data and are the models in the app, as advice only.
- All models side by side, with the latest numbers: `../README.md`.
