# Speech sounds, second round: models that hear the whole sentence. Results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

Sequence network (GRU) wins. On 125 new speakers its macro accuracy is **90.9%** (95% interval 88% to 92%; round one: 84.6%) and its AUROC 0.97 (round one: 0.92). On the 64 new children it is **88%** (round one: 83%). This meets the 90% target.

Children make more mistakes than adults, so a cut-off of their own suits them better. With the cut-off chosen from development children only, the winner reaches **91% on the new children** (87% to 92%); round one with the same treatment reaches 84%. Ages 10 to 15 stay the weak spot at 81%.

What changed is what the model sees. In round one each sound was judged alone. Now the model also sees the neighbouring sounds, the rest of the word and sentence, and what the recogniser heard instead of the expected sound.

On the new speakers it finds 1,262 of 1,412 wrong sounds (89%) and clears 92% of the right ones. Wrong sounds are rare (3 in 100), so 26% of its flags are right. It is a good first listener for a therapist, not a judge.

## Data

[speechocean762](https://www.openslr.org/101/) (free for research and commercial use), the same as in round one: 5,000 English sentences by 250 Mandarin speakers, 94,445 sounds scored by five experts. Development: 125 speakers (1,991 wrong sounds, 113 from children). Locked test: 125 other speakers (1,412 wrong, 401 from children). Each sound now has 169 measures in the table models.

## Development scores, all speakers

5-fold cross-validation split by speaker, 3 repeats. Macro accuracy is the average of the share of wrong sounds found and the share of right sounds cleared. The cut-off never comes from the speakers being scored.

| Model | Macro accuracy (95% interval) | AUROC | Macro F1 | Log loss | Wrong sounds found | Right sounds cleared | Flags that are right |
|---|---|---|---|---|---|---|---|
| Round-one winner | 84.8% (83%–86%) | 0.92 | 0.61 | 0.106 | 86% | 83% | 19% |
| Logistic regression | 90.2% (89%–91%) | 0.96 | 0.68 | 0.083 | 91% | 90% | 28% |
| Extra trees | 89.8% (89%–91%) | 0.96 | 0.67 | 0.088 | 91% | 89% | 26% |
| Gradient boosting | 90.4% (89%–92%) | 0.96 | 0.67 | 0.083 | 92% | 89% | 26% |
| Sequence network (GRU) (winner) | 91.4% (90%–93%) | 0.97 | 0.71 | 0.083 | 92% | 91% | 31% |
| Sentence transformer | 89.9% (88%–91%) | 0.96 | 0.67 | 0.098 | 91% | 89% | 26% |
| Sentence transformer with speech models | 87.1% (86%–89%) | 0.95 | 0.63 | 0.136 | 89% | 85% | 21% |
| Blend of boosting and transformer | 90.3% (89%–92%) | 0.97 | 0.69 | 0.083 | 91% | 90% | 29% |
| Sound name only | 56.1% (55%–58%) | 0.60 | 0.41 | 0.173 | 54% | 58% | 5% |

## Locked test scores, all speakers

125 new speakers.

| Model | Macro accuracy (95% interval) | AUROC | Macro F1 | Log loss | Wrong sounds found | Right sounds cleared | Flags that are right |
|---|---|---|---|---|---|---|---|
| Round-one winner | 84.6% (83%–86%) | 0.92 | 0.56 | 0.089 | 88% | 81% | 13% |
| Logistic regression | 88.2% (84%–90%) | 0.95 | 0.66 | 0.070 | 85% | 91% | 23% |
| Extra trees | 89.5% (87%–91%) | 0.96 | 0.65 | 0.069 | 89% | 90% | 22% |
| Gradient boosting | 90.1% (88%–91%) | 0.96 | 0.64 | 0.065 | 91% | 89% | 21% |
| Sequence network (GRU) (winner) | 90.9% (88%–92%) | 0.97 | 0.68 | 0.067 | 89% | 92% | 26% |
| Sentence transformer | 90.0% (88%–91%) | 0.96 | 0.66 | 0.076 | 89% | 91% | 23% |
| Sentence transformer with speech models | 86.9% (85%–89%) | 0.94 | 0.61 | 0.107 | 86% | 87% | 17% |
| Blend of boosting and transformer | 89.8% (88%–91%) | 0.97 | 0.66 | 0.065 | 89% | 91% | 23% |
| Sound name only | 57.6% (56%–59%) | 0.60 | 0.40 | 0.135 | 57% | 59% | 4% |

## Locked test scores, children under 16 only

| Model | Macro accuracy (95% interval) | AUROC | Macro F1 | Log loss | Wrong sounds found | Right sounds cleared | Flags that are right |
|---|---|---|---|---|---|---|---|
| Round-one winner | 83.5% (81%–86%) | 0.91 | 0.52 | 0.071 | 85% | 82% | 8% |
| Logistic regression | 83.2% (71%–88%) | 0.93 | 0.62 | 0.057 | 73% | 94% | 18% |
| Extra trees | 88.0% (76%–92%) | 0.96 | 0.62 | 0.052 | 84% | 93% | 17% |
| Gradient boosting | 89.0% (81%–92%) | 0.96 | 0.61 | 0.051 | 87% | 91% | 16% |
| Sequence network (GRU) (winner) | 88.2% (79%–93%) | 0.96 | 0.65 | 0.055 | 83% | 94% | 20% |
| Sentence transformer | 87.5% (81%–91%) | 0.96 | 0.64 | 0.065 | 82% | 93% | 19% |
| Sentence transformer with speech models | 82.2% (76%–86%) | 0.93 | 0.59 | 0.093 | 73% | 91% | 13% |
| Blend of boosting and transformer | 86.8% (77%–91%) | 0.96 | 0.63 | 0.053 | 80% | 93% | 18% |
| Sound name only | 54.2% (52%–57%) | 0.55 | 0.39 | 0.101 | 50% | 59% | 2% |

## Figures

![Macro accuracy of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)
![Each sound, round one against round two](figures/5_each_sound_round_one_and_two.png)

## Checks with the winner

On the locked speakers unless the row says development.

| Group | Speakers | Wrong sounds | Macro accuracy (95% interval) | AUROC |
|---|---|---|---|---|
| Children aged 6 to 9 | 38 | 276 | 91% (81%–93%) | 0.97 |
| Children aged 10 to 15 | 26 | 125 | 81% (73%–89%) | 0.96 |
| Adults | 61 | 1011 | 92% (90%–93%) | 0.97 |
| Girls under 16 | 27 | 75 | 85% (75%–91%) | 0.96 |
| Boys under 16 | 37 | 326 | 88% (78%–93%) | 0.96 |
| Gradient boosting that sees only the word (development) | 125 | 1991 | 90% (89%–91%) | 0.96 |
| The same, children only (development) | 58 | 113 | 81% (75%–86%) | 0.92 |
| Children with their own cut-off, Sequence network (GRU) (development) | 58 | 113 | 87% (84%–90%) | 0.94 |
| Children with their own cut-off, Sequence network (GRU) (locked) | 64 | 401 | 91% (87%–92%) | 0.96 |
| Children with their own cut-off, Round-one winner (development) | 58 | 113 | 86% (82%–89%) | 0.92 |
| Children with their own cut-off, Round-one winner (locked) | 64 | 401 | 84% (82%–86%) | 0.91 |

- **Winner.** It also scored highest in development.
- **New speakers.** On the locked test, the winner minus each other model: round-one winner 0.03 to 0.08, logistic regression 0.01 to 0.04, extra trees −0.00 to 0.03, gradient boosting −0.01 to 0.02, sentence transformer −0.00 to 0.02, sentence transformer with speech models 0.02 to 0.05, blend of boosting and transformer −0.00 to 0.02.
- **One word at a time.** The app records single words as well as sentences. A model that sees only the word reaches 89.8% in development (81% for children), against 90.4% for the same model with the whole sentence. So single words lose almost nothing.
- **By sound.** Weakest on the locked test: AE (82%), ER (82%), AW (79%). Best: S (97%), K (97%), AA (96%).
- **Better than luck.** With answers shuffled among the same sound, 9 runs of the winner averaged 54% and reached 56% at most (p = 0.10, the smallest possible with 9 runs).

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | Yes. The speech page records known words and sentences, and it knows which words were asked for. |
| What is missing? | The recogniser must run on a server (about 1.2 GB), and the app needs the list of sounds for each word. English only. |
| What could it safely show? | To the therapist: the sounds to listen to first, in order of doubt. To the child: nothing about a sound being wrong yet. |
| What must it not show? | A speech disorder score or label. |
| Licence limit? | None from the data. The recogniser is Apache 2.0. |

## Limits

- **Second use of the locked speakers.** Round one scored its models on them once. No round-two choice was made from them, but this is weaker evidence than a fresh test.
- The children's own cut-off was not in the plan. It was added after the development scores showed children well below adults, and before the locked children were scored with it.
- The speakers are Mandarin speakers reading English, not children with a speech sound disorder. Their mistakes come from a second language.
- The experts marked sounds while hearing the whole sentence. Part of the gain from context may be the model learning how experts mark, for example that mistakes come in groups.
- The large speech models were used as they are, not fine-tuned.
- Chances from the model are not well calibrated on new speakers; use the order of doubt, not the number.

## Files

- `tables/`: all metrics (all speakers and children), confusion matrices, ROC points, predictions per sound, by sound, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [model/winner.json](model/winner.json): the winner's inputs and how to use it
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors, which must stay with these files

The file with all the trained models (`models.joblib`) is not in this repository: opening that kind of file runs code, and the scripts can make it again.
