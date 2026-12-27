# Movement tournament: results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

The temporal CNN wins, with an AUROC of 0.82 in development and 0.84 on 14 new children, where 0.50 is guessing. **It can tell which activity a child is doing from upper-body movement. It cannot say how well the child does it, because the data has no such label.** Imitation is easy to spot (0.94); joint attention is hard (0.74).

On the new children, logistic regression on simple movement measures did as well (0.84).

## Data

[DREAM](https://doi.org/10.5878/17p8-6k13) (CC BY-NC-SA 4.0, non-commercial): autistic children aged 2 to 6 in therapy with a robot or a therapist, recorded as ten 3D body points and a head direction. 2,693 recordings of 56 children were used: 2,013 of 42 children for development and 680 of 14 children for the locked test.

## Development scores

5-fold cross-validation split by child, 3 repeats. AUROC is each activity against the other two, averaged. Macro F1 and balanced accuracy use the average prediction for each recording.

| Model | AUROC (95% interval) | Turn-taking | Imitation | Joint attention | Log loss | Macro F1 | Balanced accuracy |
|---|---|---|---|---|---|---|---|
| Logistic regression | 0.81 (0.78–0.83) | 0.81 | 0.90 | 0.71 | 0.621 | 0.56 | 64% |
| Distance matching | 0.69 (0.67–0.71) | 0.68 | 0.81 | 0.58 | 0.776 | 0.40 | 46% |
| Random forest | 0.79 (0.76–0.81) | 0.79 | 0.89 | 0.68 | 0.647 | 0.51 | 61% |
| LSTM | 0.81 (0.79–0.83) | 0.81 | 0.91 | 0.73 | 0.630 | 0.56 | 65% |
| Temporal CNN (winner) | 0.82 (0.80–0.85) | 0.81 | 0.91 | 0.75 | 0.614 | 0.58 | 67% |
| Graph network | 0.81 (0.79–0.84) | 0.80 | 0.91 | 0.73 | 0.627 | 0.60 | 66% |
| Small transformer | 0.83 (0.80–0.85) | 0.81 | 0.92 | 0.75 | 0.608 | 0.58 | 68% |
| Recording length only | 0.75 (0.71–0.79) | 0.77 | 0.60 | 0.88 | 0.705 | 0.49 | 54% |

## Locked test scores

14 new children from the same study, scored once. Guessing gives a balanced accuracy of 33%.

| Model | AUROC (95% interval) | Turn-taking | Imitation | Joint attention | Log loss | Macro F1 | Balanced accuracy |
|---|---|---|---|---|---|---|---|
| Logistic regression | 0.84 (0.80–0.89) | 0.85 | 0.94 | 0.74 | 0.566 | 0.65 | 68% |
| Distance matching | 0.69 (0.64–0.74) | 0.67 | 0.87 | 0.53 | 0.756 | 0.41 | 44% |
| Random forest | 0.84 (0.80–0.87) | 0.84 | 0.94 | 0.73 | 0.602 | 0.59 | 66% |
| LSTM | 0.83 (0.79–0.87) | 0.84 | 0.95 | 0.71 | 0.595 | 0.61 | 68% |
| Temporal CNN (winner) | 0.84 (0.79–0.88) | 0.83 | 0.94 | 0.74 | 0.584 | 0.63 | 69% |
| Graph network | 0.83 (0.79–0.87) | 0.83 | 0.94 | 0.72 | 0.591 | 0.67 | 69% |
| Small transformer | 0.85 (0.81–0.88) | 0.84 | 0.95 | 0.75 | 0.573 | 0.62 | 69% |
| Recording length only | 0.71 (0.65–0.76) | 0.75 | 0.53 | 0.86 | 0.750 | 0.50 | 54% |

### The winner, activity by activity, on the locked test

| Activity | Recordings | AUROC | Precision | Found (recall) | F1 |
|---|---|---|---|---|---|
| Turn-taking | 472 | 0.83 | 87% | 67% | 0.76 |
| Imitation | 103 | 0.94 | 66% | 81% | 0.72 |
| Joint attention | 105 | 0.74 | 32% | 59% | 0.41 |

## Figures

![AUROC of every model](figures/1_auroc_all_models.png)
![ROC curves of the winner](figures/2_roc_curves_winner.png)
![Confusion matrices](figures/3_confusion_matrices.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)
![Checks](figures/5_checks.png)
![What differs between activities](figures/6_what_differs.png)

## Checks on the development children

| Check | Children | Recordings | AUROC (95% interval) |
|---|---|---|---|
| Robot sessions | 19 | 989 | 0.81 (0.77–0.84) |
| Therapist sessions | 23 | 1024 | 0.84 (0.80–0.86) |
| Assessment sessions | 39 | 384 | 0.80 (0.76–0.85) |
| Intervention sessions | 42 | 1629 | 0.83 (0.80–0.85) |
| Boys | 35 | 1591 | 0.84 (0.82–0.86) |
| Girls | 7 | 422 | 0.77 (0.71–0.83) |
| Under 4 and a half years | 20 | 870 | 0.84 (0.79–0.87) |
| 4 and a half years or older | 22 | 1143 | 0.82 (0.79–0.84) |
| Without head direction | 42 | 2013 | 0.79 (0.76–0.81) |
| Trained on robot, tested on therapist sessions | 23 | 1024 | 0.79 (0.76–0.83) |
| Trained on therapist, tested on robot sessions | 19 | 989 | 0.80 (0.76–0.83) |
| Up to six pieces, one round | 42 | 2013 | 0.83 (0.80–0.85) |
| Only one 10-second piece, one round | 42 | 2013 | 0.76 (0.73–0.79) |

- **Winner.** The small transformer scored highest (0.83). The simpler temporal CNN is within the tie rule (95% interval of the gap −0.01 to 0.01), so it wins. Logistic regression just misses it (0.01 to 0.03).
- **New children.** On the locked test, the CNN minus logistic regression is −0.04 to 0.02, so neither is shown to be better.
- **Recording length.** Length alone reaches 0.75, and it is better than any model at joint attention, whose sessions are short. The models never see the length.
- **Robot and therapist.** A model trained only on robot sessions still scores 0.79 on therapist sessions, and the other way round 0.80. So it does not depend on one setting.
- **Head direction** adds a little: without it the score is 0.79.
- **Ten seconds.** With one 10-second piece the score is 0.76, against 0.83 with up to six pieces.
- **Girls** score lower (0.77 against 0.84 for boys), but there are only 7 girls, and the intervals overlap.
- **Better than luck.** With labels shuffled within each child, 19 runs averaged 0.52 and reached 0.53 at most, against a real score of 0.83 (p = 0.05, the smallest possible with 19 runs).

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | No. The Face Mirror game shows children their own camera picture, but the app saves no body points. |
| Could it? | Yes, with a public body-tracking tool in the browser. A webcam estimates depth less well than the study's depth cameras, so the model would need testing again. |
| What could it safely show? | Nothing yet. In the app we already know which game is being played, so naming the activity adds little. |
| What would help Copy Cat? | A check of whether a move was copied. That needs our own labelled rounds: Copy Cat already saves copied, partly or not for each move. |
| What must it not show? | An autism score or label. All children in this study are autistic, so there is no comparison group. |
| Licence limit? | Yes. Non-commercial, and anything built on the data must be shared under the same licence. Fine for a paper, not for a paid product. |

## Limits

- This head names the activity only. It was the closest public data without a login, not a match for the "did the child copy it" question.
- The locked children come from the same study and rooms.
- All children are autistic, aged 2 to 6, and mostly boys.
- Turn-taking makes up 69% of recordings. Of the recordings the winner calls joint attention, only 32% really are.
- Each network used one fixed setting, chosen in advance.
- One child with only one activity and one with two are in the development group; the locked children all did all three.

## Files

- `tables/`: all metrics, metrics by activity, confusion matrices, ROC points, predictions per recording, checks, measures by activity, "not sure" trade-off
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [model/winner.json](model/winner.json): the winner's inputs and how to use it
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors and the licence, non-commercial and share alike, which must stay with these files

The file with the trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.

## Added on 27 December 2026: macro accuracy and what came after

This report was written before macro accuracy (the average of the accuracy on each class) became the project's main score.

- Macro accuracy, with the cut-off chosen on the development people: **68.7% on 14 new children for the winner, the temporal CNN (66.8% in development)**.
- Round two (`../round-2/movement-named-moves/`) asks a different question on other data (which of 11 named moves) and is the model in the app: 91% on 8 new children.
- All models side by side, with the latest numbers: `../README.md`.
