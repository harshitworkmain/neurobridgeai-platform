# NeuroBridge models: where each one stands

Last updated 29 December 2026. This page is the index of the model reports in this folder. Each model's own folder holds the report, the plan written before training (`protocol.md`), figures (png and pdf), tables (csv) and code. Trained models are not in the repository: paths that start with `portable/` are in the project library, and [models/README.md](../../models/README.md) says where the app looks for them.

All numbers are **macro accuracy** (the share named right in each class, averaged over the classes) unless another score is named. All models come from public datasets. None is a diagnosis.

## The models in the app, at three levels of evidence

1. **Cross-validation by person**: the development people are split into folds, nobody is in training and test at once.
2. **New people from the same source**: people set aside before training (the locked test), scored once.
3. **Outside dataset**: people recorded by other researchers, with other equipment or another version of the task. The model never saw any of it.

| Model (file the app loads) | Answers | 1. Cross-validation | 2. New people | 3. Outside dataset | At 80% or more? |
|---|---|---|---|---|---|
| Speech sounds, model until 27 December: GRU over the sentence (`portable/speech-service/gru.safetensors`) | is this sound right or wrong | 91.4% (125 speakers) | 90.9% (125 speakers; children 88.2%) | **53.4%** on 24 adults of six first languages (L2-ARCTIC) | no, once the outside test is counted |
| Speech sounds, trained again with 12 L2-ARCTIC speakers (`portable/speech-service/retrained/`, the one in the app) | is this sound right or wrong | held-out speakers: 89.3% speechocean762, 76.0% L2-ARCTIC | 87.4% (125 speechocean762 speakers; children 82.2% at the app's one cut-off, 89.0% with a children's cut-off the app does not use) and 79.1% (12 L2-ARCTIC speakers) | none left: both sources are now in training | yes on speechocean762; just under on L2-ARCTIC |
| Movement: logistic regression on 13 body points (`portable/movement/mp13-logistic.json`) | which of 11 moves | 84.1% (24 children) | 91.0% (8 children, 371 clips) | Only two moves exist in outside data (UCF101 web videos of adults): squats named right in 75% of 112 clips (76% among the app's 8 moves), drumming at a drum kit 20% | yes at level 2; outside evidence covers one of the app's moves and is lower |
| Touch on a tablet, taps and drags (`portable/touch/tablet-taps-and-drags.json`) | child or adult | 91.9% (88 people) | 100% (31 people) | none exists | yes |
| Touch on a phone, taps and drags (`phone-taps-and-drags.json`) | child or adult | 89.9% | 97.8% | none exists | yes |
| Touch, drags only (`tablet-drags.json`, `phone-drags.json`) | child or adult | 91.4%, 90.2% | 100%, 95.7% | none exists | yes |
| Touch, taps only (`tablet-taps.json`, `phone-taps.json`) | child or adult | 71.1%, 76.7% | 87.0%, 72.0% | none exists | no (development under 80%) |
| Dyslexia games on a computer, games and age (`portable/dyslexia/desktop-games-and-age.json`) | dyslexia or not | 75.6% (2,915 children) | 75.8% (729 children) | 51.3% on 1,395 children of the tablet study | no, advisory |
| Dyslexia games on a tablet, games and age (`tablet-games-and-age.json`) | dyslexia or not | 68.0% (1,116 children) | 74.5% (279 children) | 58.3% on 3,644 children of the desktop study | no, advisory |
| Story parts: logistic regression (`portable/story/*.json`) | is this part clearly there, 7 parts | 75.4% (330 stories) | 73.7% (83 stories) | none exists | no, advisory |
| Eye tracking with a webcam: small CNN (`round-3/gaze-webcam/model/eyes_cnn.onnx`) | which of 9 screen zones | 87.4% (33 adults) | 75.9% (11 adults) | 37.4% on 150 people on phones and tablets (GazeCapture) | no, advisory |
| Attention from a game: logistic regression (`portable/attention/one-load.json`) | ADHD or not | 64.3% (79 children) | no children held out | 46.5% on 61 children of a second study | no, advisory |

Models that are not in the app: attention from EEG (EEGNet, 78.4% in cross-validation, 70.0% on 30 new children; paper only), BERT for stories (74.7% and 70.9%; it needs a Python server), the small transformer for movement (90.5% and 96.4%; Python only), and two optional eye-tracking files trained with GazeCapture (research use only, not for the public repository).

**Round 5 (27 December, night): retraining after these results, and the overfitting check.** [`round-5/report.md`](round-5/report.md). New files, each in a `retrained/` folder beside the file it replaces: movement (cross-validation 84.9%, locked children 92.9%, outside squat clips 89%; clapping film clips fail), touch from taps alone with the lift-off (phone 86.9% and 89.4%, tablet 79.9% and 89.1%; not used in the app, whose bubbles move), story with word counts (76.5% and 75.8%). The table above shows the models as they were before round 5.

**Speech service in less memory (28 December).** The service used 2.3 GB on the test machine and now uses 0.9 GB with the same answers. A processor without 16-bit sums of its own does the sums in 32 bits: scored on every recording behind the figures above, 87.4% stays 87.4% (children 82.2% and 82.3%) and 79.1% becomes 79.0%. The answers move a little with the number of processor threads (0.2% of flags). Report: [`speech-memory/report.md`](speech-memory/report.md).

Details, intervals, figures and the tests behind column 3: [`external-validation/report.md`](external-validation/report.md).

The app's speech service uses one cut-off (0.0673) for everybody, the one behind 76.0%, 79.1% and 87.4%. At that cut-off the children of speechocean762 are at 82.2% (70 to 88), and 1 in 4 flags on them is right.

The last column uses the tournaments' 80% minimum, which was set before training. The app itself counts a model by its lowest result in columns 1 to 3 against 75%, a line Pranay set on 27 December after seeing these results.

## Folders

| Folder | What it holds |
|---|---|
| `attention/`, `touch/`, `dyslexia/`, `story/`, `speech/`, `movement/` | Round 1, the first six tournaments. Each report ends with a note dated 27 December that gives its macro accuracy and points to the later round |
| `round-2/speech-in-context/` | Speech sounds with context. The app uses this network, trained again with more speakers |
| `round-2/movement-named-moves/` | Movement on MMASD. The app uses the 13-point version in `portable/movement/` |
| `round-2/touch-child-or-adult/` | Touch as child or adult. The app uses the screen-size-free versions in `portable/touch/` |
| `round-2/dyslexia-games/` | Dyslexia game test on computers |
| `round-2/attention-eeg/` | Attention from EEG, for the paper only |
| `round-3/dyslexia-tablet/` | Dyslexia game test on tablets |
| `round-3/gaze-webcam/` | Eye tracking with a webcam. The model in the app |
| `round-4/gaze-gazecapture/` | Eye tracking with GazeCapture and iTracker. The winner did not change. Models trained on GazeCapture are not here |
| `external-validation/` | Tests on outside datasets for every model, and the attempts to reduce the limits |
| `round-5/` | Retraining round, with notes on each new model file in `model-files/`: plan, report, the four-levels table (training, cross-validation, new people, outside), figures, code |
| `speech-memory/` | The speech service in less memory: what was tried, what it saved, and the check that the accuracy holds |
| `paper-checks/` | [Checks made for the two papers](paper-checks/README.md): the dyslexia games across computers and tablets, and the EEG test with swapped labels |
| `own-data-research/` | Which model type suits each of the six play-data models. Stand-in evidence only: no real play data exists yet |
| `own-data-check/` | Checks of the play-data training code on made-up children (`v5/` is the newest) |
| `real-run-check/` | The app run in the cloud with the real models |
| `eye-check-in-app/` | The camera path of the app checked against training with real faces |
| `browser-check/` | Logs of the browser tests run in the cloud (`browser_v5.log`, `old_demo_v6.log`, from before the [platform test](../testing/README.md)) |

## Which number to quote

- For the app, quote the model that is in the app (the table above). For the tournaments in the paper, quote the winner of each round from its own report.
- Speech: 90.9% belongs to the model before 27 December, and so does its outside result of 53.4%. The retrained model has 87.4% and 79.1% on new speakers of its two sources and no outside test, because L2-ARCTIC is now in its training.
- Story: 73.7% is the logistic regression in the app. 70.9% is BERT, the tournament winner, which is not in the app.
- Movement: 91.0% is the 13-point model in the app. 91.3% is the same model family on the dataset's own skeleton (round 2).
- Dyslexia on a computer: 80.5% needs the answers about sex and languages, which the app does not ask. Without them it is 75.8%.
- Touch: the tournament's 31 of 31 used measures that need the screen size. The app's files do not, and their numbers are in the table.

## Licences to keep in mind

- GazeCapture pictures, any model trained on them and iTracker: research use only, never in the public repository or on a public page.
- MPIIFaceGaze (the app's eye model), L2-ARCTIC and the Junyi log: non-commercial. MMASD states no licence for its data and its paper is non-commercial, so ask the authors before product use.
- UCF101 clips are web videos of real people: no pictures from them are stored here, only the model's answers per clip.
- TalkBank data was not used.
