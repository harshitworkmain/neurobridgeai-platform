# Round 5: retraining for people and data the models have not seen

27 December 2026. Plan: [`protocol.md`](protocol.md), written before any training of this round. All numbers are macro accuracy (the average of the accuracy on each class); intervals are 95% intervals from resampling people.

## In short

- **Is it overfitting?** Partly, and it differs by model. Eye tracking and movement fit their training people far better than new people (training 99% and 96%, cross-validation 87% and 84%). That is overfitting, and for movement this round halves it. Speech, dyslexia and attention show something else: a small gap between training and cross-validation, then a large drop on data from another source. That is a change of population, recording or task, and more data from the same source cannot fix it. Story fits its training stories barely better than new ones (77% and 75%); its limit is the task itself.
- **Movement, new model.** Trained with varied copies of every clip. Outside squat clips: 89% named right (was 76%). Locked children: 93% (was 91%). The fresh outside test failed for the old and the new model alike: clapping in short film clips is named right in 11% and 4% of clips, which is chance.
- **Touch from taps alone, new model.** With how long the finger stays down and how far it slides: phone 87% in cross-validation and 89% on locked people (was 77% and 72%); tablet 80% and 89% (was 71% and 87%). The bubble game has to save the lift-off of each tap for this.
- **Story, new model.** The app's model combined with a word-counts model: 76.5% in cross-validation (was 74.7% with the same procedure), 75.8% on the locked stories (was 73.7%). The gain on the locked stories is within its own uncertainty.
- **Eye tracking, no new model.** One new idea was tested on the development people and failed: a personal calibration on the network's inner numbers scores 72% to 83% where today's calibration scores 87%. The locked adults were not scored again. A public set of unseen webcam people exists (WEyeDS, 54 people) but is given out on request only.
- **Not retrained.** Speech (closed after three reported attempts), dyslexia and attention (no new public data and no new idea).
- **Against the goals set before round 1** (90% target, 80% minimum): movement and touch from taps on phones are now above 80% at every level that could be measured except the clapping clips; touch from taps on tablets reaches 80% in cross-validation; story stays under 80%.

## Part A: is it overfitting?

Four numbers per model: the model scored on the people it was fitted on (training), cross-validation by person, new people from the same source (locked test), and an outside dataset where one exists. The reading rule was fixed in the plan: a gap of more than 5 points between training and cross-validation is overfitting; a small gap with a large drop on the outside dataset is a change of population.

![Four levels of evidence](figures/1_four_levels_of_evidence.png)

| Model in the app | Training | Cross-validation | New people | Outside dataset | Training minus cross-validation | Reading |
|---|---|---|---|---|---|---|
| Speech sounds (before 27 December) | 95.4% | 91.4% | 90.9% | 53.4% (L2-ARCTIC) | 4.0 | Not overfitting. The drop is a change of speakers and of what the annotators mark. |
| Speech, trained again: speechocean762 | 95.7% | 89.3% | 87.4% | none left | 6.4 | Some overfitting; cross-validation and new speakers agree. |
| Speech, trained again: L2-ARCTIC | 80.7% | 76.0% | 79.1% | none left | 4.7 | Not overfitting. |
| Movement (in the app) | 96.0% | 84.2% | 90.8% | 76% squats, 11% clapping | 11.8 | Overfitting to the training children. |
| Movement (new) | 91.2% | 84.9% | 92.9% | 89% squats, 4% clapping | 6.3 | About half the gap is gone. |
| Touch, taps and drags (tablet) | 95.5% | 91.9% | 100% | none exists | 3.6 | Not overfitting. |
| Touch, taps and drags (phone) | 94.7% | 89.9% | 97.8% | none exists | 4.8 | Not overfitting. |
| Touch, taps alone (tablet, in the app) | 77.3% | 71.1% | 87.0% | none exists | 6.2 | Slight overfitting; mostly too little information in two inputs. |
| Touch, taps alone (phone, in the app) | 81.8% | 76.7% | 72.0% | none exists | 5.1 | The same. |
| Dyslexia games (computer) | 83.4% | 75.6% | 75.8% | 51.3% (tablet study) | 7.8 | Some overfitting, but cross-validation and new children agree. The outside drop is the change of device. |
| Dyslexia games (tablet) | 76.2% | 68.0% | 74.5% | 58.3% (computer study) | 8.2 | The same. |
| Story parts | 77.1% | 74.7% | 73.7% | none exists | 2.4 | Not overfitting. The limit is the task: a second human rater agrees with the first only a little better. |
| Eye tracking (webcam) | 98.6% | 87.4% | 75.9% | 37.4% (phones and tablets) | 11.2 | Overfitting to the 33 training people. Needs more people. |
| Attention (game) | 70.7% | 64.3% | none | 46.5% (second study) | 6.4 | Slight overfitting; the outside drop is another game and another group of children. |

Notes on the table. The movement numbers here are scored the way the app scores (no depth for where the body is in the room), so the locked 90.8% differs slightly from the 91.0% of the earlier report. The story cross-validation is 74.7% when its cut-off comes from other stories than the ones scored; the 75.4% of the earlier report took the cut-off from the same cross-validated chances. Table as csv: [`tables/four_levels.csv`](tables/four_levels.csv).

What this means for the paper. Pranay's guess was right for two heads (eye tracking, movement) and for a few points elsewhere. For speech, dyslexia and attention the weak outside results are not overfitting in the usual sense: the models hold up on new people from their own source and fail when the source changes. The speech retraining shows the remedy: speakers from the other source in training lifted the score on unseen speakers of that source from 53% to 79%.

## Part B: head by head

### Movement

The model in the app is a logistic regression on 139 measures of 13 body points, trained on 3D skeletons of 24 children (MMASD). In the app the points come from a phone or laptop camera, at any angle.

**What was tried.** The same model, fitted with six varied copies of every training clip next to the original: turned about the upright axis, leaned, depth stretched, a part of the clip, noise on the points, joints set a little off, legs not seen (drawn straight down, as the tracker does), an arm held still, left and right swapped. Three strengths. Travel through the room is given without depth in all of them, as the app supplies it.

**Chosen on the development children** (24 children, 1,319 clips, 5 folds by child, 3 repeats), scored as the app scores:

| Setting | Unvaried clips | Difference to the app's model | Strongly varied clips of the held-out children |
|---|---|---|---|
| The app's model | 84.2% (79 to 92) | | 16.9% |
| No variation, travel as in the app | 84.3% | +0.1 (-0.3 to +0.4) | 16.9% |
| Mild | 85.5% | +1.3 (-0.6 to +3.6) | 69.8% |
| **Strong** | **84.9% (80 to 92)** | +0.7 (-2.1 to +3.3) | **81.0%** |

The rule of the plan picks the strongest setting that is not worse on unvaried clips: strong. The second column of numbers shows how fragile the app's model is: once the clips of unseen children are turned, leaned and made noisy, it names 17% of them right, where the new model names 81%.

**Tests of the chosen model**, each scored once:

| Test | The app's model | New model |
|---|---|---|
| 8 locked children, 371 clips (third use of these children) | 90.8% (86 to 96) | 92.9% (88 to 96) |
| The same clips, strongly varied | 16.8% | 88.9% (83 to 93) |
| Outside: squats, 112 web clips of adults from 25 videos (UCF101; second use) | 76% named right among the app's 8 moves (59 to 91) | **89%** (81 to 96) |
| Outside, fresh: clapping, 130 film clips from 30 sources (HMDB51; never scored before) | 11% of the 90 clips the tracker could follow (4 to 19) | 4% (0 to 11) |

**The failure.** Neither model recognises clapping in the HMDB51 clips; guessing among 8 moves gives 12.5%. The clips are far from what the app records: a median of 2.6 seconds, 76 of the 90 followed clips show the upper body only, the tracker followed the body in only 6 of every 10 pictures, and 40 clips had too few followed pictures to be scored. But the 14 clips that show the whole body are all named wrong too. A likely reason is that "sing and clap" was learned from one setting only (the children and therapists of one study), so the model may know the posture of that setting more than the clapping itself. This is a real limit and belongs in the paper: outside its own study, the movement model is confirmed for squats only.

**File.** `../portable/movement/retrained/mp13-logistic.json`, same format, same 139 inputs and same classes as `../portable/movement/mp13-logistic.json`; it replaces that file with no code change.

### Touch from taps alone (child or adult)

The files in the app use two measures of where taps land (average miss and its spread). The plan was to try more measures and other model families on the 88 development people.

**What was tried**, cross-validation by person, 10 repeats ([`touch/tables/`](touch/tables/)):

| Measures | Phone | Tablet |
|---|---|---|
| A: the two of today, logistic regression | 76.7% | 71.1% |
| A with random forest or gradient boosting | 78.6%, 79.7% | 69.5%, 68.7% |
| B: seven more measures of where the taps land (typical and far misses, bias and spread in each direction) | 73.8% to 78.2% | 70.4% to 72.1% |
| C: B plus the lift-off (how long the finger stays down, how far it slides), logistic regression | 89.0% (+12.3; +2.4 to +22.3) | 76.8% (+5.8; -0.3 to +12.0) |
| D: A plus slide | 81.7% | 73.4% |
| **E: A plus hold time, its spread and slide (5 inputs)** | **86.9%** | **79.8%** |
| F: A plus hold time and its spread | 86.4% | 79.5% |
| G: hold time and its spread alone | 85.3% | 71.7% |

More about where the taps land (B) and other model families bring nothing. The lift-off brings the gain, and most of it comes from how long the finger stays down: children hold longer and less evenly. Over both devices together (the same 88 people used both), set E gains 9.5 points over today's files (2.4 to 16.3) and is level with the 12 measures of set C (+0.4; -2.4 to +3.1), so the smaller set E was chosen.

**Tests of the chosen model** on the 31 locked people (third use), scored once:

| | Cross-validation (88 people) | Locked (31 people) | Files in the app: cross-validation, locked |
|---|---|---|---|
| Phone | 86.9% (79 to 94) | 89.4% (73 to 100) | 76.7%, 72.0% |
| Tablet | 79.9% (72 to 87) | 89.1% (81 to 96) | 71.1%, 87.0% |

**Deviations from the plan, and cautions.** The plan left timing measures out, because the study and the app pace taps differently. How long the finger stays down is the length of one touch and not the pace of the task, so it was tried; this is a deviation and is named here. Sets D to G were added after sets A to C had been seen, all on the development people. And the study's taps were made on a still target, while the game's bubbles pop when touched: whether children hold their finger down as long in the game is not known. The app should treat the new files as tested on the study's task only.

**Decision for the app (27 December).** The new taps files stay out of the app for now. In Bubble Pop the bubbles move and pop as soon as the finger lands, so how long the finger stays down and how far it slides mean something different there than on the study's still target. The files remain a result for the paper, and would fit a game with still targets.

**Files.** `../portable/touch/retrained/phone-taps.json` and `tablet-taps.json`: same format as the files they replace, but 5 inputs instead of 2. The game must save, for every tap, when the finger lifted and how far it moved while down; the `input_notes` in the files give the exact formulas.

### Story

The app has one logistic regression per story part on counted measures. The first tournament tried seven model families and none was reliably better alone.

**What was tried**, on the 330 development stories, from the out-of-fold chances saved by the first tournament; the second-level model and all cut-offs were fitted on other stories than the ones scored:

| Combination | Cross-validation | Gain over the app's model |
|---|---|---|
| The app's model alone | 74.7% (72 to 77) | |
| Word counts alone | 74.4% | -0.3 (-2.5 to +1.8) |
| **The app's model + word counts** (both can run in the app's server) | **76.5%** (74 to 79) | **+1.7 (+0.1 to +3.5)** |
| Those two + sentence embeddings + two tree models | 78.1% | +3.4 (+1.6 to +5.2) |
| All seven, with BERT and the small language model (paper only) | 78.5% | +3.8 (+2.1 to +5.7) |

**Test of the chosen combination** on the 83 locked stories (third use), scored once: 75.8% (71 to 80), against 73.7% (69 to 78) for the app's model. The gain is 2.1 points (-1.9 to +6.0), so on 83 stories it cannot be told from no gain. Six of seven parts improve; "problem" gets worse (71% to 66%).

**Reading.** Models that look at different things (counts of story features, the words themselves) make different mistakes, and joining them helps a little. Even all seven together stay under 80%, in line with the first tournament's finding that the task is capped by how well two human raters agree.

**File.** `../portable/story/retrained/story-words.json`: the word-counts model for all seven parts (vocabulary of 2,311 terms, weights per part) and the weights that join it with the existing part files. The `how` list in the file gives the five steps; the six example stories are the ones already in the part files. This needs new code in the app's server (splitting the story into words and word pairs, then the sums in the `how` list); the existing part files stay in use.

### Eye tracking on computers

The model in the app is a small CNN on the two eye pictures and 10 head measures, followed by a personal calibration on 9 dots (a shift, stretch and slant of its answer). Part A shows it fits its 33 training people at 98.6% and unseen development people at 87.4%; the 11 locked adults gave 75.9%.

**Unseen webcam people.** One search was made. WEyeDS (University of Richmond, 54 people, desktop webcams, face and eye pictures with the dot looked at) is what a fresh test needs, but it is sent on request to an institutional email address, so it could not be used tonight. The wider-CNN lead of round 4 (81.5% on the 11 locked adults) therefore stays a lead, and those adults were not scored again.

**The one new idea** (added to the plan at 18:56 UTC, before it was run): keep the network, and for each person fit a ridge regression from the network's last hidden layer (96 numbers) and its answer to the screen point on that person's 9 calibration dots. Tested on the 33 development people in the same 5 folds by person as in round 3, with the network refitted per fold (the refit repeats the round-3 answers exactly):

| Personal calibration | 9 zones named right | Error | Difference to today's |
|---|---|---|---|
| Today's (shift, stretch and slant of the answer) | **87.4%** (82 to 93) | 4.6 cm | |
| Ridge on the inner numbers, strength 3 | 71.7% | 7.1 cm | -16.0 (-23.8 to -8.7) |
| strength 10 | 74.6% | 6.6 cm | -13.0 (-20.3 to -6.5) |
| strength 30 | 79.7% | 6.0 cm | -7.8 (-13.3 to -2.9) |
| strength 100 | 83.4% | 5.3 cm | -4.2 (-8.4 to -0.2) |

**It failed.** Every strength is worse than today's calibration, and the stronger the ridge (the closer to today's method), the smaller the loss. Nine dots are too few places on the screen to fit 96 numbers per person: the regression learns those nine places and does worse between them. Nothing changes in the app, and the locked adults were not scored.

**What would help.** Part A says the network itself is fitted too closely to 33 people. More people is the remedy; GazeCapture gave that in round 4 (80% on the locked adults without ever seeing a webcam), but its licence keeps those weights out of a public repository. A request for WEyeDS would give both more webcam people and a fresh test.

### Speech: closed

Three attempts are reported in [`../external-validation/report.md`](../external-validation/report.md): 53.4% as an outside test, 78.5% and 79.1% on 12 unseen speakers after retraining. Training again against the same 12 speakers would be tuning on a test set. A fresh outside set exists (EpaDB: 50 Spanish speakers from Argentina, CC BY-NC 4.0), but it could not be fetched from here: its GitHub repository needs Pranay's GitHub account to be linked and the Hugging Face copy needs a sign-in. It is the next step for speech.

### Dyslexia and attention: not retrained

- Dyslexia: both public datasets are already used. One model for both devices was tried in the outside-test work and brought nothing. The training-to-cross-validation gap of 8 points says a few points might be won with a stricter model, but the model's strength was already chosen by inner cross-validation, and the outside drop (to 51% and 58%) is a change of device that no setting of the model addresses.
- Attention: the two public studies do not carry over to each other (AUROC 0.53 both ways), and there is no third public study with the same kind of game.

## What changes for the app

| Head | File offered | Replaces | Cross-validation | Locked test | Outside | Code change needed |
|---|---|---|---|---|---|---|
| Movement | `portable/movement/retrained/mp13-logistic.json` | `portable/movement/mp13-logistic.json` | 84.9% (80 to 92) | 92.9% (88 to 96) | squats 89% (81 to 96); clapping 4% (0 to 11) | none |
| Touch, taps alone, phone | `portable/touch/retrained/phone-taps.json` | `portable/touch/phone-taps.json` | 86.9% (79 to 94) | 89.4% (73 to 100) | none exists | the bubble game saves each tap's lift-off; 5 inputs |
| Touch, taps alone, tablet | `portable/touch/retrained/tablet-taps.json` | `portable/touch/tablet-taps.json` | 79.9% (72 to 87) | 89.1% (81 to 96) | none exists | the same |
| Story | `portable/story/retrained/story-words.json` | adds to the seven part files | 76.5% (74 to 79) | 75.8% (71 to 80) | none exists | word-counts step in the server |
| Speech | `portable/speech-service/retrained/` (sent earlier) | the service's `gru.safetensors`, `gru.json`, `test/expected.json` | 76.0% and 89.3% | 79.1% (77 to 81) and 87.4% (84 to 89); children 82.2% | none left | none |

Decided for the app on 27 December: the new movement file goes in, with clapping as advice only; the story word-counts file goes in as advice only, because its gain is not clear on new children; the touch-taps files stay out (see the touch section); the speech file is in use with the one cut-off.

Whether the clapping result counts as movement's "another study" in the app's rule is a decision for the app: for squats the model is confirmed outside its study, for clapping it failed on film close-ups, and for the other six moves no outside clips exist.

## Honest notes

- Every locked set in this project has now been scored more than once. No choice in this round was made on a locked set, and each was scored once here for one chosen model, but they are no longer fresh. The only fresh test of the round is the clapping set, and it failed.
- The 75% line of the app was set after results were known. This report measures against the 80% minimum and 90% target set before round 1.
- Movement: the outside squat result is a second use of those clips. The first use (76%) is what prompted the retraining, so the 89% is partly a result of having seen that the old model was weak there. The method itself (varied copies) was chosen on development children only.
- Touch: the sets with hold time were a deviation from the plan, and whether the measure carries over from the study's tap task to the game is untested.
- Story: the gain on locked stories is not distinguishable from zero.

## Files

- `protocol.md`: the plan, with one dated addition for eye tracking.
- `tables/four_levels.csv`; `overfitting/`: training scores.
- `movement/tables/`: the choice on development children and the tests. `touch/tables/`: every measure set and family. `story/tables/`: combinations and the locked test by part. `eye-tracking/tables/`.
- `figures/`: `1_four_levels_of_evidence`, `2_before_and_after` (png and pdf).
- `code/`: every script of the round.
- Per-clip rows of the outside movement clips are in `../external-validation-rows-not-for-the-repo/movement_outside_clips_round5.csv`.

![Before and after](figures/2_before_and_after.png)

## Sources and licences

- HMDB51: Kuehne and others, ICCV 2011, CC BY 4.0; copy on Hugging Face `jili5044/hmdb51`; only the 130 clapping clips were fetched and no clip or picture is stored.
- UCF101: Soomro and others, 2012; clips not stored.
- MMASD (movement), Children's Touch Input (touch), USU Automated Narrative Analysis (story), WebGazer ETRA 2018 and MPIIFaceGaze (eye tracking): as in the earlier reports.
