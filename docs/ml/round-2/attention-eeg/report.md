# Attention from EEG (second round, paper only): results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

EEGNet (CNN on raw EEG) wins, with a macro accuracy of 78% in development and **70% on 30 new children** (95% interval 54% to 85%, AUROC 0.73). This is under the 80% minimum. The highest model in development was CNN with GRU on raw EEG at 81% (80% on the new children). Round one, from game behaviour, reached 54% on a new study.

**Split by child, every model family here lands between 61% and 81% in development.** Published scores on this data vary widely. Two studies that also keep children apart report 82% ([T-GARNet](https://www.mdpi.com/2227-7390/13/24/4026)) and 93%, or 99% with data augmentation ([ADHDeepNet, a preprint](https://arxiv.org/html/2509.08779v1)). Not every paper says how it split the data. If windows are split at random, a model is tested on children it trained on, which can raise the score. We have not measured how much on this data.

On the new children the winner finds 13 of 15 children with ADHD and clears 8 of 15 without.

## Data

Nasrabadi and others, IEEE DataPort 2020 (DOI 10.21227/rzfh-zn36), single-file copy on Kaggle (danizo/eeg-dataset-for-adhd): 121 children aged 7 to 12, 61 with ADHD diagnosed by a psychiatrist and 60 without. 19 EEG channels at 128 Hz while the child counted characters in pictures; 62 to 338 seconds per child. After cleaning: 8,222 four-second windows.

| | Children | With ADHD |
|---|---|---|
| Development | 91 | 46 |
| Locked test | 30 | 15 |

## Development scores

5-fold cross-validation split by child, 3 repeats. The cut-off never comes from the children being scored.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression | 61.2% (53%–70%) | 0.68 (0.57–0.78) | 0.61 | 0.645 | 59% | 64% | 62% |
| Support vector machine | 61.2% (54%–68%) | 0.68 (0.55–0.77) | 0.59 | 0.659 | 62% | 60% | 61% |
| Random forest | 62.2% (54%–70%) | 0.74 (0.63–0.82) | 0.62 | 0.603 | 67% | 57% | 62% |
| Gradient boosting | 68.5% (60%–76%) | 0.77 (0.66–0.85) | 0.68 | 0.575 | 72% | 64% | 68% |
| Channel links (logistic regression) | 72.5% (63%–81%) | 0.83 (0.73–0.90) | 0.72 | 0.499 | 78% | 67% | 71% |
| EEGNet (CNN on raw EEG) (winner) | 78.4% (72%–85%) | 0.85 (0.78–0.92) | 0.78 | 0.577 | 80% | 77% | 78% |
| CNN with GRU on raw EEG | 80.6% (73%–87%) | 0.90 (0.82–0.96) | 0.81 | 0.552 | 83% | 79% | 80% |
| Recording length only | 61.7% (53%–70%) | 0.66 (0.53–0.77) | 0.61 | 0.642 | 48% | 76% | 67% |

## Locked test scores

30 new children, scored once.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression | 56.7% (40%–73%) | 0.58 (0.37–0.79) | 0.57 | 0.713 | 53% | 60% | 57% |
| Support vector machine | 53.3% (35%–72%) | 0.55 (0.30–0.77) | 0.53 | 0.727 | 60% | 47% | 53% |
| Random forest | 63.3% (50%–77%) | 0.59 (0.37–0.81) | 0.60 | 0.678 | 93% | 33% | 58% |
| Gradient boosting | 63.3% (48%–79%) | 0.55 (0.31–0.77) | 0.61 | 0.739 | 87% | 40% | 59% |
| Channel links (logistic regression) | 70.0% (56%–83%) | 0.64 (0.41–0.83) | 0.68 | 0.663 | 93% | 47% | 64% |
| EEGNet (CNN on raw EEG) (winner) | 70.0% (54%–85%) | 0.73 (0.50–0.91) | 0.69 | 0.769 | 87% | 53% | 65% |
| CNN with GRU on raw EEG | 80.0% (66%–93%) | 0.81 (0.60–0.96) | 0.80 | 0.807 | 93% | 67% | 74% |
| Recording length only | 60.0% (42%–78%) | 0.62 (0.39–0.83) | 0.60 | 0.674 | 60% | 60% | 60% |

## Figures

![Macro accuracy and AUROC of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)

## Checks with the winner

| Group (development children) | Children | With ADHD | Macro accuracy (95% interval) | AUROC |
|---|---|---|---|---|
| Shorter recordings (under the median length) | 45 | 17 | 80% (69%–89%) | 0.90 |
| Longer recordings | 46 | 29 | 79% (68%–88%) | 0.83 |

- **Winner.** CNN with GRU on raw EEG scored highest in development (80.6%), but the gap to the simpler EEGNet (CNN on raw EEG) has a 95% interval of −0.02 to 0.06, which includes 0.
- **New children.** The best model on the locked test is CNN with GRU on raw EEG at 80%. With 30 children one child is 3 points, so the order of the models there means little.
- **Recording length alone** (the floor) scores 62% in development and 60% on the locked children. Children with ADHD took longer over the task (155 against 125 seconds on average), so part of any score on this data can come from the task, not the brain signal. The three simplest band-power models do no better than this floor. The networks see fixed 4-second windows and cannot read the length directly.
- **Better than luck.** With shuffled answers, 19 runs averaged 49% and reached 61% at most (p = 0.05).

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | No. The app cannot record EEG, and should not ask families to. |
| What is it for? | The paper only: seven model families compared on one public EEG set, with children kept apart. |
| What must it not show? | Anything about ADHD for a child. |
| Licence limit? | IEEE DataPort open access (CC BY). |

## What this adds for the paper

- A like-for-like comparison of seven model families on a public ADHD EEG set with children kept apart.
- Together with round one: neither game behaviour (54%) nor a short EEG gives an ADHD answer good enough to show a family.

## Limits

- One clinic, one device, 121 children. No second EEG study was used to test on.
- 30 locked children give intervals of about 15 points either way.
- Each network used one fixed setting, chosen in advance; EEGNet was trained once per fold, not as an ensemble, to fit the processor time.

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per child, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [model/winner.json](model/winner.json): the winner's inputs and how to use it
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors, which must stay with these files

The file with all the trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.
