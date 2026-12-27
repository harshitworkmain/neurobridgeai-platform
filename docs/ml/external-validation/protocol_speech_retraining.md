# Plan for the last speech retraining

Written on 27 December 2026 at 17:22 UTC, before the run. The remaining sentences were still being processed and no score of this run existed.

## What is already known

| Attempt | Trained on | Macro accuracy on L2-ARCTIC |
|---|---|---|
| 1. The model in the app | speechocean762 development speakers only | 53.4% on all 24 speakers at the app's cut-off (57.0% on the 12 test speakers below, with a cut-off from the other 12) |
| 2. First retraining | the same, plus the first 60 marked sentences of 12 L2-ARCTIC speakers | 78.5% on the 12 speakers it had not seen |

## This run, the last one

- Training data: speechocean762 development speakers plus **all** 150 marked sentences of the same 12 L2-ARCTIC speakers (the corpus's own "train" speakers, 2 per first language).
- Same network and settings as the model in the app (GRU over the sentence, 2 members, 14 passes, same seed). Nothing is tuned.
- Test: the same 12 L2-ARCTIC speakers that no attempt has seen in training (2 per first language, 60 sentences each), and the 125 locked speechocean762 speakers.
- **This is the last run whatever it scores.** The 12 test speakers are not used to choose anything. If the result is under 80% it is reported that way.

## Choices, made on the training side only

- **Which version is offered to the app.** Attempts 2 and 3 are compared on speakers held out of training in 4 folds (3 of the 12 added speakers and a quarter of the speechocean762 development speakers per fold; the held-out outside speakers are scored on their first 60 sentences in both versions). Attempt 3 is offered unless its held-out AUROC on the outside speakers is lower than attempt 2's, or its held-out AUROC on speechocean762 is lower by more than 0.01.
- **Cut-off.** One cut-off for the app: the value with the highest average of the two held-out macro accuracies (outside speakers, speechocean762 speakers). The children's cut-off is found as before, on held-out speechocean762 development children.

## What will be reported

- Macro accuracy and AUROC on the 12 test speakers and on the 125 locked speechocean762 speakers (and its children), with 95% intervals from resampling speakers, at the single cut-off. The score with a cut-off for each source is given beside it, because attempt 2 was first reported that way.
- All three attempts side by side.
- After retraining, L2-ARCTIC is a known source: its 12 test speakers are new people from the same source, not an outside dataset. The outside result for speech stays 53.4%, for the model as it was.
