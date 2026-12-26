# Eye tracking with an ordinary webcam (third round): report

26 December 2026. Plan: `protocol.md` (written before any frame was processed; choices the plan left open were added before any model was trained).

## Result in short

- **Winner: small cnn on the eyes** (a small network trained here on the two eye pictures, with head position added).
- **Development (33 new-to-the-model people, cross-validated): 87.4% macro accuracy** over 9 screen zones (82% to 93%).
- **Locked test (11 people, scored once): 75.9%** (60% to 89%), macro F1 0.76, AUROC 0.96, log loss 0.88. **This is under the 80% minimum.** With only 11 people the interval is wide and includes both 60% and 89%.
- The locked people split in two: 9 of 11 are between 71% and 100% (median person 81%); two are at 12% and 47%, both on laptops with glasses.
- Coarser questions do better on the locked people: **left, middle or right: 88%**; top, middle or bottom: 85%.
- Average distance between the model's point and the true point: 5.8 cm on the screen (5.5 degrees). A laboratory eye tracker reaches about 0.5 degrees.
- **It does not replace the eye tracker of round one's dyslexia model.** That model needs to know which word the eye rests on. This one can say which third of the screen a person looks at.

## What was asked

Pranay asked for a model that lets a normal phone or webcam camera do the eye tracker's work, trained from public data with the same tournament approach and goal (90% macro accuracy, 80% minimum). A gaze model gives a point, so the goal was fixed in advance as: name which of 9 screen zones (3 by 3) is looked at, on people the model never saw, after a 9-dot click calibration, judged on one-second looks.

## Data

| | WebGazer (Brown University, 2018) | MPIIFaceGaze (Max Planck Institute, 2017) |
|---|---|---|
| People | 51 adults (38 development, 13 locked); 44 have the final dot test (33 / 11) | 15 adults (11 development, 4 locked) |
| Camera | webcam, 640 by 480, laptop (27 people) or desktop screen (24) | laptop webcam, daily use over weeks |
| Used | first dot test (clicks on 9 dots: calibration) and final dot test 20 to 30 minutes later (each dot 3 seconds: test) | every photo; 27 random photos per person calibrate, the rest test |
| Frames | 16,203 | 37,373 (222 with a target outside the screen left out) |
| Licence | released with the ETRA 2018 paper for research use (see the dataset page) | CC BY-NC-SA 4.0 (non-commercial) |

In 72 of 53,798 frames no face was found. GazeCapture (1,474 people on phones and tablets) was not used because it needs a signed registration. So there are **no phones, no tablets and no children** in this tournament.

## How it was scored

- Face and iris points come from the public MediaPipe face model, which runs in a browser. The eye pictures are cut out around the eye corners (64 by 32 pixels, grey).
- Every model gives a screen point in cm. A personal correction (shift, stretch, slant) is fitted on the calibration frames only. The corrected points of one second are joined by their median and turned into a zone.
- **Main score: macro accuracy over the 9 zones on the WebGazer final dot test.** MPIIFaceGaze is the harder side test: single photos, targets anywhere, many of them next to a zone border.
- Development: 5-fold cross-validation over people. Locked people: every model fitted once on all development people and scored once.
- Winner: the simplest model whose gap to the highest development score has a 95% interval that includes 0.

## All models

Macro accuracy with 95% interval (bootstrap over people); the other columns are development / locked test.

| Model | WebGazer, development | WebGazer, locked test | Macro F1 | AUROC | Log loss | Error in cm | MPIIFaceGaze macro accuracy |
|---|---|---|---|---|---|---|---|
| Ridge on eye and head measures | 76.5% (70% to 83%) | 65.2% (53% to 78%) | 0.76 / 0.65 | 0.98 / 0.96 | 0.71 / 0.88 | 5.8 / 6.1 | 53% / 48% |
| Gradient boosting on measures | 73.4% (67% to 79%) | 70.9% (58% to 84%) | 0.73 / 0.71 | 0.97 / 0.96 | 0.79 / 0.89 | 6.0 / 5.9 | 52% / 46% |
| Small neural network on measures | 65.7% (59% to 72%) | 61.4% (49% to 76%) | 0.65 / 0.61 | 0.95 / 0.94 | 0.92 / 1.03 | 6.9 / 6.5 | 50% / 39% |
| Ridge on image-network features | 56.0% (48% to 63%) | 49.3% (34% to 65%) | 0.56 / 0.49 | 0.90 / 0.89 | 1.28 / 1.41 | 10.3 / 9.8 | 29% / 22% |
| Small CNN on the eyes **(winner)** | 87.4% (82% to 93%) | 75.9% (60% to 89%) | 0.87 / 0.76 | 0.99 / 0.96 | 0.47 / 0.88 | 4.6 / 5.8 | 65% / 58% |
| Three-stream CNN (eyes and face) | 83.6% (76% to 90%) | 66.8% (45% to 86%) | 0.83 / 0.67 | 0.98 / 0.94 | 0.58 / 0.98 | 5.1 / 6.1 | 64% / 60% |
| Blend of two | 90.8% (86% to 94%) | 76.5% (62% to 88%) | 0.91 / 0.77 | 0.99 / 0.97 | 0.41 / 0.68 | 4.4 / 5.2 | 65% / 59% |
| Head and face position only | 29.9% (24% to 36%) | 29.1% (19% to 40%) | 0.29 / 0.29 | 0.74 / 0.74 | 2.11 / 2.01 | 18.9 / 16.5 | 16% / 22% |

- The highest development score is the blend (90.8%; ridge on eye and head measures averaged with small cnn on the eyes). Its gap to the eye network alone (-0.004 to +0.084) includes 0, so the simpler eye network wins. On the locked people the two are level (76.5% and 75.9%).
- **Every model dropped from development to the locked people**, by 3 to 17 points. The locked group happens to hold more of the hard cases (6 of 11 wear glasses, against 11 of 33 in development), and 11 people is a small test.
- Head and face position alone give 30%: people do not simply turn their heads, the eyes carry the answer.
- Features of a general pretrained image network (MobileNetV3) are poor at this (56%); a small network trained on the eyes is far better.
- With the screen targets shuffled among each person's looks before training, the winner scores 19% on average over 3 runs (highest 20%); chance is 11%. Only 3 runs were made because each needs five trainings of the network, so the smallest p-value this test can give is 0.25. The shuffled runs stay above chance because the personal calibration still uses the true dots: scored without calibration, runs 2 and 3 give 10% and 13%. The test was paused after run 1 and finished by `code/resume_shuffle.py`, which uses the shuffles the tournament would have used.
- **Letting the model say "not sure".** The lowest cut-off on the model's own chance at which the answered development looks are 90% right is 0.48; it answers 88% of development looks. On the locked people the same cut-off answers 77% of the looks and 85% of those are right (macro accuracy 84%). This check was added after the locked scores were seen, so it is a description, not a planned result. Figure 5 shows the whole trade-off.

## Checks (winner, development people)

| Check | Macro accuracy |
|---|---|
| No calibration at all | 74% |
| Calibration with one click on 5 dots | 84% |
| Calibration with one click on each of the 9 dots | 88% |
| Calibration with all clicks (main score) | 87% |
| Single frames instead of one-second looks | 82% |
| Scored by the nearest dot instead of thirds of the window | 88% |
| No glasses or contact lenses (17 people) | 92% |
| Glasses (11 people) | 82% |
| Contact lenses (5 people) | 80% |
| Desktop screen with a webcam on top (19 people) | 91% |
| Laptop (14 people) | 81% |
| A model fitted only on the person's own calibration clicks (how the WebGazer library works) | 39% |
| Trained on MPIIFaceGaze only, tested on WebGazer people | 87% |
| Trained on WebGazer only, tested on MPIIFaceGaze people | 44% |
| MPIIFaceGaze photos, target under 1 cm from a zone border | 50% |
| MPIIFaceGaze photos, target more than 3 cm from a zone border | 78% |

What these say:

- **Calibration matters and is cheap.** One click on each of 9 dots is enough; without it the score falls by 13 points.
- **Glasses cost about 10 points** in development (92% against 82%), and the locked people show the same pattern.
- **The shared model is what makes it work.** A model built only from the person's own nine clicks is far worse (39%).
- **It carries over from one study to another in one direction.** Trained only on MPIIFaceGaze photos it reaches 87% on WebGazer people it never saw, with other cameras and rooms. The other way round does not work (44%): nine dots do not teach a model the whole screen.
- **Borders are the problem, not the model's aim.** On MPIIFaceGaze the average error is about 3 cm; zones on a laptop are about 10 by 6 cm, so targets near a border are often named as the neighbour. Away from borders the score is 78%.

## What it can and cannot replace

| Job of a laboratory eye tracker | With this model |
|---|---|
| Which word the eye rests on, how long, how the eye jumps along a line (round one's dyslexia measures) | **No.** Needs about 0.5 degrees; this model is at 3.5 to 5.5 degrees. |
| Which of 9 pictures on the screen a person looks at | Partly: 87% in development, 76% on new people; worse with glasses. |
| Left, middle or right of the screen | 93% in development, 88% on new people. |
| Looking at the screen or away, head turned or not | Not tested here; MediaPipe gives head position directly. |

## For the platform

- **Does the app collect the inputs today?** No. It needs camera permission, the MediaPipe face model in the browser (the video never has to leave the device), a 9-dot click calibration at the start of a game, and the ONNX model in `model/` (0.4 MB, under 1 ms per frame; MediaPipe itself takes most of the time).
- **Files:** `model/eyes_cnn.onnx` (winner, for the browser), `model/winner.json` (inputs, calibration formula, zone rule, zone chances, three worked examples), `model/ridge_on_measures.json` (the simplest model as plain numbers), `code/extract.py` (how the eye pictures and head measures are made).
- **What it may show:** nothing to the child or parent as a judgement. At most, for research and with consent, which third of the screen was looked at during a game. No attention or reading label.
- **Licence:** MPIIFaceGaze is non-commercial, so the trained weights are for research and demo only.
- **Status:** experimental. Under the 80% minimum on new people.

## Limits

- All 66 people are adults sitting at a desk. Children move more and have smaller faces in the picture. **Nothing here shows the model works for children.**
- No phones or tablets. The camera is assumed at the top middle of the screen; the calibration absorbs other positions.
- The locked test has 11 people for the main score and 4 for MPIIFaceGaze. Two people out of 11 change the score by 10 points.
- The WebGazer dots sit at the edges and centre of the window, so that test is exactly the 9-zone task with targets far from the borders. Real pictures in a 3 by 3 grid fill their zones, and looks near a border will be named wrong more often (see the MPIIFaceGaze numbers).
- The first extraction had a fault (every WebGazer person got the last person's screen geometry). It was found before training and the targets were set again from each person's log; `prepare.py` shows it.
- The deep networks are small because training ran without a graphics card. A larger network and the registration-only GazeCapture data (2.4 million frames, phones and tablets) are the known way to do better; published models reach about 2 cm on phones with it.

## Files

- `protocol.md`: the plan. `report.md`: this report.
- `figures/` (png and pdf): 1 all models, 2 ROC curves, 3 confusion matrices, 4 where the looks landed, 5 calibration and "not sure", 6 checks.
- `tables/` (csv): all metrics, confusion matrices, ROC points, per person, checks, "not sure" trade-off, predictions, and `results.json`.
- `code/`: fetch_wg.py, extract.py, prepare.py, nets.py, tournament.py, resume_shuffle.py, save_models.py, report.py, write_report.py, requirements.txt.
- `model/`: the winner and the simplest model.
