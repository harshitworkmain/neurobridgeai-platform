# Dyslexia from a game-based test on tablets (third round): results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

Logistic regression wins, with a macro accuracy of 71% in development and **75% on 279 new tablet children** (95% interval 66% to 83%, AUROC 0.84). This is under the 80% minimum. The desktop model of round two scored 57% on tablet children, so a tablet model of its own is clearly better, but it stays below the desktop result (80.5%).

**No model family came close to 80%.** In development all eight land between 69% and 73%, apart from the small neural network (54%). The original paper reports 61% to 77% for tablet models by age group. The tablet study is smaller (1,395 against 3,644 children) and most children did not get every question, so there is less to learn from.

**Adding the 3,644 desktop children did not help** (71% in development, 72% locked). The two versions of the test do not measure the same thing closely enough to pool.

**Here the score does come from the games.** With game answers only, the same model scores 76% on the locked children, the same as with age, sex and language answers. On desktop the background answers carried about 10 points. On tablets they add nothing: 96% of children gave the same native-language answer.

On the new children the winner finds 23 of 29 children with dyslexia (79%) and clears 71% of the others. Because 1 child in 10 has dyslexia, 24% of its "dyslexia" calls are right.

## Data

The tablet study of [Rello and others, PLOS ONE 2020](https://doi.org/10.1371/journal.pone.0241687), data on Kaggle (DOI 10.34740/kaggle/dsv/1617514): 1,395 Spanish-speaking children aged 7 to 17, 148 with a diagnosis. Per question: clicks, right answers, wrong answers, score, and the shares of right and wrong clicks. Plus age, sex, native language, and the column `Otherlang`, which is very probably whether the child has failed a language subject at school. Which questions a child got depended on age: nobody got question 29, a quarter did not get eight others, and two thirds did not get four more.

| | Children | With dyslexia |
|---|---|---|
| Development | 1,116 | 119 |
| Locked test | 279 | 29 |

## Development scores

5-fold cross-validation, 3 repeats. The cut-off never comes from the children being scored.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 71.0% (66%–75%) | 0.78 (0.73–0.82) | 0.60 | 0.520 | 67% | 75% | 24% |
| Support vector machine | 69.3% (65%–73%) | 0.77 (0.72–0.81) | 0.57 | 0.290 | 69% | 70% | 21% |
| Random forest | 71.5% (67%–75%) | 0.79 (0.74–0.83) | 0.59 | 0.298 | 71% | 72% | 23% |
| Gradient boosting | 70.4% (67%–74%) | 0.77 (0.72–0.81) | 0.55 | 0.438 | 75% | 66% | 21% |
| Small neural network | 54.0% (51%–58%) | 0.58 (0.53–0.62) | 0.37 | 0.364 | 69% | 39% | 12% |
| Question transformer | 73.1% (69%–77%) | 0.78 (0.74–0.83) | 0.59 | 0.538 | 76% | 70% | 23% |
| Blend of three | 69.6% (65%–73%) | 0.79 (0.74–0.83) | 0.57 | 0.580 | 68% | 71% | 22% |
| Gradient boosting with desktop children added | 71.0% (67%–75%) | 0.78 (0.73–0.82) | 0.57 | 0.387 | 73% | 69% | 22% |
| Age, sex and languages only | 64.6% (60%–69%) | 0.68 (0.62–0.73) | 0.52 | 0.604 | 65% | 64% | 18% |

## Locked test scores

279 new tablet children, scored once.

| Model | Macro accuracy (95% interval) | AUROC (95% interval) | Macro F1 | Log loss | Found (recall) | Other class right | Calls that are right (precision) |
|---|---|---|---|---|---|---|---|
| Logistic regression (winner) | 75.1% (66%–83%) | 0.84 (0.75–0.92) | 0.59 | 0.532 | 79% | 71% | 24% |
| Support vector machine | 70.0% (61%–79%) | 0.81 (0.72–0.89) | 0.56 | 0.268 | 72% | 68% | 21% |
| Random forest | 73.4% (64%–82%) | 0.81 (0.71–0.90) | 0.60 | 0.292 | 72% | 74% | 25% |
| Gradient boosting | 73.1% (65%–80%) | 0.80 (0.71–0.88) | 0.53 | 0.464 | 86% | 60% | 20% |
| Small neural network | 64.0% (56%–71%) | 0.71 (0.61–0.80) | 0.43 | 0.311 | 83% | 45% | 15% |
| Question transformer | 69.3% (59%–78%) | 0.76 (0.64–0.86) | 0.56 | 0.559 | 69% | 70% | 21% |
| Blend of three | 74.2% (65%–82%) | 0.83 (0.74–0.91) | 0.62 | 0.588 | 72% | 76% | 26% |
| Gradient boosting with desktop children added | 71.8% (64%–78%) | 0.81 (0.71–0.90) | 0.53 | 0.401 | 83% | 61% | 20% |
| Age, sex and languages only | 61.9% (52%–72%) | 0.67 (0.56–0.78) | 0.51 | 0.648 | 59% | 65% | 16% |

## Figures

![Macro accuracy and AUROC of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)

## Checks with the winner

| Group or check (locked tablet children) | Children | With dyslexia | Macro accuracy (95% interval) | AUROC |
|---|---|---|---|---|
| Age 7 to 8 | 66 | 11 | 65% (59%–72%) | 0.81 |
| Age 9 to 11 | 113 | 12 | 78% (64%–88%) | 0.89 |
| Age 12 to 17 | 100 | 6 | 63% (45%–85%) | 0.80 |
| Girls | 136 | 14 | 75% (62%–87%) | 0.84 |
| Boys | 143 | 15 | 75% (64%–85%) | 0.83 |
| Game answers only, no age, sex or language answers | 279 | 29 | 76% (68%–83%) | 0.84 |
| Game answers and age, no sex or language answers | 279 | 29 | 76% (68%–83%) | 0.84 |
| Desktop model without sex and language answers (gradient boosting), on the locked tablet children | 279 | 29 | 55% (48%–62%) | 0.60 |
| Desktop model with all answers (gradient boosting), on the locked tablet children | 279 | 29 | 68% (61%–75%) | 0.71 |

- **Winner.** Question transformer scored highest in development (73.1%), but the gap to the simpler logistic regression has a 95% interval of −0.01 to 0.06, which includes 0.
- **New children.** The best model on the locked test is logistic regression at 75.1%. The winner minus each other model: support vector machine 0.01 to 0.11, random forest −0.03 to 0.08, gradient boosting −0.04 to 0.07, small neural network 0.03 to 0.19, question transformer 0.01 to 0.13, blend of three −0.03 to 0.07, gradient boosting with desktop children added −0.01 to 0.07.
- **Age.** The middle age band does best (78%); the youngest and oldest are weaker (65% and 63%), with only 6 to 12 children with dyslexia per age band in the locked test, so these figures are rough.
- **Why the desktop model failed on tablets.** The plan guessed it was the language answer. It is not only that: a desktop model without sex and language answers scores 55% on these children, and with all answers 68%. The game answers themselves behave differently on a tablet.
- **Age, sex and languages alone** (the floor) score 65% in development and 62% on the locked children.
- **Better than luck.** With shuffled answers, 19 runs averaged 51% and reached 55% at most (p = 0.05).

## Use in the platform

| Question | Answer |
|---|---|
| Standing in the platform | Advisory only, as Pranay decided for the dyslexia head. |
| Does the app collect the inputs? | The same kind (clicks, right and wrong answers per question), once the app rebuilds these questions. They are in Spanish. |
| Which model for which device? | This one for tablets and phones, the round-two model for computers. Use the "game answers only" form of each, so that nothing depends on how the Spanish studies recruited. |
| What could it safely show? | "A reading check with a specialist may be worth it." About 3 in 4 flags are false alarms at this accuracy. |
| What must it not show? | A dyslexia label or score for a child. |
| Licence limit? | The Kaggle page states no licence; the paper is CC BY 4.0. Ask the authors before product use. |

## Limits

- Under the 80% minimum, and the data offers no clear way to raise it: eight model families and the larger desktop study were tried.
- Spanish only. The diagnosis was reported by families and schools.
- 29 locked children with dyslexia: the locked score can move 8 points either way.
- These children were looked at once in round two (see the plan), so they are not untouched.

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per child, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- `model/`: the fitted models and how to use the winner
