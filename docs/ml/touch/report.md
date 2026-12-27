# Touch tournament: results

25 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

Random forest wins under the tie rule. It scored an AUROC of 0.73 in development and 0.71 on 23 new children, where 0.50 is guessing. It separates the youngest from the oldest children, but it cannot pick out 4-year-olds. **It is not exact enough to tell a family their child's "touch age".** The table of typical values by age is the more useful result for the app.

## Data

[Children's Touch Input](https://raduvatavu.usv.ro/projects/ChildrenTouchInput/) by Vatavu and others: 89 children and 30 adults, 4,069 trials on a phone and a tablet. Each person became 21 measures per device.

| | Age 3 | Age 4 | Age 5–6 | Total |
|---|---|---|---|---|
| Development | 21 | 23 | 22 | 66 |
| Locked test | 7 | 8 | 8 | 23 |

## Development scores

10 repeats of 5-fold cross-validation, split by child. AUROC is the average over repeats. The other columns use each child's average prediction.

| Model | AUROC (95% interval) | Log loss | Macro F1 | Accuracy | Two groups out |
|---|---|---|---|---|---|
| Linear model | 0.73 (0.65–0.80) | 0.854 | 0.60 | 61% | 1 |
| Support vector machine | 0.72 (0.65–0.78) | 0.858 | 0.62 | 64% | 1 |
| Random forest (winner) | 0.73 (0.65–0.80) | 0.863 | 0.55 | 55% | 1 |
| Gradient boosting | 0.67 (0.60–0.74) | 0.954 | 0.49 | 48% | 1 |
| Small neural network | 0.77 (0.69–0.84) | 0.799 | 0.61 | 62% | 1 |

## Locked test scores

23 new children from the same study, scored once. Guessing would be right for about 33%.

| Model | AUROC (95% interval) | Log loss | Macro F1 | Accuracy | Two groups out |
|---|---|---|---|---|---|
| Linear model | 0.70 (0.57–0.83) | 0.894 | 0.61 | 61% | 0 |
| Support vector machine | 0.72 (0.60–0.85) | 0.869 | 0.49 | 52% | 0 |
| Random forest (winner) | 0.71 (0.56–0.83) | 0.899 | 0.52 | 52% | 0 |
| Gradient boosting | 0.71 (0.53–0.85) | 0.940 | 0.46 | 48% | 2 |
| Small neural network | 0.72 (0.58–0.86) | 0.857 | 0.53 | 52% | 0 |

The five models cannot be told apart on the locked test.

## Figures

![AUROC of every model](figures/1_auroc_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices](figures/3_confusion_matrices.png)
![Winner in detail](figures/4_winner_detail.png)
![Typical values by age](figures/5_typical_values_by_age.png)
![Each measure: link with age and agreement between devices](figures/6_measures.png)

## Checks on the development children

| Check | AUROC (95% interval) |
|---|---|
| Phone only | 0.70 (0.63–0.77) |
| Tablet only | 0.79 (0.71–0.86) |
| Without completion counts | 0.72 (0.64–0.79) |
| Completion counts only | 0.58 (0.50–0.65) |
| Train on phone, test on tablet, new children | 0.74 (0.66–0.81) |
| Child or adult | 0.99 (0.97–1.00) |
| Only measures the app could supply | 0.72 (0.64–0.79) |

- **Tie rule.** The small neural network scored highest (0.77). Random forest is the simplest model whose gap to it could be zero (95% interval 0.00 to 0.08). The linear model averaged slightly higher than random forest (0.731 against 0.728), but its gap to the neural network was consistently above zero (0.01 to 0.06), so the rule passed over it. This is a narrow win.
- **Better than luck.** None of 99 runs with shuffled ages matched the real score (p = 0.01).
- **Girls and boys.** The winner scored 0.82 for 30 girls and 0.65 for 36 boys. The intervals overlap, so this may be chance, but it needs checking on more children.
- **By age group on the locked test.** AUROC was 0.80 for age 3, 0.49 for age 4 and 0.82 for age 5–6.
- The check using only measures the app could supply was added after the locked test.

## What changes with age

Older children tap closer to the target, aim more evenly and drag with less wobble. On the phone, the middle value for tap distance from the target fell from 32 pixels at age 3 to 23 at age 4 and 18 at age 5–6. Full values are in `tables/typical_values_by_age.csv`.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | Partly. Bubble Pop saves how far a tap is from the centre, and Trace Trail saves the finger's path with times. The app has no double-tap or two-finger game, and its shapes differ from this study. |
| What can the app safely show? | The child's own tap accuracy and tracing steadiness over time. A gentle "typical for this age" range is possible later, after checking it on the app's own games. |
| What must it not show? | A touch age, a delay, or a sign of any condition. The study has no children labelled with motor difficulties. |
| Licence limit? | The page offers the data for research. Its licence file allows reuse if the notice is kept, and does not mention commercial use. Ask the authors before using it in a paid product. |

The winner's inputs, scaling and settings are in [model/winner.json](model/winner.json). The file with all five trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.

## Limits

- The locked test has only 23 children, so its intervals are wide. They come from the same study, so this does not show the model works elsewhere.
- Ages are given only in whole groups, and the oldest group covers 5 to 6 years.
- A tap that did not move was recorded as one point with no length, so "time the finger moved" is not how long the finger was down.
- The order of trials was lost by the authors, so practice effects cannot be studied.
- 13 of 327,843 touch points lay outside the screen and were removed.
- Adults are numbered 100–129 in the folders and 101–130 in the list. Their gender was therefore not used. Children's numbers match.
- Average values by age were printed for all children, including the 23 locked ones, before training. One measure was dropped because it was always zero. No other measure or setting was changed because of them.

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per child, checks, measures, typical values by age (time measures are on a log scale)
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [DATA_LICENSE.txt](DATA_LICENSE.txt): the dataset's licence notice, which must stay with these files

## Added on 27 December 2026: macro accuracy and what came after

This report was written before macro accuracy (the average of the accuracy on each class) became the project's main score.

- Macro accuracy, with the cut-off chosen on the development people: **51.8% over the age groups on 23 new children for the winner, the random forest (54.9% in development)**.
- Round two (`../round-2/touch-child-or-adult/`) changed the question to child or adult on the same data and is the model in the app: 31 of 31 new people.
- All models side by side, with the latest numbers: `../README.md`.
