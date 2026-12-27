# Eye tracking with GazeCapture: plan written before any model was trained

Written 27 December 2026, 12:10 UTC, after the data was fetched and before any model of this round was fitted or scored.

## Question

Round 3 gave a small network that names one of 9 screen zones from a webcam picture: 87.4% macro accuracy on 33 development people and 75.9% on 11 locked people, under the 80% minimum. It was trained on 48 adults. Does training on GazeCapture (about 1,450 people on phones and tablets) lift the webcam result, and does it give eye tracking on phones and tablets as well?

## Data

| Data | People | Pictures used | Devices | Use |
| --- | --- | --- | --- | --- |
| GazeCapture (Krafka et al., CVPR 2016), unofficial copy `yuhanwang030409/gazecapture-processed` on Hugging Face | 1,471 with usable pictures | every sixth picture of the training people and every third of the others, about 280,000 (no graphics card, and neighbouring pictures show the same dot) | iPhones and iPads | training, choosing, locked test |
| WebGazer dot tests (Papoutsaki et al., ETRA 2018) | 51 (44 with a final dot test) | 16,203 | laptops and desktop computers | tuning, main score |
| MPIIFaceGaze (Zhang et al., 2017) | 15 | 37,373 | laptops | tuning |

The GazeCapture copy was checked against the official files: the per-person metadata are the official JSON files; the split by person is the official one (1,271 training, 50 for choosing, 150 for the test, of the people with usable pictures); the number of pictures in the copy (1,490,959) is the official number with a found face and eyes. The copy does not hold the camera pictures themselves. It holds each camera picture squeezed to 224 x 224 and the two eye boxes at full sharpness. Both were found out by drawing the official boxes onto the pictures.

Licence: GazeCapture and the iTracker model are for research use only, may not be copied or passed on, and may not be used in commercial applications, which includes models trained on the data. The pictures and every model trained on them stay out of the public repository and off any public page. The copy on Hugging Face is not the official download, which needs a registration; this is declared in the report.

## From picture to model inputs

The app makes two grey eye pictures of 64 x 32 and ten head numbers from each camera picture with MediaPipe's face tracker. The same was done for GazeCapture: each squeezed picture is stretched back to its size (480 x 640 upright, 640 x 480 sideways), the sharp eye boxes are put back at their place, and the round-3 steps follow unchanged. The target is the dot's place in centimetres from the camera (across, and down), as for the webcam data.

## Split by person

- GazeCapture: the official split. Training people fit the models, the 50 "choosing" people are the development score for phones and tablets, the 150 test people are a locked test scored once at the end.
- Webcam data: the round-3 split, unchanged. 33 WebGazer development people (5 folds by person) give the main score. The 11 locked WebGazer people were scored once in round 3. They are scored a second time here, after the winner is fixed, and the report says so. No choice is made on them.

## Scoring

As in round 3: the model's point, after a personal correction fitted on nine calibration dots, is turned into one of 9 zones (thirds of the window or screen). Macro accuracy over the zones is the main score, with 95% intervals from resampling people. Also reported: plain accuracy, macro F1, AUROC, log loss, error in centimetres and degrees, with and without calibration.

- WebGazer: calibration on the first dot test, scoring on one-second looks of the final dot test (the round-3 way, and the way the app works).
- GazeCapture: each person's dots are split by a fixed random draw into 9 calibration dots and the rest; each remaining dot is one look (the middle point of its pictures). Zones are thirds of the device's screen in the way it was held. Phones and tablets are reported apart, because a phone screen is about 5 by 9 cm and its zones are far smaller than a computer's.

The goal stays 90% macro accuracy with 80% as the minimum, on new people.

## Contenders

Simplest first; the tie rule gives the win to the simplest model whose gap to the highest main score has a 95% interval that includes 0.

1. Floor: head and face position only.
2. Ridge regression on eye and head measures.
3. Gradient boosting on the same measures.
4. Small CNN on the two eye pictures and the head numbers (the round-3 winner and the model in the app).
5. Wider CNN with the same inputs (can replace the app's model file without a code change).
6. Three-stream CNN (eyes and face picture).
7. iTracker, the published model of the GazeCapture authors (three AlexNet-style streams and a face grid), used as published.
8. Blend of the best measure model and the best image model.

Training variants, for contenders 2 to 6:

- webcam data only (the round-3 fits; the wider CNN has no such variant, as its size only pays with more data);
- GazeCapture only (no webcam person seen; the head numbers of the webcam development people, without targets, widen the clipping range of the inputs);
- both. Measure models are fitted on GazeCapture and the webcam development people of the other folds together, the webcam pictures weighing half as much as GazeCapture in total. Networks start from the GazeCapture fit and are tuned on the webcam development people of the other folds, in two forms: webcam pictures only, or with as many GazeCapture pictures kept in so that phones are not forgotten.

For each contender the variant with the highest main score stands for it in the tie rule. iTracker is used as published, and with a new last layer (ridge regression on its last 128 numbers) fitted on the webcam development people of the other folds. iTracker is not run on MPIIFaceGaze.

Main score: WebGazer development people, 9 zones, after calibration. Phones and tablets are a second result table and do not decide the winner, because the app offers eye tracking on computers only.

## Checks

- Shuffled-label test for the winner's tuning step.
- Without calibration; by laptop or desktop; with or without glasses; by phone or tablet; by the way the device was held.
- The winner's file is run through ONNX and compared with PyTorch before it is handed over.

## Limits known before training

- GazeCapture is adults, on phones and tablets held in the hand. The webcam data is 48 adults. No children anywhere.
- No graphics card: networks are small and trained for a few passes over the data.
- The whole camera pictures of the copy are squeezed, so the face points come from less sharp pictures than a real camera gives; the eye pictures are sharp.
