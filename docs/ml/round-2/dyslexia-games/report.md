# Dyslexia from a game-based test (second round): results

26 December 2026. Plan written before the locked test: [protocol.md](protocol.md).

## Result

Logistic regression wins, with a macro accuracy of 79% in development and **80% on 729 new children** (95% interval 76% to 85%, AUROC 0.87). The first round, with an eye tracker and 70 children, reached 61% on new children.

**This is at the 80% minimum and well short of the 90% target.** No model family did better: all seven land within a few points of each other and of the published result on this data (about 80%). That points to a limit in the data, not in the models.

**Part of that 80% does not come from the games.** In this study 25% of the Spanish-only children have a diagnosis but only 6% of the bilingual children, so the native-language answer already helps to separate the classes. The model also sees what is very probably a school record (`Otherlang`, see Data). With the game answers only, the same model scores 70% on the new children (AUROC 0.79); with age added, 75%. That is the honest figure for what the games measure.

**The model does not carry over to another device.** On 1,395 children from a separate tablet study the desktop model scores only 57%. A model trained on tablet children themselves reaches 69%, so the tablet answers can be learned, but each device needs its own model.

On the new children the winner finds 63 of 78 children with dyslexia (81%) and clears 80% of the others. Because only 1 child in 9 has dyslexia, 33% of its "dyslexia" calls are right.

## Data

[Rello and others, PLOS ONE 2020](https://doi.org/10.1371/journal.pone.0241687), data on Kaggle (DOI 10.34740/kaggle/dsv/1617514): a 15-minute online test of 32 game questions in Spanish. Desktop study: 3,644 children aged 7 to 17, 392 with a professional dyslexia diagnosis. Tablet study: 1,395 other children, 148 with a diagnosis. For each question: clicks, right answers, wrong answers, score, and the shares of right and wrong clicks (worked out again, because the file's own columns are damaged). Plus age, sex, whether Spanish is the child's only native language, and a column named `Otherlang`. The data page does not explain it. It is very probably the paper's "language subject" answer: whether the child has ever failed a language subject at school.

| | Children | With dyslexia |
|---|---|---|
| Development (desktop) | 2,915 | 314 |
| Locked test (desktop) | 729 | 78 |
| Tablet study | 1,395 | 148 |

## Development scores

5-fold cross-validation, 3 repeats. Macro accuracy is the average of the share of children with dyslexia found and the share of children without it cleared. The cut-off never comes from the children being scored.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 78.8% (77%–81%) | 0.86 (0.84–0.88) | 0.65 | 0.436 | 80% | 78% | 31% |
| Support vector machine | 78.5% (76%–81%) | 0.87 (0.85–0.88) | 0.64 | 0.243 | 82% | 75% | 28% |
| Random forest | 77.8% (75%–80%) | 0.86 (0.84–0.88) | 0.67 | 0.266 | 74% | 82% | 33% |
| Gradient boosting | 79.2% (77%–81%) | 0.88 (0.86–0.90) | 0.67 | 0.362 | 78% | 80% | 32% |
| Small neural network | 75.2% (73%–77%) | 0.84 (0.82–0.86) | 0.64 | 0.256 | 71% | 79% | 29% |
| Question transformer | 77.0% (75%–79%) | 0.85 (0.83–0.87) | 0.62 | 0.455 | 80% | 73% | 27% |
| Blend of three | 79.4% (77%–81%) | 0.88 (0.86–0.90) | 0.65 | 0.455 | 82% | 77% | 30% |
| Age, sex and languages only | 68.8% (66%–71%) | 0.71 (0.68–0.74) | 0.58 | 0.602 | 64% | 73% | 22% |

## Locked test scores

729 new children from the desktop study, scored once.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 80.5% (76%–85%) | 0.87 (0.83–0.91) | 0.67 | 0.428 | 81% | 80% | 33% |
| Support vector machine | 78.5% (74%–83%) | 0.88 (0.85–0.91) | 0.64 | 0.233 | 81% | 76% | 29% |
| Random forest | 82.7% (78%–87%) | 0.90 (0.86–0.93) | 0.71 | 0.253 | 81% | 85% | 39% |
| Gradient boosting | 81.0% (76%–86%) | 0.89 (0.86–0.92) | 0.70 | 0.307 | 78% | 84% | 37% |
| Small neural network | 76.1% (72%–80%) | 0.83 (0.78–0.88) | 0.58 | 0.268 | 85% | 68% | 24% |
| Question transformer | 79.1% (75%–84%) | 0.88 (0.85–0.91) | 0.64 | 0.416 | 83% | 75% | 29% |
| Blend of three | 82.0% (78%–86%) | 0.90 (0.87–0.93) | 0.68 | 0.433 | 85% | 79% | 33% |
| Age, sex and languages only | 70.7% (65%–76%) | 0.75 (0.69–0.81) | 0.59 | 0.586 | 68% | 73% | 23% |

## Tablet study scores

1,395 children on another device, scored once with the desktop models. Many of them did not get every question; missing answers were filled with the typical desktop value.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 56.7% (54%–60%) | 0.69 (0.65–0.73) | 0.57 | 0.376 | 23% | 90% | 22% |
| Support vector machine | 52.8% (49%–57%) | 0.55 (0.51–0.61) | 0.42 | 0.343 | 56% | 49% | 12% |
| Random forest | 59.4% (56%–63%) | 0.71 (0.67–0.75) | 0.57 | 0.317 | 34% | 85% | 21% |
| Gradient boosting | 60.0% (56%–64%) | 0.63 (0.58–0.68) | 0.58 | 0.421 | 34% | 86% | 23% |
| Small neural network | 52.4% (50%–55%) | 0.67 (0.63–0.72) | 0.53 | 0.539 | 11% | 93% | 17% |
| Question transformer | 56.4% (53%–60%) | 0.63 (0.59–0.68) | 0.36 | 0.869 | 79% | 34% | 12% |
| Blend of three | 59.8% (56%–64%) | 0.69 (0.64–0.74) | 0.57 | 0.432 | 35% | 85% | 21% |
| Age, sex and languages only | 50.4% (49%–52%) | 0.46 (0.41–0.50) | 0.12 | 1.153 | 98% | 3% | 11% |

## Figures

![Macro accuracy and AUROC of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)

## Checks with the winner

| Group | Children | With dyslexia | Macro accuracy (95% interval) | AUROC |
|---|---|---|---|---|
| Age 7 to 9 | 293 | 27 | 81% (73%–88%) | 0.88 |
| Age 10 to 12 | 273 | 32 | 80% (72%–88%) | 0.87 |
| Age 13 to 17 | 163 | 19 | 80% (72%–87%) | 0.88 |
| Girls | 353 | 32 | 80% (73%–87%) | 0.86 |
| Boys | 376 | 46 | 80% (74%–86%) | 0.87 |
| Spanish-only children (winner, shared cut-off) | 189 | 51 | 65% (59%–71%) | 0.77 |
| Bilingual children (winner, shared cut-off) | 540 | 27 | 77% (68%–85%) | 0.84 |
| Tablet children missing only question 29 | 498 | 32 | 55% (50%–62%) | 0.66 |
| Tablet children missing more questions | 897 | 116 | 56% (52%–60%) | 0.65 |
| Trained and tested within the tablet study (gradient boosting, cross-validated) | 1395 | 148 | 69% (66%–73%) | 0.78 |
| Game answers only, no age, sex or language answers | 729 | 78 | 70% (64%–75%) | 0.79 |
| Game answers and age, no sex or language answers | 729 | 78 | 75% (70%–80%) | 0.83 |
| Spanish-only children: trained and tested within this group | 189 | 51 | 73% (66%–79%) | 0.81 |
| Bilingual children: trained and tested within this group | 540 | 27 | 81% (73%–87%) | 0.86 |

- **Winner.** Blend of three scored highest in development (79.4%), but the gap to the simpler logistic regression has a 95% interval of −0.01 to 0.02, which includes 0.
- **New children.** The best model on the locked test is random forest at 82.7%. The winner minus each other model: support vector machine −0.01 to 0.05, random forest −0.07 to 0.02, gradient boosting −0.05 to 0.03, small neural network −0.00 to 0.09, question transformer −0.04 to 0.06, blend of three −0.05 to 0.02.
- **Age, sex and languages alone** (the floor) score 69% in development and 71% on the locked children, but the game answers alone reach only about the same level (see the language answer below).
- **Better than luck.** With shuffled answers, 19 runs averaged 50% and reached 53% at most (p = 0.05).
- **Language answer.** "Spanish-only" means the family answered that Spanish is the child's only native language; the others are bilingual. The diagnosis rates (25% against 6%) suggest the two groups were recruited in different ways. Trained and tested inside one group, the model scores 73% for Spanish-only and 81% for bilingual children.
- **Published result.** The original paper reports 79.8% accuracy and ROC 0.873 with 10-fold cross-validation and all the answers, language included. Our 80.5% and 0.87 on locked children repeat it. The paper trained separate tablet models (61% to 77% by age group); it did not test the desktop model on tablets.
- **Why not higher?** The label is "has a diagnosis". Some children without one will have undiagnosed dyslexia, and a 15-minute test is noisy. The original authors reached the same level.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | The same kind: clicks, right and wrong answers per game question. The app does not have these 32 questions, and they are in Spanish. |
| Phone or computer? | The model must be trained on the device it will run on. The desktop model failed on tablets. |
| What would it take? | Build similar questions in English and Hindi, collect our own answers, and train again. This model cannot be moved across languages. |
| What could it safely show? | After that: "a reading check with a specialist may be worth it", never "has dyslexia". At this accuracy about 7 in 10 flags would be false alarms. |
| What must it not show? | A dyslexia label or score for a child. |
| Licence limit? | The Kaggle page states no licence; the paper is CC BY 4.0. Fine for research and a paper; ask the authors before product use. |

## What this adds for the paper

- A dyslexia screen from game answers alone, with no eye tracker, tested on new children.
- A second negative result: about 5 to 10 points of our score come from the background answers, not from the games. They probably reflect both how children were recruited and their school record.
- A clear negative result: a model trained on desktop answers fails on tablet answers, which published work on this data did not test.
- A like-for-like comparison of seven model families against the original paper's random forest, with honest cut-offs.
- Evidence that deeper models do not beat simple ones on this kind of data.

## Limits

- Spanish only. Ages 7 to 17.
- The diagnosis was reported by families and schools in an online study; nobody checked it.
- The tablet study differs in two ways at once (device and missing questions), so it cannot say which one breaks the desktop model.
- A first look on all desktop children was made before the split (see the plan).

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per child, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [model/winner.json](model/winner.json): the winner's inputs and how to use it
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors, which must stay with these files

The file with all the trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.
