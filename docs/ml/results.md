# Machine learning results

**Six tournaments are done in round one, five more in round two, two in round three and one in round four. Round five trained three of the models again. The app uses the winners as seven heads. Speech, movement and touch count for a child's summary. Story, attention, looking and dyslexia are advice only.** [Which heads count and why](architecture.md#how-the-heads-run-in-the-platform). How they run is in [architecture.md](architecture.md#how-the-heads-run-in-the-platform). The [models that will learn from the platform's own play data](#models-from-the-platforms-own-play-data) have only been tried on made-up children. The speech test on children in therapy (PERCEPT-R) has not been run. An empty cell means not run. Add a row for every run, also the poor ones.

**Round one:**

| Tournament | Winner | Score in development | Score on the locked test | Used in the app |
|---|---|---|---|---|
| [Attention](#attention-first-tournament-adhd-label-or-not) | Logistic regression | AUROC 0.75 | AUROC 0.53 on a new study, close to guessing | Yes, as advice only |
| [Touch](#touch-first-tournament-which-age-group) | Random forest | AUROC 0.73 | AUROC 0.71 on new children from the same study | No. Not exact enough. Round two's model is used |
| [Dyslexia reading](#dyslexia-reading-first-tournament-dyslexia-or-not) | Logistic regression | AUROC 0.94 | AUROC 0.78 on new children from the same study | No. Research only, needs an eye tracker |
| [Story](#story-first-tournament-how-well-a-told-story-is-built) | BERT | Weighted kappa 0.59 | Weighted kappa 0.49 on new children from the same study, level with the simple models | Yes, the simple model for each story part, as advice only, on stories typed under a Story Time round. Joined with word counts in round five: right for 76% on average over the seven parts. A draft for a person to check |
| [Speech sounds](#speech-sounds-first-tournament-which-sounds-were-said-wrongly) | Recogniser match | AUROC 0.92 | AUROC 0.92 on new speakers, 0.91 on the children among them | No. Round two's model is used |
| [Movement](#movement-first-tournament-which-activity) | Temporal CNN | AUROC 0.82 | AUROC 0.84 on new children from the same study, level with logistic regression | No. Names the activity, not how well it was done. Round two's model is used |
| [Speech sounds, "r"](#speech-sounds-still-to-run-r-sound-percept-r) | Not run | | | |

**Round two**, scored by [macro accuracy](#round-two):

| Tournament | Winner | Score in development | Score on the locked test | Used in the app |
|---|---|---|---|---|
| [Speech sounds, whole sentence](#speech-sounds-round-two-hearing-the-whole-sentence) | Sequence network (GRU) | 91% | 91% on new speakers, 88% on the children among them. Round one: 85% and 83% | The same network, [trained again](external-validation/report.md) with 12 more adults: 87% and 79% on new speakers of the two studies. For a linked professional only, through the separate speech service. Not tested on children in therapy |
| [Movement, naming the move](#movement-round-two-naming-the-move) | Logistic regression | 85% | 91% on 8 new children from the same study | Yes, in the game Move Along, trained again in round five: 85%, and 93% on the same 8 children. Non-commercial data |
| [Touch, child or adult](#touch-round-two-child-or-adult) | Logistic regression | 95% | 31 of 31 new people from the same study, on a tablet with taps and drags. On a phone with taps alone: 72% | Yes, as a hint that a grown-up played. A round with taps alone is advice only, on a tablet too: 71% in cross-validation. Not yet tested on the app's own rounds |
| [Dyslexia, language games](#dyslexia-round-two-language-games) | Logistic regression | 79% | 80% on new children from the same study, 57% on tablets | Yes, as advice only, on a mouse or keyboard, for ages 7 to 17. Spanish children only |
| [Attention, EEG](#attention-round-two-eeg) | EEGNet | 78% | 70% on 30 new children from the same study | No. Paper only |

**Round three**, scored the same way:

| Tournament | Winner | Score in development | Score on the locked test | Used in the app |
|---|---|---|---|---|
| [Dyslexia, games on a tablet](#dyslexia-from-games-on-a-tablet) | Logistic regression | 71% | 75% on 279 new tablet children | Yes, as advice only, on a tablet and not on a phone, for ages 7 to 17. Spanish children only |
| [Eye tracking with an ordinary camera](#eye-tracking-with-an-ordinary-camera) | Small CNN on the eyes | 87% over 9 screen zones | 76% on 11 new people. Left, middle or right: 88% | Yes, as advice only: how long the child looked at the game, on a computer. Never tested on children |

**Round four**, scored the same way:

| Tournament | Winner | Score in development | Score on the locked test | Used in the app |
|---|---|---|---|---|
| [Eye tracking with GazeCapture added](#eye-tracking-with-gazecapture-added) | The small CNN of round three, trained on webcams only | 87% over 9 screen zones | 76% on 11 new people | Nothing changes |

## Attention, first tournament (ADHD label or not)

Run on 25 December 2026. **Read the [full report](attention/report.md)** and the [plan written before training](attention/protocol.md).

Question: can reaction times and mistakes alone tell children with an ADHD label from children without one? In a new study, no.

Data: OpenNeuro ds002424 for learning (79 children, 35 with ADHD) and ds005899 as the locked test (61 children, 26 with ADHD). Both are CC0. AUROC runs from 0.50 (guessing) to 1.00 (perfect).

| Contender | Learning study, AUROC (95% interval) | Locked test, AUROC (95% interval) | Locked test, balanced accuracy | ADHD missed | False alarms |
|---|---|---|---|---|---|
| **Logistic regression (winner)** | 0.75 (0.63–0.85) | 0.53 (0.38–0.68) | 58% | 16 of 26 | 8 of 35 |
| Mixed-effects model | 0.76 (0.64–0.86) | 0.51 (0.35–0.66) | 47% | 17 of 26 | 14 of 35 |
| Support vector machine | 0.72 (0.62–0.81) | 0.53 (0.38–0.68) | 51% | 16 of 26 | 13 of 35 |
| Random forest | 0.73 (0.61–0.83) | 0.50 (0.35–0.66) | 50% | 14 of 26 | 16 of 35 |
| Gradient boosting | 0.69 (0.58–0.80) | 0.50 (0.35–0.66) | 51% | 16 of 26 | 13 of 35 |

The mixed-effects model scored slightly higher in the learning study, but the difference could be luck, so the simpler model wins.

![AUROC of every model, on the learning study and the locked test](attention/figures/1_auroc_all_models.png)

**What it means for the platform**

- The app must not show an ADHD score, risk or label.
- Star Catcher can show a child's own reaction time, steadiness and missed stars against their earlier rounds. One round is too short to judge a change, so average several.

**For the paper**

| Figure | Files |
|---|---|
| AUROC of every model | [png](attention/figures/1_auroc_all_models.png), [pdf](attention/figures/1_auroc_all_models.pdf) |
| ROC curves | [png](attention/figures/2_roc_curves.png), [pdf](attention/figures/2_roc_curves.pdf) |
| Confusion matrices | [png](attention/figures/3_confusion_matrices.png), [pdf](attention/figures/3_confusion_matrices.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](attention/figures/4_winner_detail.png), [pdf](attention/figures/4_winner_detail.pdf) |
| Group differences by measure | [png](attention/figures/5_group_differences.png), [pdf](attention/figures/5_group_differences.pdf) |
| Repeatability by measure | [png](attention/figures/6_repeatability.png), [pdf](attention/figures/6_repeatability.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](attention/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](attention/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](attention/tables/roc_points.csv) |
| Predictions for each child, by study code | [predictions.csv](attention/tables/predictions.csv) |
| Group difference and repeatability of each measure | [measures.csv](attention/tables/measures.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](attention/tables/not_sure_tradeoff.csv) |
| Checks on age, sex and boys only | [confound_checks.csv](attention/tables/confound_checks.csv) |

## Touch, first tournament (which age group)

Run on 25 December 2026. **Read the [full report](touch/report.md)** and the [plan written before training](touch/protocol.md).

Question: can taps and drags alone tell whether a child is 3, 4, or 5 to 6 years old? Partly. The models separate the youngest from the oldest, but cannot pick out 4-year-olds.

Data: Children's Touch Input, 89 children. 66 for development and 23 locked. Both groups come from the same study, so this does not show that a model works elsewhere. Guessing gives an AUROC of 0.50 and an accuracy of about 33%.

| Contender | Development, AUROC (95% interval) | Locked test, AUROC (95% interval) | Locked test, accuracy | Locked test, macro F1 |
|---|---|---|---|---|
| Linear model | 0.73 (0.65–0.80) | 0.70 (0.57–0.83) | 61% | 0.61 |
| Support vector machine | 0.72 (0.65–0.78) | 0.72 (0.60–0.85) | 52% | 0.49 |
| **Random forest (winner)** | 0.73 (0.65–0.80) | 0.71 (0.56–0.83) | 52% | 0.52 |
| Gradient boosting | 0.67 (0.60–0.74) | 0.71 (0.53–0.85) | 48% | 0.46 |
| Small neural network | 0.77 (0.69–0.84) | 0.72 (0.58–0.86) | 52% | 0.53 |

The small neural network scored highest in development. Random forest is the simplest model whose gap to it could be luck, so it wins, but narrowly. On the locked test the five cannot be told apart.

![AUROC of every model, in development and on the locked test](touch/figures/1_auroc_all_models.png)

**The useful part: typical values by age.** Older children tap closer to the target and drag with less wobble. Middle value of all 89 children, and of 30 adults:

| | Age 3 | Age 4 | Age 5–6 | Adult |
|---|---|---|---|---|
| Tap distance from target, phone | 32 px | 23 px | 18 px | 13 px |
| Tap distance from target, tablet | 37 px | 29 px | 23 px | 18 px |
| Drag wobble, phone (share of the path) | 7.8% | 5.1% | 3.7% | 3.0% |
| Drag wobble, tablet (share of the path) | 4.9% | 3.2% | 2.7% | 2.2% |

**What it means for the platform**

- The app must not show a "touch age", a delay or a sign of any condition.
- Bubble Pop and Trace Trail can show a child's own tap accuracy and steadiness over time.
- These typical values cannot be shown to families yet. The app's games have other shapes and sizes, so a range must first be checked on them.
- Ask the authors before using the data in a paid product.

**For the paper**

| Figure | Files |
|---|---|
| AUROC of every model | [png](touch/figures/1_auroc_all_models.png), [pdf](touch/figures/1_auroc_all_models.pdf) |
| ROC curves | [png](touch/figures/2_roc_curves.png), [pdf](touch/figures/2_roc_curves.pdf) |
| Confusion matrices | [png](touch/figures/3_confusion_matrices.png), [pdf](touch/figures/3_confusion_matrices.pdf) |
| Winner: ROC by age, calibration, "not sure" | [png](touch/figures/4_winner_detail.png), [pdf](touch/figures/4_winner_detail.pdf) |
| Typical values by age | [png](touch/figures/5_typical_values_by_age.png), [pdf](touch/figures/5_typical_values_by_age.pdf) |
| Each measure: link with age, and agreement between phone and tablet | [png](touch/figures/6_measures.png), [pdf](touch/figures/6_measures.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](touch/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](touch/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](touch/tables/roc_points.csv) |
| Predictions for each child, by study number | [predictions.csv](touch/tables/predictions.csv) |
| Typical values by age | [typical_values_by_age.csv](touch/tables/typical_values_by_age.csv) |
| Link with age and agreement between devices | [measures.csv](touch/tables/measures.csv) |
| Every measure for each person and device | [measures_by_device.csv](touch/tables/measures_by_device.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](touch/tables/not_sure_tradeoff.csv) |
| Checks on device, sex, completion and adults | [checks.csv](touch/tables/checks.csv) |

Keep the [dataset's licence notice](touch/DATA_LICENSE.txt) with these files.

## Dyslexia reading, first tournament (dyslexia or not)

Run on 25 December 2026. **Read the [full report](dyslexia/report.md)** and the [plan written before training](dyslexia/protocol.md). Research only.

Question: can eye movements during reading tell children with dyslexia from children without it, and do they add anything to timing the reading? They can to some extent, but **reading time alone did as well.**

Data: [ETDD70](https://doi.org/10.5281/zenodo.13332134) by Dostalova and others, CC BY 4.0. 70 Czech children aged 9–10, half with dyslexia. 52 for development and 18 locked, all from the same study. Guessing gives an AUROC of 0.50 and an accuracy of 50%.

| Contender | Development, AUROC (95% interval) | Locked test, AUROC (95% interval) | Locked test, accuracy | Dyslexia missed | False alarms |
|---|---|---|---|---|---|
| **Logistic regression (winner)** | 0.94 (0.88–0.99) | 0.78 (0.52–0.95) | 67% | 4 of 9 | 2 of 9 |
| Support vector machine | 0.94 (0.87–0.99) | 0.85 (0.64–1.00) | 67% | 3 of 9 | 3 of 9 |
| Random forest | 0.92 (0.83–0.98) | 0.81 (0.58–0.98) | 72% | 3 of 9 | 2 of 9 |
| Gradient boosting | 0.91 (0.83–0.97) | 0.83 (0.58–1.00) | 72% | 2 of 9 | 3 of 9 |
| Small neural network | 0.93 (0.85–0.98) | 0.84 (0.63–0.98) | 78% | 4 of 9 | 0 of 9 |
| Sequence network (CNN) | 0.93 (0.85–0.98) | 0.86 (0.63–1.00) | 72% | 4 of 9 | 1 of 9 |
| *Comparison: reading time only* | 0.95 (0.87–1.00) | 0.89 (0.70–1.00) | 72% | 2 of 9 | 3 of 9 |

Logistic regression scored highest in development and is also the simplest. The locked test is too small to rank the models: one child changes the accuracy by about 6 points.

![AUROC of every model and of reading time only, in development and on the locked test](dyslexia/figures/1_auroc_all_models.png)

**Read these scores with care**

- **The task resembles the diagnosis.** The dataset's page says its reading tasks are based on the paper tests used to diagnose dyslexia in the Czech Republic. Slow reading may score well partly for that reason.
- All children are Czech and aged 9–10. English and Hindi are written differently, so the result may not carry over.
- The highest child numbers all belong to children with dyslexia. A check found no sign that the winner relies on this, but the check is small.

**What it means for the platform**

- The app must not show a dyslexia score or label. The winner needs an eye tracker, which families do not have.
- A short timed read-aloud task is a possible later idea. It could show a child's own reading time on texts of matched difficulty. No game does this today.

**For the paper**

| Figure | Files |
|---|---|
| AUROC of every model | [png](dyslexia/figures/1_auroc_all_models.png), [pdf](dyslexia/figures/1_auroc_all_models.pdf) |
| ROC curves | [png](dyslexia/figures/2_roc_curves.png), [pdf](dyslexia/figures/2_roc_curves.pdf) |
| Confusion matrices | [png](dyslexia/figures/3_confusion_matrices.png), [pdf](dyslexia/figures/3_confusion_matrices.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](dyslexia/figures/4_winner_detail.png), [pdf](dyslexia/figures/4_winner_detail.pdf) |
| Group differences by measure | [png](dyslexia/figures/5_group_differences.png), [pdf](dyslexia/figures/5_group_differences.pdf) |
| Reading time by task | [png](dyslexia/figures/6_reading_time.png), [pdf](dyslexia/figures/6_reading_time.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](dyslexia/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](dyslexia/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](dyslexia/tables/roc_points.csv) |
| Predictions for each child, by study number | [predictions.csv](dyslexia/tables/predictions.csv) |
| Group difference of each measure | [measures.csv](dyslexia/tables/measures.csv) |
| Every measure for each child and task | [measures_by_task.csv](dyslexia/tables/measures_by_task.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](dyslexia/tables/not_sure_tradeoff.csv) |
| Checks on each task, and without reading time | [checks.csv](dyslexia/tables/checks.csv) |

Keep the [credit to the dataset's authors](dyslexia/DATA_LICENSE.txt) with these files.

## Story, first tournament (how well a told story is built)

Run on 25 December 2026. **Read the [full report](story/report.md)** and the [plan written before training](story/protocol.md).

Question: can a model score a child's told story as closely as a second trained person would? Not yet. BERT won in development, but **on new children it was level with the simple models, and it agreed with the first rater less than a second human did.**

Data: [Automated Narrative Analysis](https://doi.org/10.26078/CATV-BM75) by Gillam, Jones and Fox, CC BY 4.0. Typed transcripts of US children aged 5 to 9 telling one picture story about aliens, in English. 330 children for development and 83 locked, all from the same study. Each story has seven scores from 0 to 3.

The main score is the weighted kappa, averaged over the seven scores. It measures agreement with the rater: 0 is luck, 1 is perfect, and big misses count more.

| Contender | Development, weighted kappa (95% interval) | Locked test, weighted kappa (95% interval) | Locked test, AUROC | Locked test, same score as the rater |
|---|---|---|---|---|
| Logistic regression | 0.52 (0.48–0.56) | 0.48 (0.38–0.56) | 0.80 | 62% |
| Word counts | 0.45 (0.41–0.48) | 0.42 (0.32–0.52) | 0.81 | 62% |
| Random forest | 0.51 (0.48–0.55) | 0.48 (0.38–0.56) | 0.81 | 60% |
| Gradient boosting | 0.50 (0.47–0.54) | 0.49 (0.40–0.56) | 0.82 | 61% |
| Sentence embeddings | 0.49 (0.46–0.53) | 0.49 (0.40–0.58) | 0.81 | 61% |
| **BERT, fine-tuned (winner)** | 0.59 (0.55–0.62) | 0.49 (0.38–0.58) | 0.79 | 64% |
| Small language model | 0.33 (0.28–0.38) | 0.28 (0.17–0.37) | 0.70 | 50% |
| *Comparison: story length only* | 0.39 (0.35–0.44) | 0.39 (0.28–0.48) | 0.74 | 54% |

BERT's lead in development was clear enough that the tie rule did not apply. AUROC here asks whether a part of the story is clearly there.

An expert also scored 50 of the locked stories. On those 50:

| Compared with the first rater | Weighted kappa (95% interval) |
|---|---|
| The expert, a second human | 0.59 (0.47–0.68) |
| BERT | 0.45 (0.31–0.58) |

BERT was about level with the expert on character, plan, action and ending. It was behind on setting, problem and describing phrases.

![Weighted kappa and AUROC of every model, in development and on the locked test](story/figures/1_kappa_and_auroc_all_models.png)

**Read these scores with care**

- **The published result was not reproduced.** The [2019 study](https://doi.org/10.1371/journal.pone.0224634) that made the data reports an average of 0.92 for BERT. The reason for the difference is not known, and the two setups differ. Running the original setup with a strict split would be needed before saying more in a paper.
- One story, one language, one country. The data has no age, gender or diagnosis for each child, so fairness could not be tested.

**What it means for the platform**

- The app records a child telling a story but has no typed transcript, which every contender needs. Speech recognition on children makes mistakes, and their effect is not tested.
- With a transcript, a model could draft scores for a therapist to confirm or change. Logistic regression would be the practical choice, because it did as well on new children and is tiny.
- The app must not show a language disorder score or label. It has also not been shown to work on the app's own stories, or in Hindi.

**For the paper**

| Figure | Files |
|---|---|
| Weighted kappa and AUROC of every model | [png](story/figures/1_kappa_and_auroc_all_models.png), [pdf](story/figures/1_kappa_and_auroc_all_models.pdf) |
| Winner: ROC curves | [png](story/figures/2_roc_curves_winner.png), [pdf](story/figures/2_roc_curves_winner.pdf) |
| Winner: confusion matrices | [png](story/figures/3_confusion_matrices_winner.png), [pdf](story/figures/3_confusion_matrices_winner.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](story/figures/4_winner_detail.png), [pdf](story/figures/4_winner_detail.pdf) |
| Winner against a second human | [png](story/figures/5_model_vs_human.png), [pdf](story/figures/5_model_vs_human.pdf) |
| Weighted kappa by part of the story and model | [png](story/figures/6_kappa_by_part.png), [pdf](story/figures/6_kappa_by_part.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](story/tables/all_metrics.csv) |
| Metrics for each part of the story | [metrics_by_part.csv](story/tables/metrics_by_part.csv) |
| Models and the expert on the 50 double-scored stories | [human_agreement.csv](story/tables/human_agreement.csv) |
| Confusion matrices | [confusion_matrices.csv](story/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](story/tables/roc_points.csv) |
| Predictions for each child, by study number | [predictions.csv](story/tables/predictions.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](story/tables/not_sure_tradeoff.csv) |
| Other checks | [checks.csv](story/tables/checks.csv) |

Keep the [credit to the dataset's authors](story/DATA_LICENSE.txt) with these files.

## Speech sounds, first tournament (which sounds were said wrongly)

Run on 26 December 2026. **Read the [full report](speech/report.md)** and the [plan written before training](speech/protocol.md).

Question: when someone reads known words, can a model tell which sounds were said wrongly? It ranks them well, also for new children. **But it is not ready to tell a child "that was wrong": with the chosen cut-off, only 24% of its flags on children are right.**

Data: [speechocean762](https://www.openslr.org/101/) by Zhang and others, CC BY 4.0. 5,000 English sentences read by 250 Mandarin speakers, with 94,445 sounds each scored by five experts. 125 speakers for development and the other 125 locked, 64 of them children under 16. Only 3.6% of the sounds are wrong.

| Contender | Development, AUROC (95% interval) | Locked test, AUROC (95% interval) | Locked test, children only | Children: wrong sounds found | Children: flags that are right |
|---|---|---|---|---|---|
| Logistic regression | 0.85 (0.83–0.88) | 0.81 (0.74–0.86) | 0.66 (0.50–0.79) | 13% | 12% |
| **Recogniser match (winner)** | 0.92 (0.91–0.94) | 0.92 (0.90–0.93) | 0.91 (0.89–0.93) | 38% | 24% |
| Gradient boosting | 0.87 (0.84–0.89) | 0.83 (0.78–0.88) | 0.71 (0.62–0.80) | 17% | 14% |
| Small CNN | 0.81 (0.77–0.84) | 0.73 (0.64–0.81) | 0.55 (0.33–0.72) | 7% | 4% |
| wav2vec2 | 0.86 (0.83–0.89) | 0.84 (0.78–0.89) | 0.66 (0.56–0.76) | 4% | 6% |
| WavLM | 0.87 (0.84–0.89) | 0.86 (0.83–0.90) | 0.76 (0.72–0.82) | 9% | 13% |
| Whisper | 0.87 (0.84–0.89) | 0.82 (0.78–0.85) | 0.70 (0.64–0.74) | 10% | 6% |
| *Comparison: name of the sound only* | 0.60 (0.58–0.61) | 0.60 (0.57–0.62) | 0.55 (0.52–0.60) | 12% | 2% |

The winner is a public speech recogniser that says how well it heard each expected sound, followed by logistic regression. It led clearly, so the tie rule was not needed.

![AUROC of every model for all speakers and for children, in development and on the locked test](speech/figures/1_auroc_all_models.png)

**Read these scores with care**

- **These are second-language readers, not children with a speech sound disorder.** The locked speakers come from the same collection.
- A trained listener is far better. At the same number of false flags, the experts found 88% of the children's wrong sounds and the winner 42%.
- It is weakest on "r" (0.83), a sound many children in speech therapy work on.
- wav2vec2, WavLM and Whisper were used as they are. Fine-tuning them might close the gap, so this does not show they are worse in general.

**What it means for the platform**

- This is the best candidate for the first model in the app. The app already records words and sentences, and knows which words were asked for.
- It could show a therapist which sounds to listen to first. It should not yet tell a child that a sound was wrong.
- It needs a server for the recogniser (about 1.2 GB) and a list of sounds for each word. It works for English only.
- The app must not show a speech disorder score or label.

**For the paper**

| Figure | Files |
|---|---|
| AUROC of every model | [png](speech/figures/1_auroc_all_models.png), [pdf](speech/figures/1_auroc_all_models.pdf) |
| ROC curves | [png](speech/figures/2_roc_curves.png), [pdf](speech/figures/2_roc_curves.pdf) |
| Confusion matrices | [png](speech/figures/3_confusion_matrices.png), [pdf](speech/figures/3_confusion_matrices.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](speech/figures/4_winner_detail.png), [pdf](speech/figures/4_winner_detail.pdf) |
| Winner against each expert | [png](speech/figures/5_model_vs_experts.png), [pdf](speech/figures/5_model_vs_experts.pdf) |
| Winner by sound | [png](speech/figures/6_by_sound.png), [pdf](speech/figures/6_by_sound.pdf) |

| Table | File |
|---|---|
| Every metric for every model, for all speakers, children and adults | [all_metrics.csv](speech/tables/all_metrics.csv) |
| Winner by sound | [by_sound_locked_test.csv](speech/tables/by_sound_locked_test.csv) |
| Winner by age and sex of the children | [checks_locked_test.csv](speech/tables/checks_locked_test.csv) |
| Agreement with each expert | [expert_agreement.csv](speech/tables/expert_agreement.csv) |
| Confusion matrices | [confusion_matrices.csv](speech/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](speech/tables/roc_points.csv) |
| Predictions for each sound, by study number | [predictions.csv](speech/tables/predictions.csv) |
| Flags that are right when allowed to say "not sure" | [not_sure_tradeoff.csv](speech/tables/not_sure_tradeoff.csv) |

Keep the [credit to the dataset's authors](speech/DATA_LICENSE.txt) with these files.

## Movement, first tournament (which activity)

Run on 26 December 2026. **Read the [full report](movement/report.md)** and the [plan written before training](movement/protocol.md).

Question: can a model tell from upper-body movement whether a child is taking turns, imitating, or following someone's gaze and pointing (joint attention)? Mostly yes. **It names the activity. It cannot say how well the child did it, because the data has no such label.**

Data: [DREAM](https://doi.org/10.5878/17p8-6k13) by Billing and others, **CC BY-NC-SA 4.0: non-commercial, and anything built on it carries the same licence.** Autistic children aged 2 to 6 in therapy with a robot or a therapist, as 3D body points. 2,013 recordings of 42 children for development, and 680 of 14 locked children from the same study.

AUROC is averaged over the three activities. Guessing gives 0.50, and a balanced accuracy of 33%.

| Contender | Development, AUROC (95% interval) | Locked test, AUROC (95% interval) | Locked test, balanced accuracy |
|---|---|---|---|
| Logistic regression | 0.81 (0.78–0.83) | 0.84 (0.80–0.89) | 68% |
| Distance matching | 0.69 (0.67–0.71) | 0.69 (0.64–0.74) | 44% |
| Random forest | 0.79 (0.76–0.81) | 0.84 (0.80–0.87) | 66% |
| LSTM | 0.81 (0.79–0.83) | 0.83 (0.79–0.87) | 68% |
| **Temporal CNN (winner)** | 0.82 (0.80–0.85) | 0.84 (0.79–0.88) | 69% |
| Graph network | 0.81 (0.79–0.84) | 0.83 (0.79–0.87) | 69% |
| Small transformer | 0.83 (0.80–0.85) | 0.85 (0.81–0.88) | 69% |
| *Comparison: recording length only* | 0.75 (0.71–0.79) | 0.71 (0.65–0.76) | 54% |

The small transformer scored highest in development. The simpler temporal CNN was too close to call, so it wins by the tie rule. On the new children, logistic regression did as well.

![AUROC of every model, in development and on the locked test](movement/figures/1_auroc_all_models.png)

**Read these scores with care**

- Imitation is easy to spot (0.94). Joint attention is hard (0.74): only 32% of the recordings the winner calls joint attention really are.
- Recording length alone reaches 0.86 on joint attention, better than any model. The models never see the length.
- All the children are autistic and most are boys. Girls scored lower in development (0.77 against 0.84), but there were only 7.

**What it means for the platform**

- None yet. The app saves no body points, and it already knows which game is being played.
- Copy Cat needs a different model, one that checks whether a move was copied. That needs the platform's own rounds, where a grown-up marks each move copied, partly copied or not.
- The licence allows a paper, not a paid product.
- The app must not show an autism score or label. The data has no comparison group.

**For the paper**

| Figure | Files |
|---|---|
| AUROC of every model | [png](movement/figures/1_auroc_all_models.png), [pdf](movement/figures/1_auroc_all_models.pdf) |
| Winner: ROC curves | [png](movement/figures/2_roc_curves_winner.png), [pdf](movement/figures/2_roc_curves_winner.pdf) |
| Confusion matrices | [png](movement/figures/3_confusion_matrices.png), [pdf](movement/figures/3_confusion_matrices.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](movement/figures/4_winner_detail.png), [pdf](movement/figures/4_winner_detail.pdf) |
| Winner: other checks | [png](movement/figures/5_checks.png), [pdf](movement/figures/5_checks.pdf) |
| What differs between the activities | [png](movement/figures/6_what_differs.png), [pdf](movement/figures/6_what_differs.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](movement/tables/all_metrics.csv) |
| Metrics for each activity | [metrics_by_activity.csv](movement/tables/metrics_by_activity.csv) |
| Movement measures by activity | [measures_by_activity.csv](movement/tables/measures_by_activity.csv) |
| Confusion matrices | [confusion_matrices.csv](movement/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](movement/tables/roc_points.csv) |
| Predictions for each recording, by study number | [predictions.csv](movement/tables/predictions.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](movement/tables/not_sure_tradeoff.csv) |
| Other checks | [checks.csv](movement/tables/checks.csv) |

Keep the [credit and licence notice](movement/DATA_LICENSE.txt) with these files.

## Round two

Round two asked new questions, or used new data or models, with one main score. **Macro accuracy** is the average of the share of each class that is named correctly, so a model cannot score well by always giving the common answer. With two classes, guessing gives 50%. The target was 90%, and the minimum 80%.

The first three heads reached the target on the locked test, but two of them were tested on few people. **None of the winners has yet held up on a second study.** The only one tried on one, dyslexia, failed there. The round-one results above are unchanged.

## Speech sounds, round two (hearing the whole sentence)

Run on 26 December 2026. **Read the [full report](round-2/speech-in-context/report.md)** and the [plan written before training](round-2/speech-in-context/protocol.md).

Question: the same as in round one, which sounds were said wrongly? The new models also hear the sounds around each one, and what the recogniser heard instead. **That lifts the score from 85% to 91% on new speakers. About three in four flags are still false alarms,** because wrong sounds are rare.

Data: [speechocean762](https://www.openslr.org/101/) by Zhang and others, CC BY 4.0, with the same split as round one: 125 speakers for development and 125 locked, 64 of them children under 16.

| Contender | Development, macro accuracy (95% interval) | Locked test, macro accuracy (95% interval) | Locked test, AUROC | Locked test, children only |
|---|---|---|---|---|
| Round-one winner | 85% (83–86) | 85% (83–86) | 0.92 | 83% (81–86) |
| Logistic regression | 90% (89–91) | 88% (84–90) | 0.95 | 83% (71–88) |
| Extra trees | 90% (89–91) | 90% (87–91) | 0.96 | 88% (76–92) |
| Gradient boosting | 90% (89–92) | 90% (88–91) | 0.96 | 89% (81–92) |
| **Sequence network, GRU (winner)** | 91% (90–93) | 91% (88–92) | 0.97 | 88% (79–93) |
| Sentence transformer | 90% (88–91) | 90% (88–91) | 0.96 | 88% (81–91) |
| Sentence transformer with speech models | 87% (86–89) | 87% (85–89) | 0.94 | 82% (76–86) |
| Blend of boosting and transformer | 90% (89–92) | 90% (88–91) | 0.97 | 87% (77–91) |
| *Comparison: name of the sound only* | 56% (55–58) | 58% (56–59) | 0.60 | 54% (52–57) |

![Macro accuracy of every speech model, in development and on the locked test](round-2/speech-in-context/figures/1_macro_accuracy_all_models.png)

**Read these scores with care**

- On the new speakers the winner finds 1,262 of 1,412 wrong sounds and clears 92% of the right ones. Only 26% of its flags are right, and 20% on children.
- The locked speakers were used a second time. Nothing was chosen from them, but this is weaker evidence than a fresh test.
- Children do better with a cut-off of their own: 91% (87–92). That cut-off was added after the plan was written, and before the locked children were scored with it.
- Children aged 10 to 15 are the weak spot, at 81%.
- The speakers are Mandarin speakers reading English, not children in speech therapy.

**What it means for the platform**

- It is still the best candidate for the app: it could show a therapist which sounds to listen to first.
- Single words work almost as well as sentences in development (90% for both), and the app records both.
- It must not tell a child that a sound was wrong, and it must not give a speech disorder score.
- It needs a recogniser of about 1.2 GB on a server, a list of sounds for each word, and a test on children in therapy.

**For the paper**

| Figure | Files |
|---|---|
| Macro accuracy of every model | [png](round-2/speech-in-context/figures/1_macro_accuracy_all_models.png), [pdf](round-2/speech-in-context/figures/1_macro_accuracy_all_models.pdf) |
| ROC curves | [png](round-2/speech-in-context/figures/2_roc_curves.png), [pdf](round-2/speech-in-context/figures/2_roc_curves.pdf) |
| Winner: confusion matrices | [png](round-2/speech-in-context/figures/3_confusion_matrices_winner.png), [pdf](round-2/speech-in-context/figures/3_confusion_matrices_winner.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](round-2/speech-in-context/figures/4_winner_detail.png), [pdf](round-2/speech-in-context/figures/4_winner_detail.pdf) |
| Each sound, round one against round two | [png](round-2/speech-in-context/figures/5_each_sound_round_one_and_two.png), [pdf](round-2/speech-in-context/figures/5_each_sound_round_one_and_two.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](round-2/speech-in-context/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](round-2/speech-in-context/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](round-2/speech-in-context/tables/roc_points.csv) |
| Predictions for each sound, by study number | [predictions.csv](round-2/speech-in-context/tables/predictions.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](round-2/speech-in-context/tables/not_sure_tradeoff.csv) |
| Other checks | [checks.csv](round-2/speech-in-context/tables/checks.csv) |
| All results in one file | [results.json](round-2/speech-in-context/tables/results.json) |
| Each sound on the locked test | [by_sound_locked_test.csv](round-2/speech-in-context/tables/by_sound_locked_test.csv) |

Keep the [credit and licence notice](round-2/speech-in-context/DATA_LICENSE.txt) with these files.

## Movement, round two (naming the move)

Run on 26 December 2026. **Read the [full report](round-2/movement-named-moves/report.md)** and the [plan written before training](round-2/movement-named-moves/protocol.md).

Question: which of 11 named moves is being done, such as arm swing, drumming or tree pose? **Mostly yes, on only 8 new children. It names the move. It cannot say who did it or how well.**

Data: [MMASD](https://github.com/Li-Jicheng/MMASD-A-Multimodal-Dataset-for-Autism-Intervention-Analysis) by Li and others: 1,690 usable clips of 32 autistic children aged 5 to 12 in play therapy, as 3D body points. 24 children for development and 8 locked. The data page states no licence and the paper is CC BY-NC-SA 4.0, so everything here is treated as **non-commercial**.

Three groups of children did three sets of moves. "Within the group" lets the model choose only among the moves of the clip's own group, as the app would, because it knows which game is on.

| Contender | Development, all moves (95% interval) | Development, within the group | Locked test, all moves (95% interval) | Locked test, within the group |
|---|---|---|---|---|
| **Logistic regression (winner)** | 85% (79–92) | 89% (84–94) | 91% (87–96) | 94% (88–98) |
| Random forest | 79% (73–87) | 83% (78–89) | 89% (82–95) | 89% (82–95) |
| Gradient boosting | 81% (76–87) | 84% (80–89) | 92% (86–97) | 92% (86–97) |
| GRU network | 89% (84–94) | 91% (87–95) | 97% (93–100) | 98% (94–100) |
| Temporal CNN | 86% (81–91) | 89% (84–94) | 95% (89–97) | 96% (90–98) |
| Graph network | 83% (78–89) | 86% (82–91) | 95% (88–97) | 96% (91–98) |
| Small transformer | 90% (85–95) | 93% (89–97) | 96% (94–99) | 96% (94–99) |
| *Comparison: clip length and number of people* | 9% (6–14) | 24% (20–30) | 25% (18–29) | 39% (31–44) |

The small transformer scored highest in development. Logistic regression was too close to call, so it wins by the tie rule. On the new children the transformer was clearly ahead, so it is the one to carry into the next study.

![Macro accuracy of every movement model, in development and on the locked test](round-2/movement-named-moves/figures/1_macro_accuracy_all_models.png)

**Read these scores with care**

- Eight locked children, two of them doing yoga. Frog pose fell from 99% in development to 58% on them.
- The files do not say who is the child and who is the therapist, so each answer is averaged over everyone in the clip. With only the person seen longest, the score falls from 85% to 74%.
- Mixing the same children into training and test raises the development score from 85% to 94%. Some published scores on this data use that kind of split, and others keep sessions apart.

**What it means for the platform**

- It shows that a camera model for Copy Cat is possible. Such a model could say "that looked like the move" and leave the record to the therapist.
- The app saves no body points today, and its moves are different ones. It would need its own body tracking, its own rounds and a new test.
- It must not show an autism score or judge how well a child moves.
- Ask the authors about the licence before any use in a product.

**For the paper**

| Figure | Files |
|---|---|
| Macro accuracy of every model | [png](round-2/movement-named-moves/figures/1_macro_accuracy_all_models.png), [pdf](round-2/movement-named-moves/figures/1_macro_accuracy_all_models.pdf) |
| Winner: confusion matrices | [png](round-2/movement-named-moves/figures/2_confusion_matrices_winner.png), [pdf](round-2/movement-named-moves/figures/2_confusion_matrices_winner.pdf) |
| Each move | [png](round-2/movement-named-moves/figures/3_each_move.png), [pdf](round-2/movement-named-moves/figures/3_each_move.pdf) |
| Winner: ROC curves | [png](round-2/movement-named-moves/figures/4_roc_curves_winner.png), [pdf](round-2/movement-named-moves/figures/4_roc_curves_winner.pdf) |
| Checks | [png](round-2/movement-named-moves/figures/5_checks.png), [pdf](round-2/movement-named-moves/figures/5_checks.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](round-2/movement-named-moves/tables/all_metrics.csv) |
| Metrics for each move | [metrics_by_activity.csv](round-2/movement-named-moves/tables/metrics_by_activity.csv) |
| Confusion matrices | [confusion_matrices.csv](round-2/movement-named-moves/tables/confusion_matrices.csv) |
| Winner: ROC points | [roc_points_winner.csv](round-2/movement-named-moves/tables/roc_points_winner.csv) |
| Predictions for each clip, by study number | [predictions.csv](round-2/movement-named-moves/tables/predictions.csv) |
| Other checks | [checks.csv](round-2/movement-named-moves/tables/checks.csv) |
| All results in one file | [results.json](round-2/movement-named-moves/tables/results.json) |

Keep the [credit and licence notice](round-2/movement-named-moves/DATA_LICENSE.txt) with these files.

## Touch, round two (child or adult)

Run on 26 December 2026. **Read the [full report](round-2/touch-child-or-adult/report.md)** and the [plan written before training](round-2/touch-child-or-adult/protocol.md).

Question: was a round played by a young child or by an adult? **Yes, nearly always. This tells who is playing. It says nothing about a child's ability.**

Data: [Children's Touch Input](https://raduvatavu.usv.ro/projects/ChildrenTouchInput/) by Vatavu and others: 89 children aged 3 to 6 and 30 adults. 88 people for development (22 adults) and 31 locked (8 adults).

| Contender | Development, macro accuracy (95% interval) | Development, AUROC | Locked test, macro accuracy |
|---|---|---|---|
| **Logistic regression (winner)** | 95% (89–99) | 0.99 | 31 of 31 people right |
| Nearest neighbours | 95% (90–99) | 0.99 | 31 of 31 |
| Support vector machine | 95% (90–99) | 0.99 | 31 of 31 |
| Random forest | 95% (88–100) | 0.98 | 31 of 31 |
| Gradient boosting | 93% (86–98) | 0.97 | 31 of 31 |
| Small neural network | 95% (90–99) | 1.00 | 31 of 31 |
| Blend of three | 95% (88–100) | 0.99 | 31 of 31 |
| *Comparison: trials finished only* | 90% (82–96) | 0.97 | 98% (93–100) |

![Macro accuracy of every touch model, in development and on the locked test](round-2/touch-child-or-adult/figures/1_macro_accuracy_all_models.png)

**Read these scores with care**

- Quote the 95%, not the 100%. Eight adults out of eight also fits a true rate as low as 63%.
- Eight locked adults had been part of two earlier quick looks at the data.
- The children were 3 to 6. Most children in the app are older and touch more like adults, so expect lower scores there.
- One laboratory, on devices from around 2015.

**What it means for the platform**

- With only the measures the app can save, the score stays at 95%, or 90% on a phone alone.
- It could quietly tell a therapist "this round may have been played by an adult", so that the round can be left out of progress charts. It needs a test on the app's own rounds first.
- It must not say anything about a child's age or ability.

**For the paper**

| Figure | Files |
|---|---|
| Macro accuracy of every model | [png](round-2/touch-child-or-adult/figures/1_macro_accuracy_all_models.png), [pdf](round-2/touch-child-or-adult/figures/1_macro_accuracy_all_models.pdf) |
| ROC curves | [png](round-2/touch-child-or-adult/figures/2_roc_curves.png), [pdf](round-2/touch-child-or-adult/figures/2_roc_curves.pdf) |
| Winner: confusion matrices | [png](round-2/touch-child-or-adult/figures/3_confusion_matrices_winner.png), [pdf](round-2/touch-child-or-adult/figures/3_confusion_matrices_winner.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](round-2/touch-child-or-adult/figures/4_winner_detail.png), [pdf](round-2/touch-child-or-adult/figures/4_winner_detail.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](round-2/touch-child-or-adult/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](round-2/touch-child-or-adult/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](round-2/touch-child-or-adult/tables/roc_points.csv) |
| Predictions for each person, by study number | [predictions.csv](round-2/touch-child-or-adult/tables/predictions.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](round-2/touch-child-or-adult/tables/not_sure_tradeoff.csv) |
| Other checks | [checks.csv](round-2/touch-child-or-adult/tables/checks.csv) |
| All results in one file | [results.json](round-2/touch-child-or-adult/tables/results.json) |

Keep the [credit and licence notice](round-2/touch-child-or-adult/DATA_LICENSE.txt) with these files.

## Dyslexia, round two (language games)

Run on 26 December 2026. **Read the [full report](round-2/dyslexia-games/report.md)** and the [plan written before training](round-2/dyslexia-games/protocol.md).

Question: can short language games find children with a dyslexia diagnosis, without an eye tracker? **On the same kind of computer, partly. On tablets, no.**

Data: [Rello and others, 2020](https://doi.org/10.1371/journal.pone.0241687): Spanish children aged 7 to 17 who played 32 game questions. 2,915 children for development (314 with dyslexia), 729 locked (78), and a separate tablet study of 1,395 (148). The paper is CC BY 4.0. The data page states no licence.

| Contender | Development, macro accuracy (95% interval) | Locked test, macro accuracy (95% interval) | Locked test, AUROC | Tablet study, macro accuracy (95% interval) |
|---|---|---|---|---|
| **Logistic regression (winner)** | 79% (77–81) | 80% (76–85) | 0.87 | 57% (54–60) |
| Support vector machine | 79% (76–81) | 78% (74–83) | 0.88 | 53% (49–57) |
| Random forest | 78% (75–80) | 83% (78–87) | 0.90 | 59% (56–63) |
| Gradient boosting | 79% (77–81) | 81% (76–86) | 0.89 | 60% (56–64) |
| Small neural network | 75% (73–77) | 76% (72–80) | 0.83 | 52% (50–55) |
| Question transformer | 77% (75–79) | 79% (75–84) | 0.88 | 56% (53–60) |
| Blend of three | 79% (77–81) | 82% (78–86) | 0.90 | 60% (56–64) |
| *Comparison: age, sex and languages only* | 69% (66–71) | 71% (65–76) | 0.75 | 50% (49–52) |

![Macro accuracy of every dyslexia model, in development, on the locked test and on tablets](round-2/dyslexia-games/figures/1_macro_accuracy_all_models.png)

**Read these scores with care**

- The winner finds 63 of 78 children with dyslexia and wrongly flags one in five of the others, so only 33% of its flags are right.
- **The game answers alone reach 70%.** Part of the 80% comes from background answers: the child's native language, which follows how the children were recruited, and very probably whether the child has failed a language subject at school.
- On the tablet study, close to guessing: it finds 23% of the children with dyslexia.
- All the desktop children were looked at once before the split was made.

**What it means for the platform**

- Not usable in the app. The games are Spanish, and the model does not carry over from one device to another.
- An English or Hindi version would need its own questions and its own data, for each kind of device.
- It must never say that a child has dyslexia. At most, a flag would be a reason to see a specialist.

**For the paper**

| Figure | Files |
|---|---|
| Macro accuracy of every model | [png](round-2/dyslexia-games/figures/1_macro_accuracy_all_models.png), [pdf](round-2/dyslexia-games/figures/1_macro_accuracy_all_models.pdf) |
| ROC curves | [png](round-2/dyslexia-games/figures/2_roc_curves.png), [pdf](round-2/dyslexia-games/figures/2_roc_curves.pdf) |
| Winner: confusion matrices | [png](round-2/dyslexia-games/figures/3_confusion_matrices_winner.png), [pdf](round-2/dyslexia-games/figures/3_confusion_matrices_winner.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](round-2/dyslexia-games/figures/4_winner_detail.png), [pdf](round-2/dyslexia-games/figures/4_winner_detail.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](round-2/dyslexia-games/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](round-2/dyslexia-games/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](round-2/dyslexia-games/tables/roc_points.csv) |
| Predictions for each child, by study number | [predictions.csv](round-2/dyslexia-games/tables/predictions.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](round-2/dyslexia-games/tables/not_sure_tradeoff.csv) |
| Other checks | [checks.csv](round-2/dyslexia-games/tables/checks.csv) |
| All results in one file | [results.json](round-2/dyslexia-games/tables/results.json) |

Keep the [credit and licence notice](round-2/dyslexia-games/DATA_LICENSE.txt) with these files.

## Attention, round two (EEG)

Run on 26 December 2026. **Read the [full report](round-2/attention-eeg/report.md)** and the [plan written before training](round-2/attention-eeg/protocol.md).

Question: can a short EEG, a recording of brain signals, tell a child with ADHD from one without? **Not well enough: 70% on 30 new children.** The app records no EEG, so this is for the paper only.

Data: [EEG data for ADHD / Control children](https://doi.org/10.21227/rzfh-zn36) by Moti Nasrabadi and others, CC BY 4.0: 121 children aged 7 to 12, 61 with ADHD. 91 children for development (46 with ADHD) and 30 locked (15).

| Contender | Development, macro accuracy (95% interval) | Development, AUROC | Locked test, macro accuracy (95% interval) | Locked test, AUROC |
|---|---|---|---|---|
| Logistic regression | 61% (53–70) | 0.68 | 57% (40–73) | 0.58 |
| Support vector machine | 61% (54–68) | 0.68 | 53% (35–72) | 0.55 |
| Random forest | 62% (54–70) | 0.74 | 63% (50–77) | 0.59 |
| Gradient boosting | 68% (60–76) | 0.77 | 63% (48–79) | 0.55 |
| Channel links, logistic regression | 72% (63–81) | 0.83 | 70% (56–83) | 0.64 |
| **EEGNet, a CNN on the raw EEG (winner)** | 78% (72–85) | 0.85 | 70% (54–85) | 0.73 |
| CNN with GRU on the raw EEG | 81% (73–87) | 0.90 | 80% (66–93) | 0.81 |
| *Comparison: recording length only* | 62% (53–70) | 0.66 | 60% (42–78) | 0.62 |

The CNN with GRU scored highest. EEGNet was too close to call in development and is simpler, so it wins by the tie rule.

![Macro accuracy and AUROC of every EEG model, in development and on the locked test](round-2/attention-eeg/figures/1_macro_accuracy_all_models.png)

**Read these scores with care**

- One child is 3 points, so the order of the models on the locked test means little.
- The winner finds 13 of 15 children with ADHD and clears only 8 of the 15 others.
- Children with ADHD took longer over the task, and the length of the recording alone reaches 60%.
- One clinic and one device.

**What it means for the platform**

- Nothing for the app. It must not say anything about ADHD for a child.
- For the paper: with children kept apart, every model scored 61% to 81% in development. Published studies that also keep children apart report from 82% to 99%, so our models are not the best on this data.

**For the paper**

| Figure | Files |
|---|---|
| Macro accuracy of every model | [png](round-2/attention-eeg/figures/1_macro_accuracy_all_models.png), [pdf](round-2/attention-eeg/figures/1_macro_accuracy_all_models.pdf) |
| ROC curves | [png](round-2/attention-eeg/figures/2_roc_curves.png), [pdf](round-2/attention-eeg/figures/2_roc_curves.pdf) |
| Winner: confusion matrices | [png](round-2/attention-eeg/figures/3_confusion_matrices_winner.png), [pdf](round-2/attention-eeg/figures/3_confusion_matrices_winner.pdf) |
| Winner: precision and recall, calibration, "not sure" | [png](round-2/attention-eeg/figures/4_winner_detail.png), [pdf](round-2/attention-eeg/figures/4_winner_detail.pdf) |

| Table | File |
|---|---|
| Every metric for every model | [all_metrics.csv](round-2/attention-eeg/tables/all_metrics.csv) |
| Confusion matrices | [confusion_matrices.csv](round-2/attention-eeg/tables/confusion_matrices.csv) |
| ROC points | [roc_points.csv](round-2/attention-eeg/tables/roc_points.csv) |
| Predictions for each child, by study number | [predictions.csv](round-2/attention-eeg/tables/predictions.csv) |
| Accuracy when allowed to say "not sure" | [not_sure_tradeoff.csv](round-2/attention-eeg/tables/not_sure_tradeoff.csv) |
| Other checks | [checks.csv](round-2/attention-eeg/tables/checks.csv) |
| All results in one file | [results.json](round-2/attention-eeg/tables/results.json) |

Keep the [credit and licence notice](round-2/attention-eeg/DATA_LICENSE.txt) with these files.

## Speech sounds, still to run ("r" sound, PERCEPT-R)

**Not run.** PERCEPT-R has children in speech therapy, so this is the test that matters most for the app. It needs a free PhonBank login.

Data: PERCEPT-R, split by person. Scores come from the 42 people used to choose the winner.

| Contender | Balanced accuracy | Wrong sounds missed | False alarms | Calibration error | Children vs older speakers | Time per recording | Date |
|---|---|---|---|---|---|---|---|
| Logistic regression on audio features | | | | | | | |
| Recogniser match | | | | | | | |
| Gradient boosting | | | | | | | |
| CNN | | | | | | | |
| wav2vec2 | | | | | | | |
| WavLM | | | | | | | |
| Whisper | | | | | | | |

The final test of the winner, used once:

| Winner | Test | Balanced accuracy | With "not sure" allowed | Specialist-rated only | Date |
|---|---|---|---|---|---|
| | PERCEPT-R, 42 locked people | | | | |
| | A dataset it has never seen | | | | |

## Run log

| Date | Run | Data version and split | Settings | Result | Notes |
|---|---|---|---|---|---|
| 25 December 2026 | Attention tournament, five models | ds002424, 10 repeats of 5-fold cross-validation split by child. Locked test: ds005899 | Tuned inside each training part. [Code](attention/code/tournament.py), [versions](attention/code/requirements.txt) | Winner 0.75, then 0.53 on the locked test | [Report](attention/report.md) |
| 25 December 2026 | Attention, trained and tested inside the second study | ds005899, 3 repeats of 5-fold cross-validation | Same models | AUROC 0.41 to 0.59 | Run after the locked test. Did not affect the winner. [Numbers](attention/tables/within_second_study.json) |
| 25 December 2026 | Attention, comparison of basic measures only, no model | ds003500, 27 children, 12 with ADHD | Block averages | ADHD children were slower (Hedges g 0.99) and made more mistakes (0.86). Their speed did not vary more (-0.41, and the interval includes 0) | [Numbers](attention/tables/third_study.json) |
| 25 December 2026 | Touch tournament, five models | Children's Touch Input, 66 children, 10 repeats of 5-fold cross-validation split by child. Locked test: 23 other children of the same study | Tuned inside each training part. [Code](touch/code/tournament.py), [versions](touch/code/requirements.txt) | Winner 0.73, then 0.71 on the locked test | [Report](touch/report.md) |
| 25 December 2026 | Touch, only the measures the app could supply | The 66 development children, 5 repeats | Random forest | AUROC 0.72 | Run after the locked test. Did not affect the winner. [Numbers](touch/tables/checks.csv) |
| 25 December 2026 | Dyslexia reading tournament, six models | ETDD70, 52 children, 10 repeats of 5-fold cross-validation split by child. Locked test: 18 other children of the same study | Tuned inside each training part. The CNN used one fixed setting. [Code](dyslexia/code/tournament.py), [versions](dyslexia/code/requirements.txt) | Winner 0.94, then 0.78 on the locked test | [Report](dyslexia/report.md) |
| 25 December 2026 | Dyslexia, reading time only | Same children and split | Logistic regression on three reading times | 0.95, then 0.89 on the locked test | A planned comparison, not a contender. [Numbers](dyslexia/tables/all_metrics.csv) |
| 25 December 2026 | Story tournament, seven models | Automated Narrative Analysis, 330 children, 5-fold cross-validation split by child, 5 repeats (3 for BERT). Locked test: 83 other children of the same study | Tuned inside each training part. BERT used one fixed setting. [Code](story/code/tournament.py), [versions](story/code/requirements.txt) | Winner, weighted kappa 0.59, then 0.49 on the locked test | [Report](story/report.md) |
| 25 December 2026 | Story, length only | Same children and split | Logistic regression on the number of words | Weighted kappa 0.39, then 0.39 on the locked test | A planned comparison, not a contender. [Numbers](story/tables/all_metrics.csv) |
| 26 December 2026 | Speech sounds tournament, seven models | speechocean762, 125 speakers, 5-fold cross-validation split by speaker, 3 repeats. Locked test: the other 125 speakers | The first three models tuned inside each training part, the networks with one fixed setting. [Code](speech/code/tournament.py), [versions](speech/code/requirements.txt) | Winner 0.92, then 0.92 on the locked test, 0.91 on its children | [Report](speech/report.md) |
| 26 December 2026 | Speech sounds, name of the sound only | Same speakers and split | Logistic regression | 0.60, then 0.60 on the locked test | A planned comparison, not a contender. [Numbers](speech/tables/all_metrics.csv) |
| 26 December 2026 | Movement tournament, seven models | DREAM, 42 children, 5-fold cross-validation split by child, 3 repeats. Locked test: 14 other children of the same study | The first three models tuned inside each training part, the networks with one fixed setting. [Code](movement/code/tournament.py), [versions](movement/code/requirements.txt) | Winner 0.82, then 0.84 on the locked test | [Report](movement/report.md) |
| 26 December 2026 | Movement, recording length only | Same children and split | One measure, the length | 0.75, then 0.71 on the locked test | A planned comparison, not a contender. [Numbers](movement/tables/all_metrics.csv) |
| 26 December 2026 | Speech sounds, round two, eight models | speechocean762, 125 speakers, 5-fold cross-validation split by speaker, 3 repeats. Locked test: the other 125 speakers, used for the second time | In the [plan](round-2/speech-in-context/protocol.md). [Code](round-2/speech-in-context/code/tournament.py), [versions](round-2/speech-in-context/code/requirements.txt) | Winner, macro accuracy 91%, then 91% on the locked test, 88% on its children | [Report](round-2/speech-in-context/report.md) |
| 26 December 2026 | Movement, round two, seven models | MMASD, 24 children, 5-fold cross-validation split by child, 3 repeats. Locked test: 8 other children of the same study | In the [plan](round-2/movement-named-moves/protocol.md). [Code](round-2/movement-named-moves/code/tournament.py), [versions](round-2/movement-named-moves/code/requirements.txt) | Winner, macro accuracy over 11 moves 85%, then 91% on the locked test | [Report](round-2/movement-named-moves/report.md) |
| 26 December 2026 | Touch, round two, seven models | Children's Touch Input, 88 people, cross-validation split by person. Locked test: 31 other people of the same study | In the [plan](round-2/touch-child-or-adult/protocol.md). [Code](round-2/touch-child-or-adult/code/tournament.py), [versions](round-2/touch-child-or-adult/code/requirements.txt) | Winner, macro accuracy 95%, then 31 of 31 people right on the locked test | [Report](round-2/touch-child-or-adult/report.md) |
| 26 December 2026 | Dyslexia games, round two, seven models | Rello and others, 2,915 children, cross-validation split by child. Locked test: 729 other children of the same study, then a tablet study of 1,395 | In the [plan](round-2/dyslexia-games/protocol.md). [Code](round-2/dyslexia-games/code/tournament.py), [versions](round-2/dyslexia-games/code/requirements.txt) | Winner, macro accuracy 79%, then 80% on the locked test and 57% on tablets | [Report](round-2/dyslexia-games/report.md) |
| 26 December 2026 | Attention from EEG, round two, seven models | Moti Nasrabadi and others, 91 children, 5-fold cross-validation split by child, 3 repeats. Locked test: 30 other children of the same study | In the [plan](round-2/attention-eeg/protocol.md). [Code](round-2/attention-eeg/code/tournament.py), [versions](round-2/attention-eeg/code/requirements.txt) | Winner, macro accuracy 78%, then 70% on the locked test | [Report](round-2/attention-eeg/report.md) |

## Round three

Round three looked for two things the platform lacked, with the same rules, the same target of 90% macro accuracy and the same minimum of 80%. Both stayed under the minimum.

### Dyslexia from games on a tablet

Run on 26 December 2026. **Read the [full report](round-3/dyslexia-tablet/report.md)** and the [plan written before training](round-3/dyslexia-tablet/protocol.md).

Logistic regression won with 71% in development and **75% on 279 new tablet children** (AUROC 0.84). The desktop model of round two scored 57% on tablet children, so a tablet model of its own is clearly better, and it is what the dyslexia head uses on a tablet, as advice only. It learned from Spanish-speaking children of 7 to 17.

![Macro accuracy of every tablet dyslexia model, in development and on the locked test](round-3/dyslexia-tablet/figures/1_macro_accuracy_all_models.png)

### Eye tracking with an ordinary camera

Run on 26 December 2026. **Read the [full report](round-3/gaze-webcam/report.md)** and the [plan written before training](round-3/gaze-webcam/protocol.md).

A small network on the two eye pictures names the right one of nine screen zones 87% of the time in development and **76% on 11 new people**. Left, middle or right alone is 88% on new people. It learned from adults at laptops and desktops only, and two of the 11 new people, both with glasses, scored 12% and 47%. It cannot replace an eye tracker for reading. The app uses it as advice only, to say how long a child looked at the game.

**The app gives the same answers as the training code.** On 27 December 2026, 4,011 pictures of the 11 locked people went through the built app on the cloud. The points were 0.02 cm apart on average, and the app named the right zone for 76% of 187 looks. One picture took 56 ms on a machine without a graphics card.

**Passing the nine dots does not prove that it works for a person.** The app asks for 7 of 9 dots. The person the model fails on (12% right) passed with 7, and one person with 76% right was turned away. The limit was not changed, because these 11 people are the locked test.

![Macro accuracy of every camera eye-tracking model, in development and on the locked test](round-3/gaze-webcam/figures/1_macro_accuracy_all_models.png)

## Round four

### Eye tracking with GazeCapture added

Run on 27 December 2026. **Read the [full report](round-4/gaze-gazecapture/report.md).**

Question: does learning from 1,268 more people, on phones and tablets, make the camera eye tracking better? **On computers, not beyond what chance can explain.** The webcam-only network of round three stays the winner with 87% in development and 76% on 11 new people, still under the 80% minimum.

- **A lead, not a result.** A wider network that learned from GazeCapture first and webcams after reached 81.5% on the 11 locked people (68% to 92%). The rule did not choose it, and these 11 people had been scored before. A fresh group of webcam users is needed to claim it.
- **Phones and tablets:** off by 1.6 cm on phones and 2.8 cm on tablets, on 150 new people. A phone is so small that this names only 43% of nine zones right (64% on tablets). The app keeps eye tracking to computers.
- **The data** came from an unofficial copy of GazeCapture on Hugging Face, because the official registration page did not load. A paper must say so and cite Krafka and others (CVPR 2016). It is for research only. The pictures and the models trained on them are not in this repository.

## Models from the platform's own play data

These six models (round checker, personal progress, level chooser, break predictor, play by age, play-style map) learn from families' play on the platform. **No real family has played yet, so there is no result on real children.** The training code was run on the cloud with 500 and with 4,500 made-up children. It passed: of 32 pieces, 26 and 28 were made, and the rest were held back by their own checks, which is what should happen. **On 27 December 2026 the methods were compared with others**, on open school data and made-up children, and seven of the eight suggested changes are in the code. The eighth needed none. What was found, and what each change is worth, is in the [comparison](own-data-research/report.md). **Read the [check on made-up children](own-data-check/README.md)**, the [full list](own-data-check/report.md) and [how the models work](own-data.md).

## Round five: training again to raise the accuracy

27 December 2026. After the [tests on other studies](external-validation/report.md) came out lower, the models that could gain from it were trained again. Choices were made in cross-validation only. The locked people had been used twice before, so their numbers are no longer a first look. The squat videos had been used once, and their first result is what led to this round. **[Full report](round-5/report.md)** and the [plan](round-5/protocol.md).

| Model | Cross-validation, before and after | Locked people, before and after (third use) | Other studies | In the app |
|---|---|---|---|---|
| Movement, trained with six varied copies of every clip | 84% and 85% (80 to 92) | 91% and 93% (88 to 96), 8 children | Squats 76% and 89% (81 to 96). Clapping 11% and 4% (0 to 11), where a guess gives 12.5% | Yes. Turns that ask for clapping are shown and not counted |
| Story, word counts joined with the measures | 75% and 77% (74 to 79) | 74% and 76% (71 to 80), 83 stories. The gain of 2.1 points (-1.9 to +6.0) may be chance, and the part "problem" got worse (71% to 66%) | None exist | Yes, as advice only |
| Touch from taps alone, with how long and how far the finger stays down | Phone 77% and 87%, tablet 71% and 80% | Phone 72% and 89%, tablet 87% and 89%, 31 people | None exist | **No.** It learned from still targets. In Bubble Pop the bubble moves and is gone at the first touch |

**Eye tracking: one new idea, and it failed.** A personal calibration on the network's inner numbers was right for 72% to 83% in cross-validation, where today's calibration reaches 87%. Nothing changed in the app.

**Was it overfitting?** Partly. Overfitting shows as a high score on the people a model learned from and a lower one on others of the same study. A drop that comes only on another study means that the people, the device or the task differ.

| Model | People it learned from | Cross-validation | New people | Another study | Reading |
|---|---|---|---|---|---|
| Eye tracking | 99% | 87% | 76% | 37% (phones and tablets) | Overfitting |
| Movement, before | 96% | 84% | 91% | 76% (squats only) | Overfitting |
| Movement, now | 91% | 85% | 93% | 89% (squats only) | The gap is half as large |
| Speech, before | 95% | 91% | 91% | 53% | The other study differs |
| Dyslexia on computers | 83% | 76% | 76% | 51% (tablets) | The other study differs, with some overfitting |
| Speech, now | 96% and 81% | 89% and 76% | 87% and 79% | None left | Some overfitting on the first study, none on the second |
| Attention | 71% | 64% | None held out | 46% | The other study differs, with some overfitting |
| Story, before | 77% | 75% | 74% | None exists | No overfitting |
| Touch, taps and drags | 95% | 90% to 92% | 98% to 100% | None exists | No overfitting |
