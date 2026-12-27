# Eye tracking with a normal camera, round 4: does GazeCapture help?

27 December 2026. The plan in `protocol.md` was written before any model of this round was trained. Research and demo use only: see "Licence" below.

## Result in short

1. **The winner does not change.** By the tie rule the small CNN trained on webcam data only, which is the model already in the app, stays the winner on computers: 87.4% macro accuracy over 9 screen zones on 33 development people and 75.9% on 11 new people. It is still under the 80% minimum.
2. **GazeCapture did not lift the webcam score beyond what chance can explain.** Every network that saw GazeCapture landed between 82% and 89% on the development people, and none is reliably better than the model in the app. Only the blend scored higher (90.1%), and its lead is inside the noise too.
3. **There is a lead, not a result, on new people.** On the 11 locked webcam people, three models that used GazeCapture scored 80% to 82% (wider CNN tuned on webcam data 81.5%, three-stream CNN on GazeCapture only 80.5%, blend 80.1%). The rule did not choose them, their intervals run from about 65% to 92%, and these 11 people were already scored once in round 3. A fresh group of webcam people would be needed to claim it.
4. **Phones and tablets now have a model, with a small error but small zones.** The wider CNN trained on GazeCapture only is off by 1.6 cm on phones and 2.8 cm on tablets after nine calibration dots, on 150 new people. That is better than the published iTracker model in the same scoring (2.0 cm and 3.3 cm). But a phone screen is so small that this names only 43% of 9 zones right on phones and 64% on tablets. Left, middle or right is named right 72% of the time on phones and 82% on tablets.
5. **Nothing has to change in the app.** Two optional model files with the same inputs as the app's file are saved for research use (see "For the platform").

## Data

| Data | People | Pictures used | Devices | Use |
| --- | --- | --- | --- | --- |
| GazeCapture (Krafka et al., CVPR 2016), unofficial copy `yuhanwang030409/gazecapture-processed` on Hugging Face | 1,468 after preparation: 1,268 training, 50 for choosing, 150 locked test (the official split by person) | 288,734: every sixth picture of the training people (209,055), every third of the others (19,845 and 59,834) | iPhones and iPads; in the locked test 121 people on phones and 29 on tablets | training, phone and tablet scores |
| WebGazer dot tests (Papoutsaki et al., ETRA 2018) | 44 with a final dot test: 33 development, 11 locked | 16,203 | laptops and desktop computers | tuning, main score |
| MPIIFaceGaze (Zhang et al., 2017) | 15: 11 development, 4 locked | 37,373 | laptops | tuning, second score |

The copy of GazeCapture is not the official download. The official site asks for a registration that did not load, and this copy was the choice made for the project on 27 December; the paper must declare it and cite Krafka et al. What was checked on the copy: the per-person files are the official JSON files, the split by person is the official one, and the eye pictures are the official eye boxes at full sharpness. One thing differs from what the name suggests: its "face" pictures are the whole camera picture squeezed to 224 x 224, not face crops. Each picture was stretched back to the camera size and the sharp eye boxes put back in place before the app's own steps ran (MediaPipe face tracker, two grey eye pictures of 64 x 32, ten head numbers). About 80 of 288,800 pictures had no face found; 3 of 1,471 people had no usable pictures.

## How it was scored

As in round 3. The model gives a point in centimetres from the camera. A personal correction (shift, stretch and slant) is fitted on nine calibration dots. The corrected point is turned into one of 9 zones, thirds of the window or screen. Macro accuracy over the 9 zones is the main score, with 95% intervals from resampling people.

- Computers (WebGazer): calibration on the first dot test, scoring on one-second looks of the final dot test. This is how the app works.
- Phones and tablets (GazeCapture): nine of each person's dots, by a fixed draw, are the calibration; every other dot is one look. A look here is the middle point of 1.7 pictures on average, so it is a harder unit than a one-second look.
- The winner is decided on the WebGazer development people only, because the app offers eye tracking on computers only. Phones and tablets are a second table.

## Computers: every contender

Macro F1, AUROC, log loss and error are given as development / locked. The winner is in bold.

| Model | Trained on | Development, 33 people | Locked, 11 people | Macro F1 | AUROC | Log loss | Error, cm | Left / middle / right | No calibration (development) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Head and face position only | webcam only (round 3) | 29.9% (24.3% to 35.7%) | 29.1% (18.7% to 39.6%) | 0.29 / 0.29 | 0.74 / 0.74 | 2.11 / 2.01 | 18.9 / 16.5 | 57.4% / 60.9% | 16.4% |
| Head and face position only | GazeCapture only | 20.4% (15.7% to 25.9%) | 16.1% (10.7% to 21.9%) | 0.19 / 0.15 | 0.61 / 0.60 | 2.74 / 3.34 | 29.1 / 35.7 | 50.7% / 55.4% | 12.0% |
| Head and face position only | both together | 23.8% (18.6% to 29.6%) | 26.7% (17.3% to 36.6%) | 0.23 / 0.27 | 0.64 / 0.66 | 2.78 / 2.62 | 30.6 / 26.8 | 53.0% / 57.3% | 15.6% |
| Ridge on eye and head measures | webcam only (round 3) | 76.5% (70.0% to 82.5%) | 65.2% (52.5% to 78.5%) | 0.76 / 0.65 | 0.98 / 0.96 | 0.71 / 0.88 | 5.8 / 6.1 | 94.3% / 94.6% | 61.4% |
| Ridge on eye and head measures | GazeCapture only | 44.1% (38.0% to 50.7%) | 46.4% (36.3% to 57.2%) | 0.42 / 0.44 | 0.91 / 0.92 | 1.26 / 1.25 | 8.6 / 7.9 | 94.6% / 94.3% | 26.9% |
| Ridge on eye and head measures | both together | 77.0% (70.3% to 83.0%) | 72.8% (60.0% to 84.6%) | 0.77 / 0.74 | 0.97 / 0.96 | 0.76 / 0.87 | 6.0 / 6.0 | 94.7% / 92.9% | 55.6% |
| Gradient boosting on measures | webcam only (round 3) | 73.4% (67.5% to 79.4%) | 70.9% (57.5% to 84.4%) | 0.73 / 0.71 | 0.97 / 0.96 | 0.79 / 0.89 | 6.0 / 5.9 | 93.3% / 94.1% | 56.7% |
| Gradient boosting on measures | GazeCapture only | 65.7% (58.6% to 72.4%) | 60.8% (48.2% to 73.0%) | 0.66 / 0.62 | 0.96 / 0.95 | 0.92 / 1.00 | 6.8 / 6.7 | 93.1% / 91.8% | 24.2% |
| Gradient boosting on measures | both together | 75.4% (68.5% to 80.7%) | 66.4% (51.1% to 82.2%) | 0.75 / 0.67 | 0.97 / 0.95 | 0.74 / 0.90 | 5.9 / 6.1 | 96.2% / 91.1% | 57.2% |
| **Small CNN on the eyes** | webcam only (round 3) | 87.4% (81.6% to 92.8%) | 75.9% (59.6% to 89.1%) | 0.87 / 0.76 | 0.99 / 0.96 | 0.47 / 0.88 | 4.6 / 5.8 | 92.8% / 88.4% | 73.9% |
| Small CNN on the eyes | GazeCapture only | 82.3% (75.7% to 87.9%) | 66.5% (53.2% to 79.0%) | 0.83 / 0.67 | 0.97 / 0.96 | 0.75 / 0.90 | 5.9 / 6.3 | 93.3% / 89.4% | 30.7% |
| Small CNN on the eyes | GazeCapture, then webcam | 85.2% (79.7% to 90.1%) | 75.2% (60.5% to 88.3%) | 0.85 / 0.76 | 0.99 / 0.97 | 0.53 / 0.70 | 4.7 / 5.3 | 94.7% / 86.5% | 76.1% |
| Small CNN on the eyes | GazeCapture, then webcam + GazeCapture | 86.4% (81.8% to 90.8%) | 76.1% (60.9% to 89.4%) | 0.86 / 0.77 | 0.99 / 0.98 | 0.50 / 0.68 | 4.6 / 5.3 | 95.4% / 87.8% | 74.8% |
| Wider CNN on the eyes | GazeCapture only | 83.1% (77.1% to 88.2%) | 80.3% (70.3% to 89.5%) | 0.83 / 0.80 | 0.98 / 0.98 | 0.72 / 0.77 | 5.8 / 5.8 | 92.9% / 88.2% | 27.6% |
| Wider CNN on the eyes | GazeCapture, then webcam | 86.1% (80.6% to 90.7%) | 81.5% (68.4% to 91.6%) | 0.86 / 0.81 | 0.99 / 0.98 | 0.50 / 0.62 | 4.6 / 4.9 | 95.5% / 90.7% | 76.3% |
| Three-stream CNN (eyes and face) | webcam only (round 3) | 83.6% (76.5% to 89.7%) | 66.8% (45.4% to 85.6%) | 0.83 / 0.67 | 0.98 / 0.94 | 0.58 / 0.98 | 5.1 / 6.1 | 90.8% / 84.0% | 67.2% |
| Three-stream CNN (eyes and face) | GazeCapture only | 89.2% (83.8% to 93.2%) | 80.5% (68.0% to 91.2%) | 0.89 / 0.81 | 0.98 / 0.98 | 0.64 / 0.69 | 5.6 / 5.2 | 94.0% / 88.9% | 29.8% |
| Three-stream CNN (eyes and face) | GazeCapture, then webcam | 89.3% (85.1% to 92.8%) | 75.7% (58.9% to 90.7%) | 0.89 / 0.76 | 0.99 / 0.98 | 0.47 / 0.67 | 4.5 / 5.0 | 96.2% / 89.1% | 77.0% |
| iTracker (published model) | as published | 80.7% (75.7% to 85.1%) | 67.3% (55.5% to 79.0%) | 0.81 / 0.67 | 0.97 / 0.96 | 0.74 / 0.91 | 6.0 / 6.5 | 92.8% / 87.6% | 40.1% |
| iTracker (published model) | new last layer | 73.0% (65.8% to 79.6%) | 58.4% (42.6% to 73.9%) | 0.73 / 0.58 | 0.97 / 0.92 | 0.79 / 1.21 | 6.7 / 7.3 | 88.0% / 80.7% | 67.2% |
| Blend of two | blend | 90.1% (85.9% to 94.0%) | 80.1% (64.6% to 92.4%) | 0.90 / 0.80 | 0.99 / 0.98 | 0.43 / 0.60 | 4.5 / 4.9 | 95.1% / 93.4% | 76.3% |

Figure: `figures/1_macro_accuracy_webcam.png`. Full numbers: `tables/all_metrics_webcam.csv`.

### The tie rule

The highest development score is the blend (90.1%). The rule gives the win to the simplest model whose gap to it could be zero.

| Model, simplest first | Variant that stands for it | Gap to the highest score, 95% interval | Counts as level |
| --- | --- | --- | --- |
| Ridge on eye and head measures | both together | +7.6 to +18.6 points | no |
| Gradient boosting on measures | both together | +9.6 to +20.6 points | no |
| Small CNN on the eyes | webcam only (round 3) | -2.5 to +8.3 points | yes |
| Wider CNN on the eyes | GazeCapture, then webcam | +0.5 to +7.7 points | no |
| Three-stream CNN (eyes and face) | GazeCapture, then webcam | -2.8 to +3.8 points | yes |
| iTracker (published model) | as published | +4.9 to +13.9 points | no |
| Blend of two | both together | +0.0 to +0.0 points | yes |

Ridge and gradient boosting are clearly behind. The small CNN is the simplest model that counts as level, and its best variant is the webcam-only fit from round 3. So the winner is the model the app already runs.

### What GazeCapture changed for the small CNN

| Trained on | Development | Locked | Error on locked people | Without calibration (development) |
| --- | --- | --- | --- | --- |
| Webcam only (in the app) | 87.4% | 75.9% | 5.8 cm | 73.9% |
| GazeCapture only | 82.3% | 66.5% | 6.3 cm | 30.7% |
| GazeCapture, then webcam | 85.2% | 75.2% | 5.3 cm | 76.1% |
| GazeCapture, then webcam with GazeCapture kept in | 86.4% | 76.1% | 5.3 cm | 74.8% |

Two things stand out. A model that has only seen phones and tablets still names 82% of zones on a computer once it has the nine calibration dots, but without them it is lost (31%), because a webcam sits somewhere else than a phone camera. And adding GazeCapture makes the point half a centimetre closer on new people without changing how many zones are named right. Figures: `figures/5_person_by_person.png`, `figures/6_training_data_and_calibration.png`.

### Winner, person by person (11 locked people)

| Person | Computer | Vision | Looks | Share of looks named right |
| --- | --- | --- | --- | --- |
| P_02 | Laptop | Normal | 17 | 71% |
| P_07 | Laptop | Glasses | 17 | 47% |
| P_13 | PC | Normal | 16 | 81% |
| P_23 | PC | Glasses | 18 | 100% |
| P_25 | PC | Glasses | 18 | 89% |
| P_29 | Laptop | Glasses | 17 | 76% |
| P_42 | PC | Glasses | 18 | 89% |
| P_46 | PC | Normal | 18 | 100% |
| P_48 | Laptop | Normal | 17 | 76% |
| P_53 | Laptop | Contacts | 14 | 100% |
| P_61 | Laptop | Glasses | 17 | 12% |

Two people on laptops with glasses carry most of the loss. The same was seen in round 3.

| Part | Group | People | Looks | Macro accuracy |
| --- | --- | --- | --- | --- |
| development | WebGazer, laptop | 14 | 226 | 81.1% |
| development | WebGazer, pc | 19 | 338 | 91.1% |
| development | WebGazer, contacts | 5 | 78 | 80.1% |
| development | WebGazer, glasses | 11 | 192 | 82.2% |
| development | WebGazer, normal | 17 | 294 | 92.1% |
| locked test | WebGazer, laptop | 6 | 99 | 60.7% |
| locked test | WebGazer, pc | 5 | 88 | 92.2% |
| locked test | WebGazer, contacts | 1 | 14 | 100.0% |
| locked test | WebGazer, glasses | 6 | 105 | 69.4% |
| locked test | WebGazer, normal | 4 | 68 | 81.5% |

### Single photos (MPIIFaceGaze)

| Model | Trained on | Development, 11 people | Locked, 4 people |
| --- | --- | --- | --- |
| Small CNN on the eyes | webcam only (round 3) | 65.1% | 57.5% |
| Small CNN on the eyes | GazeCapture only | 52.9% | 42.5% |
| Small CNN on the eyes | GazeCapture, then webcam | 68.5% | 57.5% |
| Small CNN on the eyes | GazeCapture, then webcam + GazeCapture | 68.1% | 61.0% |
| Wider CNN on the eyes | GazeCapture only | 56.6% | 44.9% |
| Wider CNN on the eyes | GazeCapture, then webcam | 69.7% | 60.1% |
| Three-stream CNN (eyes and face) | webcam only (round 3) | 64.2% | 60.3% |
| Three-stream CNN (eyes and face) | GazeCapture only | 54.2% | 46.2% |
| Three-stream CNN (eyes and face) | GazeCapture, then webcam | 67.8% | 59.8% |

Single photos stay far below one-second looks, as in round 3.

## Phones and tablets: 150 new people, scored once

| Model | Trained on | Phones: error, cm | Phones: 9 zones | Phones: left / middle / right | Tablets: error, cm | Tablets: 9 zones | Tablets: left / middle / right |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Head and face position only | GazeCapture only | 3.65 | 13.2% (12.5% to 14.0%) | 36.6% | 7.39 | 15.0% (13.4% to 16.8%) | 38.2% |
| Head and face position only | both together | 3.87 | 13.3% (12.5% to 14.1%) | 36.9% | 7.13 | 15.6% (13.8% to 17.6%) | 39.5% |
| Ridge on eye and head measures | GazeCapture only | 2.59 | 25.4% (24.0% to 26.9%) | 56.7% | 4.90 | 33.9% (30.6% to 37.3%) | 63.8% |
| Ridge on eye and head measures | both together | 2.90 | 24.8% (23.4% to 26.1%) | 56.6% | 4.79 | 35.8% (32.5% to 39.4%) | 64.4% |
| Gradient boosting on measures | GazeCapture only | 2.41 | 25.0% (23.9% to 26.1%) | 58.1% | 5.00 | 31.9% (28.9% to 35.2%) | 64.8% |
| Gradient boosting on measures | both together | 2.55 | 24.7% (23.6% to 25.8%) | 56.8% | 4.98 | 32.6% (29.4% to 36.3%) | 64.5% |
| Small CNN on the eyes | webcam only (round 3) | 2.50 | 34.8% (32.7% to 36.9%) | 62.6% | 4.89 | 46.1% (41.6% to 50.0%) | 72.7% |
| Small CNN on the eyes | GazeCapture only | 1.73 | 40.3% (38.6% to 42.1%) | 69.7% | 3.02 | 58.2% (52.5% to 63.6%) | 79.4% |
| Small CNN on the eyes | GazeCapture, then webcam | 2.26 | 36.5% (35.0% to 38.2%) | 66.9% | 3.85 | 51.3% (47.4% to 55.0%) | 77.7% |
| Small CNN on the eyes | GazeCapture, then webcam + GazeCapture | 1.84 | 38.7% (36.9% to 40.5%) | 68.0% | 3.21 | 53.7% (48.9% to 58.5%) | 76.3% |
| Wider CNN on the eyes | GazeCapture only | 1.63 | 43.1% (41.0% to 45.2%) | 72.2% | 2.76 | 63.5% (58.1% to 68.7%) | 82.1% |
| Wider CNN on the eyes | GazeCapture, then webcam | 2.18 | 37.8% (36.1% to 39.8%) | 68.0% | 4.03 | 50.2% (47.0% to 53.1%) | 78.5% |
| Three-stream CNN (eyes and face) | GazeCapture only | 1.72 | 41.6% (39.5% to 43.7%) | 70.1% | 2.91 | 59.6% (54.2% to 65.3%) | 79.8% |
| Three-stream CNN (eyes and face) | GazeCapture, then webcam | 2.25 | 36.0% (34.5% to 37.6%) | 67.6% | 3.94 | 50.9% (47.3% to 53.9%) | 75.9% |
| iTracker (published model) | as published | 2.04 | 38.0% (35.7% to 40.4%) | 66.4% | 3.28 | 58.8% (53.7% to 63.8%) | 78.4% |
| Blend of two | blend | 2.00 | 37.1% (35.2% to 39.1%) | 67.7% | 3.39 | 53.7% (49.0% to 58.3%) | 78.7% |

Figure: `figures/2_phones_and_tablets.png`. Development scores on the 50 people for choosing are in `tables/all_metrics_phones_tablets.csv` and tell the same story.

- Best: the wider CNN on GazeCapture only, 1.63 cm on phones and 2.77 cm on tablets after calibration, 1.93 cm over all without calibration.
- The model in the app, which never saw a phone, is at 2.50 cm and 4.89 cm.
- Tuning a network on webcam data alone makes it worse on phones (about 2.2 cm). Keeping GazeCapture pictures in while tuning avoids most of that (1.84 cm).
- iTracker as published: 2.04 cm and 3.28 cm in this scoring. As a check that its inputs were rebuilt correctly, its error per picture without calibration came out at 2.47 cm here, against 2.46 cm stated with the authors' file.

By how the device was held (locked people):

| Model | Device | How it was held | People | Looks | 9 zones | Error, cm |
| --- | --- | --- | --- | --- | --- | --- |
| Wider CNN on the eyes, GazeCapture only | Phone | upright | 121 | 6025 | 47.3% | 1.63 |
| Wider CNN on the eyes, GazeCapture only | Phone | sideways, camera left | 121 | 5191 | 40.1% | 1.69 |
| Wider CNN on the eyes, GazeCapture only | Phone | sideways, camera right | 121 | 5396 | 40.8% | 1.57 |
| Wider CNN on the eyes, GazeCapture only | Tablet | upright | 29 | 1417 | 66.2% | 2.56 |
| Wider CNN on the eyes, GazeCapture only | Tablet | upside down | 28 | 1358 | 65.1% | 2.84 |
| Wider CNN on the eyes, GazeCapture only | Tablet | sideways, camera left | 28 | 1189 | 61.9% | 2.90 |
| Wider CNN on the eyes, GazeCapture only | Tablet | sideways, camera right | 28 | 1102 | 59.0% | 2.79 |
| Small CNN on the eyes, webcam only (in the app) | Phone | upright | 121 | 6025 | 37.5% | 2.49 |
| Small CNN on the eyes, webcam only (in the app) | Phone | sideways, camera left | 121 | 5191 | 32.2% | 2.55 |
| Small CNN on the eyes, webcam only (in the app) | Phone | sideways, camera right | 121 | 5396 | 34.0% | 2.47 |
| Small CNN on the eyes, webcam only (in the app) | Tablet | upright | 29 | 1417 | 57.4% | 4.42 |
| Small CNN on the eyes, webcam only (in the app) | Tablet | upside down | 28 | 1358 | 37.7% | 5.83 |
| Small CNN on the eyes, webcam only (in the app) | Tablet | sideways, camera left | 28 | 1189 | 45.5% | 4.38 |
| Small CNN on the eyes, webcam only (in the app) | Tablet | sideways, camera right | 28 | 1102 | 41.6% | 4.89 |

## What was not done as planned

- Tuning ran for 4 passes, not 6. This was decided before any tuning ran, for time: there is no graphics card.
- Tuning "with GazeCapture kept in" was run for the small CNN only. The wider CNN and the three-stream CNN were tuned on webcam pictures only. So the best variant of those two may not have been found.
- No shuffled-label test was run this round. The plan asked for one on the winner's tuning step, and the winner has no tuning step. Its round-3 test stands (19% with shuffled labels against 87%).
- An early, quicker blend (ridge with the small webcam CNN) scored 92.7% in development. It is not the blend the plan defines (best measure model with best image model), so it is not in the tables.
- The 11 locked webcam people were scored a second time, as the plan said they would be. No choice was made on them.

## For the platform

- **No change is needed.** The app's `models/gaze/eyes_cnn.onnx` is the winner.
- Two optional files are in `model-research-only-keep-out-of-public-repo/`. Both take the same inputs as the app's file (`eye_a`, `eye_b` as 1 x 32 x 64 grey pictures, `head` with 10 numbers) and give `point_cm`, so either can replace the app's file without a code change. Each folder has a `check.json` (the ONNX file agrees with PyTorch to under 0.00001 cm).

| File | What it is | Computers, 9 zones (development / locked) | Phones / tablets, error | When to use |
| --- | --- | --- | --- | --- |
| `all-devices/eyes_cnn.onnx` (0.4 MB) | small CNN, GazeCapture first, then webcam with GazeCapture kept in | 86.4% / 76.1% | 1.84 cm / 3.22 cm | if one file should serve computers and touch devices |
| `phones-and-tablets/eyes_cnn.onnx` (1.5 MB) | wider CNN, GazeCapture only | 83.1% / 80.3%, only with calibration | 1.63 cm / 2.77 cm | touch devices only; it has never seen a webcam |

- On a phone, 9 zones are not usable (43%). If eye tracking is ever offered on touch devices, ask no more than left, middle or right on a tablet (82%), and treat phones as experimental.
- GazeCapture holds iPhones and iPads only. On other phones the camera sits elsewhere; the nine calibration dots correct for most of that, but this was not tested.

## Licence

- GazeCapture and the iTracker model: research use only, no commercial use, and that covers models trained on them; they may not be passed on. The pictures, the iTracker file and both optional model files must stay out of the public repository and off any public page. The iTracker file was used on the cloud machine only and is not in this folder.
- MPIIFaceGaze: CC BY-NC-SA 4.0. WebGazer data: for research.
- The paper should cite Krafka et al. (CVPR 2016), Papoutsaki et al. (ETRA 2018) and Zhang et al. (CVPRW 2017), and say that GazeCapture was taken from the copy named above.

## Limits

- Adults only. No child is in any of the three data sets.
- The locked webcam test is 11 people, used twice. Its intervals are about 30 points wide.
- Tablets: 5 people for choosing and 29 in the locked test.
- The copy's camera pictures are squeezed, so head numbers come from less sharp pictures than a real camera gives.
- No graphics card: small networks, a few passes, and one in six pictures of the training people.
- It still cannot replace an eye tracker for reading. That needs about 0.5 degrees; the best here is 3.5 degrees on phones and about 5 degrees on computers.

## Files

- `protocol.md`: the plan, written before training.
- `figures/`: six figures as png and pdf.
- `tables/`: all metrics for computers and for phones and tablets, confusion matrices, ROC points, checks, gap to the best, the training log, `results.json`. Tables with a row for each person or look are not published here, because the datasets are for research use only.
- `code/`: preparation, training, scoring, report and export scripts with `requirements.txt`.
- `model-research-only-keep-out-of-public-repo/`: the two optional files.
