# Machine learning results

**Four tournaments are done: attention, touch, dyslexia reading and story. No model is used in the app.** Speech sounds have not been run. An empty cell means not run. Add a row for every run, also the poor ones.

| Tournament | Winner | Score in development | Score on the locked test | Used in the app |
|---|---|---|---|---|
| [Attention](#attention-first-tournament-adhd-label-or-not) | Logistic regression | AUROC 0.75 | AUROC 0.53 on a new study, close to guessing | No |
| [Touch](#touch-first-tournament-which-age-group) | Random forest | AUROC 0.73 | AUROC 0.71 on new children from the same study | No. Not exact enough |
| [Dyslexia reading](#dyslexia-reading-first-tournament-dyslexia-or-not) | Logistic regression | AUROC 0.94 | AUROC 0.78 on new children from the same study | No. Research only, needs an eye tracker |
| [Story](#story-first-tournament-how-well-a-told-story-is-built) | BERT | Weighted kappa 0.59 | Weighted kappa 0.49 on new children from the same study, level with the simple models | No. The app has no typed transcripts |
| [Speech sounds](#speech-sounds-first-tournament-r-sound) | Not run | | | |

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

## Speech sounds, first tournament ("r" sound)

Data: PERCEPT-R, split by person. Scores come from the 42 people used to choose the winner.

| Contender | Balanced accuracy | Wrong sounds missed | False alarms | Calibration error | Children vs older speakers | Time per recording | Date |
|---|---|---|---|---|---|---|---|
| Logistic regression on audio features | | | | | | | |
| Gradient boosting | | | | | | | |
| CNN | | | | | | | |
| wav2vec2 | | | | | | | |
| WavLM | | | | | | | |
| Whisper | | | | | | | |

## Speech sounds, final test of the winner

Used once.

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
