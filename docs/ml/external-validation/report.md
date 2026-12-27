# Tests on outside datasets, and what they change

27 December 2026. Asked for by Pranay: cross-validation and a test on an outside dataset for every model, fewer limits where public data allows, and a clear line between models that count and models that only advise.

## In short

- **Speech is the surprise.** The model in the app scores 90.9% on new speakers of its own source but only **53.4%** on an outside dataset (L2-ARCTIC: 24 adults of six first languages, 44,449 sounds marked by phoneticians). It finds clear errors and misses the finer substitutions marked there.
- **The same network, trained again with 12 of those speakers, closes most of that gap.** The retrained model ends just under the 80% minimum on the 12 new L2-ARCTIC speakers (79.1%, interval 77 to 81) and scores 87.4% on the 125 locked speechocean762 speakers, where the model before had 90.9%. After retraining, L2-ARCTIC is a known source, so this is a test on new people, not an outside test.
- **Movement** has outside data for two of its eleven moves only. Squats in 112 web videos of adults are named right 75% of the time (9% by chance). Drumming at a drum kit is not recognised (20%).
- **Touch** and **story** have no outside dataset. This is a gap that public data cannot close today.
- **Dyslexia** does not carry over between devices: 51% to 59% on the other device's study. One model trained on both devices is as good as the two separate models but no better.
- **Attention** stays at guess level on the second study, in both directions.
- **Eye tracking**: models that never saw a webcam reach 80% on the webcam test people, which is good news for the method. The app's own webcam model does poorly on phones and tablets (37%).
- At 80% or more on new people: movement and touch with drags. Speech as it was has an outside result of 53.4%; the retrained model offered in its place has 87.4% on new speechocean762 speakers and 79.1% on new L2-ARCTIC speakers. All others are under 80%.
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
| Speech sounds, the model in the app until now (GRU, speechocean762 only) | 91.4% (125 speakers) | 90.9% (125 speakers; children 88.2%) | **53.4%** on 24 speakers of L2-ARCTIC | no, once the outside test is counted |
| Speech sounds, trained again with 12 L2-ARCTIC speakers (offered as the new file) | held-out speakers: AUROC 0.97 speechocean762, 0.83 L2-ARCTIC | 87.4% (125 speechocean762 speakers; children 82.2% at the app's cut-off) and 79.1% (12 L2-ARCTIC speakers) | none left: both sources are now in training | yes on speechocean762; just under on L2-ARCTIC |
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

### Speech sounds

**Outside data.** L2-ARCTIC (Texas A&M University and Iowa State University): 24 adults reading English sentences, four each with first language Arabic, Hindi, Korean, Mandarin, Spanish and Vietnamese. Phoneticians marked every sound as right, substituted or left out. It differs from the training data (speechocean762: 250 Mandarin speakers, half of them children, scored by five raters) in speakers, recording and the way errors are marked.

**How it was tested.** The first 60 marked sentences of every speaker (1,436 sentences, 44,449 sounds, 13.7% marked) went through the app's own speech service: the same recogniser, the same alignment, the same model file and cut-off. Sixty sentences per speaker, not all 150, because this machine has no graphics card. The service placed the sounds within 0.01 s of the annotators' marks (median).

**Result for the model as it was.** AUROC 0.59 (0.56 to 0.63); macro accuracy **53.4% (52 to 55)** at the app's cut-off, 57.5% with a cut-off taken from other L2-ARCTIC speakers. It flagged 6% of the substitutions and 19% of the left-out sounds, and 1.3% of the right sounds. No first language did well, Mandarin included (AUROC 0.56), so the cause is not the speakers' first language.

**Why.** In its own source the model flags 89% of the sounds that the raters scored as clearly wrong, 48% of those scored as accented, 14% of those slightly off and 5% of the right ones (`tables/speech_own_source_by_rater_score.csv`). It was trained to find clear errors. The marks in L2-ARCTIC are mostly finer: one sound replaced by a near neighbour by a fluent speaker. That is a different question from the one it learned, and it is the question a speech therapist cares about. This reading fits the numbers but was not tested further.

**Reducing the limit: training again with outside speakers.** The plan was written before the last run (`protocol_speech_retraining.md`). The corpus's own 12 training speakers (2 per first language) were added to the speechocean762 development speakers; the other 12 speakers were never used for training or for any choice. Same network, same settings, nothing tuned. Three attempts exist and all are shown:

| Attempt | Trained on | 12 L2-ARCTIC speakers never used for training | 125 locked speechocean762 speakers | Its children |
|---|---|---|---|---|
| 1. The model in the app until now | speechocean762 only | 57.0% (53 to 60) with a cut-off from the other 12 speakers; 53.4% at its own cut-off on all 24 | 90.9% (88 to 92) | 88.2% |
| 2. First retraining, as first reported | + the first 60 sentences of 12 L2-ARCTIC speakers | 78.5% (76 to 80) with a cut-off for this source | 89.7% (87 to 91) | 85.9% |
| 2. The same, fitted again, one cut-off | the same | 78.0% (76 to 80); AUROC 0.87 (0.84 to 0.88) | 87.1% (83 to 90) | 88.8% |
| 3. Last retraining, one cut-off | + all 150 sentences of the same 12 speakers | **79.1% (77 to 81)**; AUROC 0.88 (0.85 to 0.90) | **87.4% (84 to 89)** | 89.0% |

Children's column: the first two rows use the general cut-off (attempt 1 reaches 90.6% with the children's cut-off); the last two rows use the children's cut-off. Attempt 2 was fitted a second time so that both retrainings are scored the same way; the two fits differ by half a point.

The choice between attempts 2 and 3 was made on speakers held out of training, not on the 12 test speakers:

| Version | Held-out AUROC, outside speakers | Held-out AUROC, speechocean762 | Offered to the app |
|---|---|---|---|
| attempt 2 (60 sentences per added speaker) | 0.803 | 0.966 | no |
| attempt 3 (all 150 sentences per added speaker) | 0.833 | 0.966 | yes |

On the 12 test speakers by first language (2 speakers each, the version offered): Arabic 80%, Hindi 73%, Korean 81%, Mandarin 79%, Spanish 78%, Vietnamese 82%.

![Speech on L2-ARCTIC](figures/2_speech_outside_speakers.png)

**Reading.** The retrained model ends just under the 80% minimum on the 12 new L2-ARCTIC speakers (79.1%, interval 77 to 81) and scores 87.4% on the 125 locked speechocean762 speakers, where the model before had 90.9%. The cost on the old test is 3.5 points with the one cut-off (2.2 with a cut-off for that source); children score 82.2% with the one cut-off that the app uses, against 88.2% for the model before; with a children's cut-off they would score 89.0%, but that cut-off fails on the other source (see the table below). The gain on new speakers of the six first languages is 22 points. The same inputs carry the finer errors; the first model had simply never been shown them.

**What it still cannot show.** L2-ARCTIC speakers are adults. There is no public outside dataset of children's speech with marked sounds that could be used here, so the children's result rests on speechocean762 alone. Once L2-ARCTIC is in training it is a known source: its 12 test speakers are new people, not an outside dataset. The outside result for speech stays 53.4%, for the model as it was.

**Which cut-off each number of the retrained model uses.** The app uses the one cut-off (0.0673) for everybody, so the numbers in the first line of each pair are the app's.

| Tested on | One cut-off for everybody (0.0673; the app) | Other cut-off |
|---|---|---|
| 12 L2-ARCTIC speakers never used for training | **79.1%** (77 to 81) | 67.3% (66 to 68) with the children's cut-off (0.0121): it finds 98% of the marked sounds but clears only 36% of the right ones |
| 125 locked speechocean762 speakers | **87.4%** (84 to 89) | 88.6% with a cut-off for that source |
| locked speechocean762 children under 16 | **82.2%** (70 to 88) | 89.0% (82 to 92) with the children's cut-off |
| held-out training speakers (cross-validation) | **76.0%** L2-ARCTIC, **89.3%** speechocean762 | not worked out |

The line with the children's cut-off on L2-ARCTIC was worked out on 27 December after the results were known, at the platform's request. It shows why the children's cut-off must not be used for everybody: it suits the children of one source and flags two of every three sounds of speakers from another. So the app's score for children is 82.2%, not 89.0%. With the retrained file and the one cut-off, the service's three test recordings give the expected chances but flag none of the 5 sounds the experts marked in them, where the children's cut-off flagged two.

**The file for the app.** `../portable/speech-service/retrained/` holds `gru.safetensors`, `gru.json` (one cut-off 0.0673, children's cut-off 0.0121) and `expected.json` for the service's own test. Same network and inputs. The speech service had to change one line: it used the children's cut-off for everybody, and now uses the one cut-off. L2-ARCTIC is CC BY-NC 4.0, so this file is for non-commercial use, like the eye-tracking model.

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
| Speech trained on Mandarin speakers only | Yes, for adults | Tested on six first languages (53.4%), then trained again with 12 of those speakers: 79.1% on 12 new speakers of the six languages, 87.4% on the old test. No public children's data for other languages |
| Movement tested on few children (8) | No | No other public set has children doing these moves. Outside test on adults for squats added |
| Attention at guess level on a second study | No | Tested in both directions and pooled; the signal stays in one study |
| Dyslexia model does not carry over between devices | Partly | One model for both devices works as well as two, but the tablet result stays at 73% to 75% |
| Eye tracking tested on adults only | No | No public children's data. Shown instead: models carry over from phones to webcams |
| Touch and story have no outside test | No | No public dataset exists; stated plainly |

## What this means for the app's rule

The app counts a model by its lowest result on people it had not learned from (cross-validation by person, locked test, another study), against a line that Pranay set at 75% on 27 December, after seeing these results. The reports keep the 80% minimum and the 90% goal that were set before training.

- **Speech**: the model as it was has an outside result of 53.4%, so by the rule in the app it would be advisory. The retrained file is offered in its place. Its numbers on new speakers are 87.4% (speechocean762), 82.2% (its children, at the same cut-off) and 79.1% (L2-ARCTIC). The lower one is just under the tournaments' 80%. Its lowest result on people it had not learned from is 76.0% (L2-ARCTIC speakers held out in cross-validation), which is above the app's 75% line.
- **Movement**: 91.0% on new children stays the number. The outside test is one move (squats, 76% among the app's moves, interval 58 to 92), not a macro accuracy. Recommendation: keep it counting and say in the docs that outside evidence exists for one move only and is lower.
- **Touch**: counts where drags are used (96% to 100%); taps alone stay under.
- **Dyslexia, story, attention, eye tracking**: under the line once the outside number is counted (story has none and is at 73.7%). For each, the numbers are in the table above.

## Honest notes

- The locked children of both dyslexia studies were scored again for the both-devices question. The locked speechocean762 speakers were scored again for the model with outside speakers added.
- Speech: 60 of the 150 marked sentences per speaker were used for testing. Three attempts were made and all are reported; the 12 test speakers were scored by each attempt, so the last score is not a first look, but nothing was chosen on them.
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
