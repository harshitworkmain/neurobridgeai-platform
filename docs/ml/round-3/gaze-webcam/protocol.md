# Eye tracking with an ordinary webcam (third round): plan

26 December 2026. Written before any frame was processed and before any model was trained. Only file lists, one log file and one video's length were looked at.

## Why

Round one's dyslexia model needed a laboratory eye tracker, which no family has. Pranay asked for a model that lets a normal laptop or phone camera do that job, trained from public data with the same tournament approach and goal: 90% macro accuracy, 80% as the minimum.

## Question

From one webcam picture of a person in front of a screen, where on the screen is the person looking?

## What "90% macro accuracy" means for a gaze position

A gaze model gives a point, not a class, so the goal is translated like this:

- The screen is divided into a **3 by 3 grid, 9 zones**. This is the size of target the app's games use (a card, a picture, a third of a line).
- The model's point is turned into "which zone", and **macro accuracy is the average over the 9 zones of the share of looks named correctly**. Chance is 11%.
- **Main score:** macro accuracy on people the model never saw, **after the short calibration the app would run** (the person looks at and clicks 9 dots once), judged on **one-second looks** (the middle of the model's answers over one second), because no game acts on a single 1/30 second frame.
- Reported next to it, so nothing is hidden: the same without any calibration, the same for single frames, columns only (left, middle, right) and rows only, and the plain error in centimetres and degrees.

This goal does **not** cover reading research measures such as how long the eye rests on one word. Those need about 0.5 degrees of accuracy; webcam methods reach 3 to 5 degrees. The report will say what the result can and cannot replace.

## Data

1. **WebGazer dataset** (Papoutsaki and others, ETRA 2018, Brown University): 51 adults at laptops and desktop computers with ordinary webcams (640 by 480). Used here: the first dot test (each person clicks 9 dots in a 3 by 3 grid, several times) and the final dot test about 20 to 30 minutes later (each of the 9 dots shown for 3 seconds). Only these two videos per person were downloaded (0.5 GB of 29 GB).
2. **MPIIFaceGaze** (Zhang and others, 2017, Max Planck Institute): 15 adults, 37,667 laptop-webcam photos taken during daily use over weeks, each with the screen point looked at and the screen size. Licence CC BY-NC-SA 4.0.

Not used: GazeCapture (1,474 people on phones and tablets). It needs a signed registration, and Pranay's rule is open data without logins. So this tournament has **no phone data**; the report will say so.

The target is the screen point in centimetres from the camera (taken to be at the top middle of the screen), so that screens of different sizes can be pooled.

## Frames

- WebGazer, first dot test: frames from the half second before each click on a dot (the person is looking at what they click).
- WebGazer, final dot test: frames while a dot is shown, leaving out the first 0.7 seconds after it appears (the eye needs time to jump).
- MPIIFaceGaze: every photo. The zone is the grid cell that contains the target, so targets near a border are hard by nature.
- Frames where no face is found are counted and reported, not hidden.

## Split

By person, always. WebGazer: 38 people for development, 13 locked. MPIIFaceGaze: 11 for development, 4 locked. Drawn at random with a fixed seed. Development scores come from 5-fold cross-validation over people. The locked people are scored once.

## Calibration, as the app would do it

For a new WebGazer person the frames of the first dot test are the calibration: they fit a small personal correction (shift and stretch) to the model's answers. The final dot test of the same person, 20 to 30 minutes later, is the test. For MPIIFaceGaze, 27 random photos of the person are the calibration and the rest are the test. Calibration frames are never scored.

## Models, simplest first

All take what a browser can compute: the face and iris points of the public MediaPipe face model, and small crops of the eyes and face.

1. Ridge regression on eye and head measures (iris position within each eye, eyelid opening, head turn, face position and size)
2. Gradient boosting on the same measures
3. Small neural network on the same measures
4. Ridge regression on features from a public pretrained image network (MobileNetV3) of the eye and face crops
5. A small CNN trained on the two eye crops, with the head measures added
6. A small three-stream CNN on both eyes and the face (the design of iTracker), trained here
7. Blend of the best measures model and the best image model

Floor: head and face position only, no eye information. It shows how much comes from people simply turning their head.

## Scoring

Main score as defined above. Also AUROC and log loss (zone chances come from the distance between the model's point and each zone, with the spread measured in development), macro F1, the 9 by 9 confusion matrix, calibration, and the "not sure" trade-off. 95% intervals by bootstrap over people.

Winner: the simplest model whose gap to the highest development main score has a 95% interval that includes 0. Shuffled-label test for the winner (zone labels shuffled within each person).

Checks: laptop against desktop, glasses, how many calibration clicks are needed, trained on one dataset and tested on the other, MPIIFaceGaze photos by distance of the target from a zone border.

## Known limits before starting

- All 66 people are adults. No public webcam gaze data of children could be found.
- No phones or tablets.
- People in both studies sat fairly still at a desk. Children move more.
- The WebGazer dots are far apart (a 3 by 3 grid), so that test is exactly the 9-zone task and says nothing about finer positions; MPIIFaceGaze covers that.

## Added after reading the frames, before any model was trained (26 December, 17:35 UTC)

What the frames showed, and the choices that the plan above left open:

- **Frames.** 53,798 frames were read; in 72 no face was found. Only 44 of the 51 WebGazer people have a usable final dot test (33 in development, 11 locked). 222 MPIIFaceGaze photos have a target outside the screen and are left out.
- **A fault found and fixed.** The first extraction gave every WebGazer person the screen geometry of the last person. The dot numbers were right, so the targets were set again from each person's own log (`prepare.py`); no frame had to be read again.
- **Main score.** The plan's main score (9 dots clicked once as calibration, then one-second looks) exists only in WebGazer, so the main score and the winner are decided on the **WebGazer final dot test**. MPIIFaceGaze is reported next to it as the harder test: single photos, targets anywhere on the screen.
- **Zones.** Thirds of the browser window (WebGazer) or of the screen (MPIIFaceGaze). The WebGazer dots sit at the corners, edges and middle of the window. Scoring by the nearest dot is reported as a check.
- **One-second looks.** Each period in which a dot is shown is cut into one-second pieces from its first used frame; pieces shorter than half a second are dropped. The answer for a piece is the middle (median) of the frame answers.
- **Personal correction.** A shift, stretch and slant of the model's point (6 numbers per person), fitted on the calibration frames only and pulled slightly towards "no change".
- **Zone chances.** A bell curve around the model's point, with the width measured on development people.
- **Extra baseline.** A model fitted only on the person's own calibration clicks (the way the WebGazer library works), to show what the shared model adds.
- **Deep models** are small because training runs on processors without a graphics card.
