# Tests on outside datasets, and what they change

27 December 2026. Asked for by Pranay: cross-validation and a test on an outside dataset for every model, fewer limits where public data allows, and a clear line between models that count and models that only advise.

## In short

{{SPEECH_SHORT}}
- **Movement** has outside data for two of its eleven moves only. Squats in 112 web videos of adults are named right 75% of the time (9% by chance). Drumming at a drum kit is not recognised (20%).
- **Touch** and **story** have no outside dataset. This is a gap that public data cannot close today.
- **Dyslexia** does not carry over between devices: 51% to 59% on the other device's study. One model trained on both devices is as good as the two separate models but no better.
- **Attention** stays at guess level on the second study, in both directions.
- **Eye tracking**: models that never saw a webcam reach 80% on the webcam test people, which is good news for the method. The app's own webcam model does poorly on phones and tablets (37%).
- At 80% or more on new people: movement and touch with drags. {{SPEECH_COUNTS_LINE}} All others are under 80%.
- The app's own line was lowered to 75% by Pranay after these results. That is a setting of the app. The tournaments' 80% minimum and 90% goal were set before training and stay as they are in every report.

![Each model at three levels of evidence](figures/1_three_levels_of_evidence.png)

## The three levels

1. **Cross-validation by person.** The development people are split into folds. Nobody is in training and in test at the same time.
2. **New people from the same source.** People set aside before any training (the locked test) and scored once. Where a locked set was scored again for a later question, this report says so.
3. **Outside dataset.** People recorded by other researchers, with other equipment or another version of the task. The model has never seen any of it. A dataset that is added to training stops being an outside dataset from that moment.

All scores are macro accuracy (the share named right in each class, averaged over the classes) unless another score is named. Intervals are 95% and come from resampling people, not rows.

## The table

Each row is the model file that the app loads. Full table with intervals and the name of every test: `tables/three_levels.csv`.

| Model in the app | 1. Cross-validation by person | 2. New people, same source | 3. Outside dataset | At 80% or more? |
|---|---|---|---|---|
{{SPEECH_ROW}}
| Movement, 11 moves (logistic regression on 13 body points) | 84.1% (24 children) | 91.0% (8 children) | squats only: 75% of 112 clips of adults (76% among the app's 8 moves); drumming 20% | yes at level 2; the outside test covers one of the app's moves |
| Touch, child or adult, taps and drags on a tablet | 91.9% (88 people) | 100% (31 people) | none exists | yes |
| Touch, child or adult, taps and drags on a phone | 89.9% | 97.8% | none exists | yes |
| Touch, taps only (tablet, phone) | 71.1%, 76.7% | 87.0%, 72.0% | none exists | no |
| Dyslexia games on a computer (games and age) | 75.6% (2,915 children) | 75.8% (729 children) | 51.3% on 1,395 tablet children | no |
| Dyslexia games on a tablet (games and age) | 68.0% (1,116 children) | 74.5% (279 children) | 58.3% on 3,644 desktop children | no |
| Story, 7 parts (logistic regression) | 75.4% (330 stories) | 73.7% (83 stories) | none exists | no |
| Eye tracking with a webcam, 9 zones (small CNN) | 87.4% (33 adults) | 75.9% (11 adults) | 37.4% on 150 people on phones and tablets | no |
| Attention from a game (logistic regression) | 64.3% (79 children) | no children held out | 46.5% on 61 children of a second study | no |
| Attention from EEG (paper only, not in the app) | 78.4% (91 children) | 70.0% (30 children) | none exists | no |

## Model by model

{{SPEECH_SECTION}}

### Movement

**Outside data.** UCF101 (web videos of adults, collected at the University of Central Florida) has two of the model's eleven moves: body-weight squats (112 clips) and drumming (161 clips). No public dataset was found for the other nine moves, and none with children.

**How it was tested.** Every clip went through the app's own path: the body tracker the app uses, the same 64 moments, the same 139 measures, the same model file. The model chose among all eleven moves it knows.

**Result.**

| Shown | Clips the tracker could follow | Named right among 11 moves | Named right among the app's 8 moves | Named most often instead |
|---|---|---|---|---|
| Squat | 112 of 112 | 75% (59 to 90) | 76% (58 to 92) | Body swing |
| Drumming | 127 of 161 | 20% (6 to 38) | not asked in the app | Sing and clap |

![What the model named](figures/3_movement_outside_clips.png)

**Reading.** The squat result holds up reasonably on adults filmed from many angles in gyms and living rooms, which the model never saw (it was trained on 24 children recorded in therapy sessions). The drumming result does not carry over, and the reason is visible in the clips: UCF101 drumming is an adult seated at a drum kit, and the study's drumming is a child at a small drum toy. The app does not ask for drumming. The small transformer does no better (67% squats, 36% drumming), so the simpler model stays.

**What it cannot show.** Two moves are not a macro accuracy over eleven. The 91% on new children remains the only full test, on 8 children.

### Touch

**No outside dataset exists.** The other public children's touch set is the same study under another name, and the larger ChildCIdb needs a signed licence. The evidence stays at two levels: 88 people in cross-validation and 31 new people from the same study. The drag models are at 96% to 100% on the new people; taps alone are weaker and do not count.

### Dyslexia games

**Outside data that already existed.** The desktop study (3,644 children) and the tablet study (1,395 children) were collected separately with different versions of the test, so each is an outside dataset for the other's model.

| Model in the app | On new children of its own study | On the other study, never seen |
|---|---|---|
| Computer, all answers | 80.5% | 56.7% (AUROC 0.69) |
| Computer, games and age | 75.8% | 51.3% (AUROC 0.68) |
| Computer, games only | 69.5% | 55.1% (AUROC 0.68) |
| Tablet, all answers | 73.3% | 58.7% (AUROC 0.64) |
| Tablet, games and age | 74.5% | 58.3% (AUROC 0.63) |
| Tablet, games only | 74.5% | 58.4% (AUROC 0.63) |

The models still rank children better than chance on the other device (AUROC 0.63 to 0.69), but their cut-offs do not fit, so the yes or no answer is close to guessing.

**Attempt to reduce the limit: one model for both devices.** Trained on the development children of both studies (4,031) and tested on the locked children of each. Both locked sets had been scored before, so this is a further use of them.

| Model | Computer children (729) | Tablet children (279) |
|---|---|---|
| Each device's own model | 81.6% | 74.5% |
| One model for both, same weights | 81.0% | 72.9% |
| One model for both, with a marker for the device | 81.0% | 72.9% |
| One model for both, own weights per device where the data ask for it | 79.2% | 69.8% |

![Dyslexia across devices](figures/4_dyslexia_across_devices.png)

**Reading.** Once children of both devices are in training, one model serves both without loss. The 3,644 desktop children do not lift the tablet result, though. The limit that remains is the tablet study itself (74% to 75%), and the fix already in the app (a model per device, none on phones) is the right one. Nothing needs to change. (The own-model figures here differ from the round reports by about a point because this script chooses the cut-off from one run of cross-validation instead of three.)

### Attention

**Outside data that already existed.** Two OpenNeuro studies with different tasks: ds002424 (working memory, 79 children) and ds005899 (stop task, 61 children).

| Test | Children | AUROC |
|---|---|---|
| Trained on ds002424, tested on ds005899 | 61 | 0.53 (0.38 to 0.69) |
| Trained on ds005899, tested on ds002424 | 79 | 0.53 (0.39 to 0.66) |
| Both studies pooled, folds by child: all | 140 | 0.64 (0.54 to 0.73) |
| Pooled, children of ds002424 only | 79 | 0.73 (0.62 to 0.84) |
| Pooled, children of ds005899 only | 61 | 0.50 (0.34 to 0.67) |

**Reading.** The signal is in one study and not in the other, whichever way the test is turned, and pooling does not help the weaker study. This limit cannot be reduced with public data: there is no third open study with the same kind of game. The EEG model (78% in cross-validation, 70% on 30 new children) needs equipment the app does not have and has no outside test either. Attention stays advisory.

### Story

**No outside dataset exists.** Children's stories scored with the same seven-part scheme are public only in this one set; the other sources are on TalkBank, which was ruled out. Two human raters agree to a weighted kappa of 0.59, and the model reaches 0.48 to 0.49 on new stories, so the ceiling is close.

**Which number to quote.** 73.7% on 83 new stories is the logistic regression that is in the app, with the cut-off the app uses (75.4% in cross-validation). 70.9% is BERT, the tournament winner, which is not in the app. Per part on new stories: character 91.4%, ending 75.2%, plan 74.4%, describing phrases 71.1%, problem 71.0%, action 68.5%, setting 64.1%.

### Eye tracking

**Outside tests that already existed** (round 3 and round 4), all after the same nine-dot calibration:

| Model | Trained on | Tested on | Nine zones named right |
|---|---|---|---|
| Small CNN (in the app) | webcam data | 11 new webcam adults (same source) | 75.9% (60 to 89) |
| Small CNN (in the app) | webcam data | 150 people on phones and tablets (GazeCapture), never seen | 37.4% (phones 34.8%, tablets 46.1%) |
| Wider CNN | GazeCapture only, never saw a webcam | 11 new webcam adults | 80.3% (70 to 90) |
| Three-stream CNN | GazeCapture only | 11 new webcam adults | 80.5% (68 to 91) |
| iTracker as published | GazeCapture | 11 new webcam adults | 67.3% (56 to 79) |

**Reading.** The method carries over from phones to webcams: two models that never saw a webcam do as well on the webcam people as the model trained on webcams. The other direction fails: the app's webcam model is weak on phones, where the zones are much smaller. The app's model stays advisory at 76%. All test people are adults. No public dataset has children looking at marked points, so that limit stays.

### Play-data models

These six models have no real data yet, so there is nothing to validate. What exists is stand-in evidence (`../own-data-research/report.md`): learning curves on an open school log, age tables on the dyslexia game data, and made-up children. It can show which model type copes with this shape of data and how many children are needed. It cannot show how accurate any of them will be on NeuroBridge families. The training code now runs its own small tournament and holds a model back until it passes on families it has not seen, checked on made-up children at two sizes (`../own-data-check/v5/`).

## The limits, one by one

| Limit named in the demo | Could public data reduce it? | What was done |
|---|---|---|
{{SPEECH_LIMIT_ROW}}
| Movement tested on few children (8) | No | No other public set has children doing these moves. Outside test on adults for squats added |
| Attention at guess level on a second study | No | Tested in both directions and pooled; the signal stays in one study |
| Dyslexia model does not carry over between devices | Partly | One model for both devices works as well as two, but the tablet result stays at 73% to 75% |
| Eye tracking tested on adults only | No | No public children's data. Shown instead: models carry over from phones to webcams |
| Touch and story have no outside test | No | No public dataset exists; stated plainly |

## What this means for the app's rule

The app counts a model by its lowest result on people it had not learned from (cross-validation by person, locked test, another study), against a line that Pranay set at 75% on 27 December, after seeing these results. The reports keep the 80% minimum and the 90% goal that were set before training.

{{SPEECH_RULE}}
- **Movement**: 91.0% on new children stays the number. The outside test is one move (squats, 76% among the app's moves, interval 58 to 92), not a macro accuracy. Recommendation: keep it counting and say in the docs that outside evidence exists for one move only and is lower.
- **Touch**: counts where drags are used (96% to 100%); taps alone stay under.
- **Dyslexia, story, attention, eye tracking**: under the line once the outside number is counted (story has none and is at 73.7%). For each, the numbers are in the table above.

## Honest notes

- The locked children of both dyslexia studies were scored again for the both-devices question. The locked speechocean762 speakers were scored again for the model with outside speakers added.
- {{SPEECH_NOTE}}
- UCF101 gives two moves only, and its people are adults.
- The outside tests for eye tracking were part of rounds 3 and 4 and are repeated here, not new.

## Files

- `tables/three_levels.csv`: every model at the three levels, with intervals and test names.
- `tables/speech_*.csv` (the table with a row for each speaker is not published), `tables/movement_ucf101*.csv`, `tables/dyslexia_*.csv`, `tables/attention_across_the_two_studies.csv`.
- `figures/`: four figures, each as png and pdf.
- `code/`: the scripts that made every number, and `requirements.txt`.

No recording, video frame or picture of any person is stored in this folder. The tables hold the models' answers and scores only.

## Sources and licences

- L2-ARCTIC (Zhao and others, Interspeech 2018), CC BY-NC 4.0. Copy used: `chikingsley/l2-arctic-manual-v5.0-16k` on Hugging Face.
- UCF101 (Soomro, Zamir and Shah, 2012), web videos for research. Copy used: `quchenyuan/UCF101-ZIP` on Hugging Face.
- speechocean762 (Zhang and others, Interspeech 2021), CC BY 4.0.
- MMASD (Li and others, 2023). Rello and others, 2020 (dyslexia game data, Kaggle). OpenNeuro ds002424 and ds005899 (CC0).
- GazeCapture (Krafka and others, CVPR 2016), research use only; unofficial copy `yuhanwang030409/gazecapture-processed` on Hugging Face. WebGazer dataset (Papoutsaki and others, ETRA 2018). MPIIFaceGaze (Zhang and others, 2017), CC BY-NC-SA 4.0.
