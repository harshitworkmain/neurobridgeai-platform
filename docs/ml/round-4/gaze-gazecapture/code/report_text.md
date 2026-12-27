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

{{WEBCAM}}

Figure: `figures/1_macro_accuracy_webcam.png`. Full numbers: `tables/all_metrics_webcam.csv`.

### The tie rule

The highest development score is the blend (90.1%). The rule gives the win to the simplest model whose gap to it could be zero.

{{GAPS}}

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

{{PEOPLE}}

Two people on laptops with glasses carry most of the loss. The same was seen in round 3.

{{CHECKS}}

### Single photos (MPIIFaceGaze)

{{MPII}}

Single photos stay far below one-second looks, as in round 3.

## Phones and tablets: 150 new people, scored once

{{PHONES}}

Figure: `figures/2_phones_and_tablets.png`. Development scores on the 50 people for choosing are in `tables/all_metrics_phones_tablets.csv` and tell the same story.

- Best: the wider CNN on GazeCapture only, 1.63 cm on phones and 2.77 cm on tablets after calibration, 1.93 cm over all without calibration.
- The model in the app, which never saw a phone, is at 2.50 cm and 4.89 cm.
- Tuning a network on webcam data alone makes it worse on phones (about 2.2 cm). Keeping GazeCapture pictures in while tuning avoids most of that (1.84 cm).
- iTracker as published: 2.04 cm and 3.28 cm in this scoring. As a check that its inputs were rebuilt correctly, its error per picture without calibration came out at 2.47 cm here, against 2.46 cm stated with the authors' file.

By how the device was held (locked people):

{{HELD}}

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
