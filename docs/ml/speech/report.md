# Speech sounds tournament: results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

The recogniser match wins clearly, with an AUROC of 0.92 in development and 0.92 on 125 new speakers, where 0.50 is guessing. **On the 64 new children it scores 0.91; the best other model scores 0.76.** This is the strongest of the six heads so far on new people.

It ranks sounds well, but it is not ready to tell a child "that was wrong". Wrong sounds are rare, so with the chosen cut-off only 24% of its flags on children are right.

## How the winner works

A public speech recogniser listens to the recording. For each expected sound, nine numbers say how well the recogniser heard that sound compared with the others. Logistic regression turns them into a chance that the sound was wrong.

## Data

[speechocean762](https://www.openslr.org/101/) (free for research and commercial use): 5,000 English sentences by 250 Mandarin speakers, with 94,445 sounds each scored by five experts. A sound is wrong when the average score is under 0.5 out of 2. Development used 125 speakers (1,991 wrong sounds, 113 of them from children) and the locked test the other 125 (1,412 wrong, 401 from children).

## Development scores, all speakers

5-fold cross-validation split by speaker, 3 repeats. "Same sound only" compares right and wrong versions of the same sound, so it cannot profit from some sounds being harder. The cut-off for "wrong" never comes from the speakers being scored.

| Model | AUROC (95% interval) | Same sound only | Log loss | Macro F1 | Wrong sounds found | Flags that are right | Correlation with experts |
|---|---|---|---|---|---|---|---|
| Logistic regression | 0.85 (0.83–0.88) | 0.85 | 0.136 | 0.65 | 44% | 27% | 0.40 |
| Recogniser match (winner) | 0.92 (0.91–0.94) | 0.91 | 0.106 | 0.74 | 49% | 50% | 0.58 |
| Gradient boosting | 0.87 (0.84–0.89) | 0.86 | 0.131 | 0.66 | 39% | 32% | 0.43 |
| Small CNN | 0.81 (0.77–0.84) | 0.79 | 0.156 | 0.58 | 44% | 15% | 0.27 |
| wav2vec2 | 0.86 (0.83–0.89) | 0.85 | 0.143 | 0.64 | 43% | 25% | 0.39 |
| WavLM | 0.87 (0.84–0.89) | 0.86 | 0.136 | 0.65 | 43% | 28% | 0.43 |
| Whisper | 0.87 (0.84–0.89) | 0.86 | 0.137 | 0.63 | 45% | 24% | 0.40 |
| Sound name only | 0.60 (0.58–0.61) | 0.42 | 0.173 | 0.51 | 22% | 7% | 0.10 |

## Locked test scores, all speakers

125 new speakers, scored once.

| Model | AUROC (95% interval) | Same sound only | Log loss | Macro F1 | Wrong sounds found | Flags that are right | Correlation with experts |
|---|---|---|---|---|---|---|---|
| Logistic regression | 0.81 (0.74–0.86) | 0.80 | 0.113 | 0.63 | 34% | 24% | 0.35 |
| Recogniser match (winner) | 0.92 (0.90–0.93) | 0.90 | 0.089 | 0.69 | 45% | 37% | 0.54 |
| Gradient boosting | 0.83 (0.78–0.88) | 0.83 | 0.106 | 0.64 | 35% | 27% | 0.39 |
| Small CNN | 0.73 (0.64–0.81) | 0.72 | 0.132 | 0.55 | 41% | 11% | 0.22 |
| wav2vec2 | 0.84 (0.78–0.89) | 0.83 | 0.113 | 0.64 | 39% | 25% | 0.39 |
| WavLM | 0.86 (0.83–0.90) | 0.86 | 0.103 | 0.66 | 36% | 31% | 0.44 |
| Whisper | 0.82 (0.78–0.85) | 0.81 | 0.119 | 0.59 | 32% | 17% | 0.32 |
| Sound name only | 0.60 (0.57–0.62) | 0.50 | 0.135 | 0.51 | 20% | 6% | 0.10 |

## Locked test scores, children under 16 only

| Model | AUROC (95% interval) | Same sound only | Log loss | Macro F1 | Wrong sounds found | Flags that are right | Correlation with experts |
|---|---|---|---|---|---|---|---|
| Logistic regression | 0.66 (0.50–0.79) | 0.64 | 0.095 | 0.55 | 13% | 12% | 0.18 |
| Recogniser match (winner) | 0.91 (0.89–0.93) | 0.89 | 0.071 | 0.64 | 38% | 24% | 0.47 |
| Gradient boosting | 0.71 (0.62–0.80) | 0.70 | 0.087 | 0.57 | 17% | 14% | 0.24 |
| Small CNN | 0.55 (0.33–0.72) | 0.53 | 0.112 | 0.51 | 7% | 4% | 0.09 |
| wav2vec2 | 0.66 (0.56–0.76) | 0.65 | 0.106 | 0.52 | 4% | 6% | 0.14 |
| WavLM | 0.76 (0.72–0.82) | 0.75 | 0.089 | 0.55 | 9% | 13% | 0.24 |
| Whisper | 0.70 (0.64–0.74) | 0.68 | 0.100 | 0.53 | 10% | 6% | 0.17 |
| Sound name only | 0.55 (0.52–0.60) | 0.50 | 0.101 | 0.49 | 12% | 2% | 0.08 |

| Children in the locked test | Speakers | Wrong sounds | AUROC (95% interval) |
|---|---|---|---|
| Children aged 6 to 9 | 38 | 276 | 0.89 (0.86–0.91) |
| Children aged 10 to 15 | 26 | 125 | 0.92 (0.90–0.96) |
| Girls | 27 | 75 | 0.94 (0.91–0.96) |
| Boys | 37 | 326 | 0.88 (0.85–0.91) |

## Figures

![AUROC of every model](figures/1_auroc_all_models.png)
In the first figure, the small CNN's intervals for children run past the left edge; the table has the full values.

![ROC curves](figures/2_roc_curves.png)
![Confusion matrices](figures/3_confusion_matrices.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)
![Winner against each expert](figures/5_model_vs_experts.png)
![AUROC by sound](figures/6_by_sound.png)

## Checks

- **Winner.** It scored highest in development, and every other model is behind it: the closest, WavLM, by 0.03 to 0.08 (95% interval). It is also one of the two simplest, so the tie rule was not needed.
- **New speakers.** On the locked test its lead over WavLM is 0.02 to 0.09 for everyone and 0.08 to 0.20 for children.
- **Children.** The other models drop sharply on children, probably because they learned mostly from adults' mistakes. The winner hardly drops.
- **Against the experts.** Each expert was compared with the other four. At the same number of false flags, experts find 90% of wrong sounds and the winner 53%; for children it is 88% and 42%. The model is well below a trained listener.
- **Stricter flags.** If at least half of the flags must be right, the winner finds 31% of wrong sounds for all new speakers and 12% for children.
- **By sound.** Best on k, s and w; weakest on r (0.83), a sound many children in speech therapy work on.
- **Better than luck.** With labels shuffled within each sound, 99 runs never came near the real score (0.49 at most against 0.91, p = 0.01).
- **Chances are a little too high** on new speakers, because they made fewer mistakes than the training speakers.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | Yes. The speech practice page records words and sentences, and it knows which words were asked for. |
| What is missing? | The recogniser must run on a server (about 1.2 GB) and the app needs a list of sounds for each word. It works for English only; Hindi needs its own data. |
| What could it safely show? | To the therapist: which sounds to listen to first. To the child: nothing about a sound being wrong yet. |
| What must it not show? | A speech disorder score or label. |
| Licence limit? | None from the data. The recogniser is Apache 2.0. |

This is the best candidate for the first model in the app. The therapist's own marks on recordings could later be used to test it on the children it is meant for.

## Limits

- These are Mandarin speakers reading English, not children with a speech sound disorder. Their mistakes come from a second language. PERCEPT-R, which has children in therapy, is still the test that matters.
- wav2vec2, WavLM and Whisper were used as they are. Fine-tuning them on a graphics card may close the gap, so this result does not show they are worse in general.
- The recogniser behind the winner is itself a large wav2vec2 model, already trained to hear sounds. That is probably why it wins.
- It also marks where each sound starts and ends for every model, so mistakes in that step affect them all.
- Label counts by age and sound were looked at for all speakers before training.

## Files

- `tables/`: all metrics (all speakers, children, adults), confusion matrices, ROC points, predictions per sound, by sound, agreement with experts, checks, "not sure" trade-off
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [model/winner.json](model/winner.json): the winner's inputs and how to use it
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors, which must stay with these files

The file with all the trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.

## Added on 27 December 2026: macro accuracy and what came after

This report was written before macro accuracy (the average of the accuracy on each class) became the project's main score.

- Macro accuracy, with the cut-off chosen on the development people: **84.6% on 125 new speakers (85.1% in development; children under 16: 83.2%)**.
- Round two (`../round-2/speech-in-context/`) replaced this model: 90.9% on the same new speakers. Its test on a dataset from another source is in `../external-validation/`.
- All models side by side, with the latest numbers: `../README.md`.
