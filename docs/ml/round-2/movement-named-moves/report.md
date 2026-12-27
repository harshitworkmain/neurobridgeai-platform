# Movement, second round: which named move is being done? Results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

Logistic regression wins. On 8 new children it names the move correctly with a macro accuracy of **91% over all 11 moves and 94% when it chooses among the moves of the clip's own group** (development: 85% and 89%). That meets the 90% target. The first round, on other data, reached 69% for three therapy activities.

**The deeper models did better still on the new children.** The GRU network reaches 97% and the small transformer 96%, and the small transformer's lead over logistic regression there is larger than chance (its interval excludes 0; the GRU's just touches it). Logistic regression is the winner only because the rule set in advance prefers the simplest model when development cannot separate them, and 24 development children could not. The small transformer was highest in development (90.5%) and is the one I recommend carrying forward.

The within-group score is the honest one for the app: the app knows which game is on, so the model only has to tell that game's moves apart. The weakest moves on the new children are frog pose (58%) and drumming (89%).

## Data

[MMASD](https://github.com/Li-Jicheng/MMASD-A-Multimodal-Dataset-for-Autism-Intervention-Analysis) (Li and others, 2023): 1,693 clips of 32 autistic children aged 5 to 12 in play therapy, as 3D body points (24 per person) that the authors made from video. Three clips had nobody who could be followed for long enough, which leaves 1,690. The paper describes 1,315 clips. We do not know why the shared files hold more.

| | Children | Clips | People followed |
|---|---|---|---|
| Development | 24 | 1,319 | 3,936 |
| Locked test | 8 | 371 | 1,162 |

Three groups of children did three sets of moves: robot (arm swing, body swing, chest expansion, squat, drumming), rhythm (drumming, maracas forward shaking, maracas shaking, sing and clap) and yoga (frog, tree, twist). Each clip shows the child with one or more therapists, and the files do not say who is who, so a clip's answer is the average over the people in it.

## Development scores

5-fold cross-validation split by child, 3 repeats. Macro accuracy is the average over the moves of the share of clips named correctly. Guessing gives 9% over all moves and about 26% within a group.

| Model | Macro accuracy, all 11 moves (95% interval) | Macro accuracy within the group (95% interval) | Accuracy | Macro F1 | AUROC | Log loss |
|---|---|---|---|---|---|---|
| Logistic regression (winner) | 84.5% (79%–92%) | 88.6% (84%–94%) | 85% | 0.84 | 0.97 | 0.725 |
| Random forest | 79.4% (73%–87%) | 82.7% (78%–89%) | 85% | 0.82 | 0.96 | 0.855 |
| Gradient boosting | 81.1% (76%–87%) | 83.8% (80%–89%) | 85% | 0.83 | 0.97 | 0.597 |
| GRU network | 89.1% (84%–94%) | 91.2% (87%–95%) | 90% | 0.89 | 0.98 | 0.536 |
| Temporal CNN | 85.9% (81%–91%) | 89.0% (84%–94%) | 87% | 0.85 | 0.98 | 0.700 |
| Graph network | 83.0% (78%–89%) | 86.1% (82%–91%) | 85% | 0.83 | 0.97 | 0.817 |
| Small transformer | 90.5% (85%–95%) | 92.9% (89%–97%) | 91% | 0.90 | 0.98 | 0.506 |
| Clip length and number of people only | 9.1% (6%–14%) | 24.5% (20%–30%) | 8% | 0.06 | 0.46 | 2.542 |

## Locked test scores

8 new children (3 robot, 3 rhythm, 2 yoga), scored once.

| Model | Macro accuracy, all 11 moves (95% interval) | Macro accuracy within the group (95% interval) | Accuracy | Macro F1 | AUROC | Log loss |
|---|---|---|---|---|---|---|
| Logistic regression (winner) | 91.3% (87%–96%) | 93.7% (88%–98%) | 91% | 0.90 | 0.99 | 0.605 |
| Random forest | 89.3% (82%–95%) | 89.3% (82%–95%) | 94% | 0.92 | 1.00 | 0.706 |
| Gradient boosting | 91.6% (86%–97%) | 91.9% (86%–97%) | 95% | 0.93 | 0.99 | 0.406 |
| GRU network | 97.2% (93%–100%) | 97.6% (94%–100%) | 97% | 0.97 | 1.00 | 0.389 |
| Temporal CNN | 95.2% (89%–97%) | 95.9% (90%–98%) | 95% | 0.94 | 1.00 | 0.564 |
| Graph network | 94.6% (88%–97%) | 95.9% (91%–98%) | 90% | 0.92 | 1.00 | 0.698 |
| Small transformer | 96.4% (94%–99%) | 96.5% (94%–99%) | 97% | 0.96 | 1.00 | 0.394 |
| Clip length and number of people only | 24.8% (18%–29%) | 38.9% (31%–44%) | 17% | 0.14 | 0.70 | 2.291 |

## The winner, move by move (within the group)

| Move | Group | Development | Locked test |
|---|---|---|---|
| Arm swing | Robot | 88% | 93% |
| Body swing | Robot | 86% | 91% |
| Chest expansion | Robot | 88% | 100% |
| Squat | Robot | 72% | 100% |
| Drumming | Robot and rhythm | 89% | 89% |
| Maracas forward shaking | Rhythm | 94% | 100% |
| Maracas shaking | Rhythm | 90% | 100% |
| Sing and clap | Rhythm | 72% | 100% |
| Frog pose | Yoga | 99% | 58% |
| Tree pose | Yoga | 99% | 100% |
| Twist pose | Yoga | 97% | 100% |

## Figures

![Macro accuracy of every model](figures/1_macro_accuracy_all_models.png)
![Confusion matrices of the winner](figures/2_confusion_matrices_winner.png)
![Each move](figures/3_each_move.png)
![ROC curves of the winner](figures/4_roc_curves_winner.png)
![Checks](figures/5_checks.png)

## Checks

| Check on the development children | Children | Clips | Macro accuracy, all moves | Within the group (95% interval) |
|---|---|---|---|---|
| Robot group | 8 | 544 | 81% | 87% (78%–95%) |
| Rhythm group | 8 | 460 | 80% | 84% (76%–93%) |
| Yoga group | 8 | 315 | 97% | 98% (97%–99%) |
| Clips marked y | 23 | 512 | 89% | 92% (84%–99%) |
| Clips marked n | 24 | 483 | 81% | 86% (81%–92%) |
| Clips marked i | 24 | 324 | 87% | 91% (87%–96%) |
| Only the person seen longest in each clip | 24 | 1319 | 74% | 80% (74%–86%) |
| Clips split at random, so the same children are in training and test (inflated on purpose) | 24 | 1319 | 94% | 95% (93%–97%) |

- **Clips marked y, n or i.** Each clip's file name ends in one of these letters. The data page does not say what they mean, so they are reported as they are.
- **Winner.** Small transformer scored highest in development (90.5%), but the gap to the simpler logistic regression has a 95% interval of −0.00 to 0.11, which includes 0.
- **New children.** On the locked test, the winner minus each other model (all 11 moves): random forest −0.03 to 0.08, gradient boosting −0.04 to 0.05, GRU network −0.10 to −0.00, temporal CNN −0.08 to 0.04, graph network −0.06 to 0.02, small transformer −0.08 to −0.01.
- **Random split.** When clips are split at random, so that the same children are in training and test, the same model scores 94% (95% within the group) against 85% (89%) with children kept apart. Published work on this data uses both kinds of split. [One study](https://www.preprints.org/frontend/manuscript/e77cfe8b75c37c00f9d47ffd89d5acef/download_pub) that tried both, on 2D points and ten moves, reports 95% at random and 90% with sessions kept apart.
- **Clip length and number of people alone** (the floor) score 9% over all moves and 24% within the group, so the models are not just reading the setting.
- **Better than luck.** With answers shuffled within each child, 9 runs averaged 24% and reached 25% at most (p = 0.10, the smallest possible with 9 runs). That is far above the 9% of pure guessing because the three groups look different, so a model can still tell which group's moves to guess from; it matches guessing within a group.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | No. The app uses the camera only as a mirror and saves no body points. |
| Could it? | Yes, with a public body-tracking tool that runs in the browser, so no video leaves the device. The model must then be tested again, because those body points differ from the ones in this data. |
| What could it safely show? | In Copy Cat: "that looked like the move" as encouragement, with the therapist's own mark kept as the record. |
| What must it not show? | An autism score, or a judgement of how well a child moves. Nobody marked quality in this data. |
| Licence limit? | Not stated on the download page; the paper is CC BY-NC-SA. Research and a paper are fine; ask the authors before product use. |

## Limits

- The model names the move. It does not know whether the child, or only the therapist beside the child, did it. A copy check needs the child alone in view.
- All children are autistic, 27 of 32 are boys, and each group was filmed in its own setting.
- 8 locked children (2 of them in the yoga group), so the intervals are wide. Frog pose fell to 58% on them after 99% in development.
- Averaging over everyone in the clip matters: with only the person seen longest the score falls to 74%. Therapists doing the move beside the child help the model.
- The moves of this study are not the moves of Copy Cat. The method carries over; the trained model does not.
- Each network used one fixed setting, chosen in advance.

## Files

- `tables/`: all metrics, metrics by move, confusion matrices, ROC points, predictions per clip, checks, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [model/winner.json](model/winner.json): the winner's inputs and how to use it
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors, which must stay with these files

The file with all the trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.
