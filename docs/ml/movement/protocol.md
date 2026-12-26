# Movement tournament: protocol

Written on 26 December 2026, before any model was trained. The number of recordings per activity, per child and their lengths had been looked at for all children.

**Question.** Can a model tell from upper-body movement alone what a child is doing: taking turns in a game, imitating someone, or following someone's gaze and pointing (joint attention)?

**What this cannot answer.** The data has no label for whether a movement was copied correctly. So this head recognises the activity; it does not score how well the child moves.

**Data.** DREAM (CC BY-NC-SA 4.0, non-commercial): 3,121 recordings of 61 autistic children aged 2 to 6 in therapy with a robot or with a therapist, as ten 3D body points and a head direction. 2,797 recordings of 56 children have an activity label. 104 of these are left out because the child was seen for under 10 seconds or badly tracked, leaving 2,693: 1,861 turn-taking, 437 imitation and 395 joint attention.

**Inputs.** Up to six 10-second pieces spread over each recording, at 10 frames a second. Body points are measured from the neck and divided by shoulder width, so the place in the room and the child's size are not given away. Recording length, robot or therapist, difficulty level, child number and autism test scores are never used.

**Locked test.** 14 children, drawn at random with seed 2026 among those with all three activities, scored once after the winner is chosen.

**Development data.** The other 42 children.

**Contenders.**

1. Logistic regression on 95 simple movement measures (position, spread, speed, hands raised, stillness)
2. Distance matching: dynamic time warping to the most similar training pieces
3. Random forest on the movement measures
4. LSTM
5. Temporal CNN
6. Graph network that follows the joints of the body
7. Small transformer

Models 4 to 7 read the body points directly, with one fixed setting each and mirrored copies in training. A recording's answer is the average over its pieces.

**Choosing the winner.** 5-fold cross-validation split by child, 3 repeats. Models 1 to 3 are tuned inside each training part. Main score: AUROC averaged over the three activities, each against the other two (0.5 is chance, 1.0 is perfect), with intervals from resampling children. If a simpler model cannot be told apart from the best one (the 95% interval of the difference includes 0), the simpler model wins. Order of simplicity: 1 to 7 as listed.

**Final answer.** Turn-taking is far more common, so each chance is divided by how common the activity is in training before the most likely one is picked.

**Baseline.** Recording length alone, because the activities differ in length. The models do not see it.

**Checks.** Without head direction; one 10-second piece instead of six; robot and therapist sessions, including training on one and testing on the other; boys and girls; younger and older children; labels shuffled within each child.

**Also reported.** Confusion matrices, macro F1, log loss, per-activity precision and recall, calibration, "not sure" trade-off.
