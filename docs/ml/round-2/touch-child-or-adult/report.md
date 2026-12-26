# Touch, second round: is a child or an adult playing? Results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

Logistic regression wins. It tells adults from children aged 3 to 6 with a macro accuracy of 95% in development and **100% on 31 new people** (AUROC 1.00). That meets the 90% target, on a small test. On the new people it found 8 of 8 adults and recognised 23 of 23 children.

The first round asked for a child's age group on the same data and reached 52%. The data cannot answer that question well, but it answers this one, and the app needs it: a round played by a parent would spoil the child's record.

## Data

[Children's Touch Input](https://raduvatavu.usv.ro/projects/ChildrenTouchInput/) by Vatavu and others: 89 children aged 3 to 6 and 30 adults, each on a phone and a tablet. Each person became 21 measures per device (42 in all). Development: 66 children and 22 adults. Locked test: 23 children and 8 adults.

## Development scores

5-fold cross-validation, 10 repeats. Macro accuracy is the average of the share of adults found and the share of children recognised. The cut-off never comes from the people being scored.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 95.0% (89%–99%) | 0.99 (0.98–1.00) | 0.96 | 0.086 | 91% | 99% | 97% |
| Nearest neighbours | 95.0% (90%–99%) | 0.99 (0.98–1.00) | 0.94 | 0.061 | 94% | 96% | 90% |
| Support vector machine | 95.2% (90%–99%) | 0.99 (0.98–1.00) | 0.96 | 0.085 | 91% | 99% | 97% |
| Random forest | 95.3% (88%–100%) | 0.98 (0.96–1.00) | 0.97 | 0.134 | 91% | 100% | 99% |
| Gradient boosting | 93.3% (86%–98%) | 0.97 (0.93–1.00) | 0.94 | 0.127 | 90% | 97% | 91% |
| Small neural network | 95.2% (90%–99%) | 1.00 (0.99–1.00) | 0.95 | 0.052 | 93% | 97% | 92% |
| Blend of three | 95.2% (88%–100%) | 0.99 (0.96–1.00) | 0.97 | 0.132 | 90% | 100% | 100% |
| Trials finished only | 89.8% (82%–96%) | 0.97 (0.93–0.99) | 0.88 | 0.301 | 88% | 92% | 78% |

## Locked test scores

31 new people, scored once.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 100.0% (100%–100%) | 1.00 (1.00–1.00) | 1.00 | 0.037 | 100% | 100% | 100% |
| Nearest neighbours | 100.0% (100%–100%) | 1.00 (1.00–1.00) | 1.00 | 0.013 | 100% | 100% | 100% |
| Support vector machine | 100.0% (100%–100%) | 1.00 (1.00–1.00) | 1.00 | 0.024 | 100% | 100% | 100% |
| Random forest | 100.0% (100%–100%) | 1.00 (1.00–1.00) | 1.00 | 0.087 | 100% | 100% | 100% |
| Gradient boosting | 100.0% (100%–100%) | 1.00 (1.00–1.00) | 1.00 | 0.029 | 100% | 100% | 100% |
| Small neural network | 100.0% (100%–100%) | 1.00 (1.00–1.00) | 1.00 | 0.007 | 100% | 100% | 100% |
| Blend of three | 100.0% (100%–100%) | 1.00 (1.00–1.00) | 1.00 | 0.078 | 100% | 100% | 100% |
| Trials finished only | 97.8% (93%–100%) | 0.99 (0.95–1.00) | 0.96 | 0.219 | 100% | 96% | 89% |

## Figures

![Macro accuracy and AUROC of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)

## Checks

| Check on the development people | Measures used | Macro accuracy (95% interval) | AUROC |
|---|---|---|---|
| Phone only | 21 | 96% (91%–99%) | 1.00 |
| Tablet only | 21 | 95% (88%–99%) | 0.99 |
| Only what the app can measure today | 16 | 95% (87%–100%) | 0.99 |
| Only what the app can measure today, phone only | 8 | 90% (83%–96%) | 0.99 |
| Taps only | 8 | 90% (82%–96%) | 0.94 |
| Drags only | 18 | 94% (86%–99%) | 0.99 |
| Adults against the oldest children only (5 to 6 years) | 42 | 95% (89%–99%) | 0.99 |

- **Winner.** Random forest scored highest in development (95.3%), but the gap to the simpler logistic regression has a 95% interval of −0.02 to 0.02, which includes 0.
- **New people.** All seven models got all 31 locked people right, so the locked test cannot tell them apart. The floor (trials finished only) got 30 of 31.
- **How sure is 31 of 31?** With 8 adults, 8 of 8 right still fits a true rate as low as 63%, and 23 of 23 children a true rate as low as 85% (exact 95% limits). The development score of 95% (89% to 99%) is the better guide.
- **One device is enough.** The app sees one device at a time. With the phone alone the score is 96%, with the tablet alone 95%.
- **What the app can measure today.** With only the 8 measures per device that the app's games already save, the score is 95% (90% on the phone alone).
- **Oldest children.** Against only the 5 to 6-year-olds, the score is 95%.
- **Better than luck.** With shuffled answers, 99 runs averaged 50% and reached 71% at most (p = 0.01).
- **Trials finished only** (the floor) scores 90%: adults finish every trial and many small children do not, so part of the signal is simply that.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | Partly. Tap and drag games save where and how the finger moved; the app has no double-tap or two-finger task. The check above shows the saved measures are enough. |
| What could it safely show? | A quiet flag for the therapist or parent: "this round may have been played by an adult". Flagged rounds can be left out of progress charts and later models. |
| What must it not show? | Anything about the child's ability or age. |
| Licence limit? | The data page asks only that the paper is cited. |

## Limits

- The children are 3 to 6 years old. The app's children are mostly older, and older children touch more like adults, so expect a lower score until it is tested on them. No public data for that age is free of a signed licence.
- The locked test has 31 people, so one mistake would move the score by several points.
- 30 adults from one lab, on two devices from 2015.
- The model saw a whole session of about 30 trials per device. One short game round holds fewer touches.
- The eight locked adults were part of two earlier quick looks (see the plan).

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per person, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [model/winner.json](model/winner.json): the winner's inputs and how to use it
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors, which must stay with these files

The file with all the trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.
