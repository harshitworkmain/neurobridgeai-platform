# Story tournament: results

25 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

BERT wins, with a weighted kappa of 0.59 in development and 0.49 on 83 new children (0 is luck, 1 is perfect). **On the new children it did no better than the simple models, and it agreed with the first rater less than a second human did (0.45 against 0.59 on the same 50 stories).** It is good enough to draft scores for a person to check, not to score alone.

## Data

[Automated Narrative Analysis](https://digitalcommons.usu.edu/all_datasets/79) (CC BY 4.0): typed transcripts of 414 US children aged 5 to 9 telling one picture story about aliens. Each has seven scores from 0 to 3. One transcript appears twice, so 413 were used: 330 for development and 83 for the locked test. An expert also scored 50 stories, and all 50 are in the locked test.

## Development scores

5-fold cross-validation split by child, 5 repeats (3 for BERT). Every number is the average over the seven scores. AUROC asks "is this part clearly there": a score of 2 or more, or 1 or more for setting.

| Model | Weighted kappa (95% interval) | AUROC | Log loss | Macro F1 | Same score | Within one point |
|---|---|---|---|---|---|---|
| Logistic regression | 0.52 (0.48–0.56) | 0.82 | 0.822 | 0.41 | 60% | 97% |
| Word counts | 0.45 (0.41–0.48) | 0.81 | 0.860 | 0.33 | 58% | 96% |
| Random forest | 0.51 (0.48–0.55) | 0.81 | 0.822 | 0.39 | 59% | 97% |
| Gradient boosting | 0.50 (0.47–0.54) | 0.80 | 0.841 | 0.40 | 60% | 97% |
| Sentence embeddings | 0.49 (0.46–0.53) | 0.83 | 0.862 | 0.39 | 59% | 96% |
| BERT (fine-tuned) (winner) | 0.59 (0.55–0.62) | 0.85 | 0.867 | 0.48 | 64% | 96% |
| Small language model | 0.33 (0.28–0.38) | 0.73 | 0.931 | 0.29 | 49% | 96% |
| Story length only | 0.39 (0.35–0.44) | 0.76 | 0.892 | 0.34 | 52% | 96% |

## Locked test scores

83 new children from the same study, scored once.

| Model | Weighted kappa (95% interval) | AUROC | Log loss | Macro F1 | Same score | Within one point |
|---|---|---|---|---|---|---|
| Logistic regression | 0.48 (0.38–0.56) | 0.80 | 0.842 | 0.39 | 62% | 97% |
| Word counts | 0.42 (0.32–0.52) | 0.81 | 0.867 | 0.37 | 62% | 96% |
| Random forest | 0.48 (0.38–0.56) | 0.81 | 0.837 | 0.39 | 60% | 97% |
| Gradient boosting | 0.49 (0.40–0.56) | 0.82 | 0.857 | 0.38 | 61% | 97% |
| Sentence embeddings | 0.49 (0.40–0.58) | 0.81 | 0.879 | 0.41 | 61% | 96% |
| BERT (fine-tuned) (winner) | 0.49 (0.38–0.58) | 0.79 | 0.980 | 0.43 | 64% | 96% |
| Small language model | 0.28 (0.17–0.37) | 0.70 | 0.952 | 0.29 | 50% | 95% |
| Story length only | 0.39 (0.28–0.48) | 0.74 | 0.905 | 0.34 | 54% | 97% |

## Each part of the story, for the winner (weighted kappa)

| Part | Development, 330 children | Locked test, 83 children | Second human, 50 stories | Published BERT |
|---|---|---|---|---|
| Character | 0.89 | 0.94 | 0.96 | 0.975 |
| Setting | 0.39 | 0.18 | 0.60 | 0.911 |
| Problem | 0.65 | 0.38 | 0.55 | 0.945 |
| Plan | 0.47 | 0.55 | 0.40 | 0.953 |
| Action | 0.56 | 0.40 | 0.42 | 0.942 |
| Ending | 0.64 | 0.51 | 0.41 | 0.790 |
| Describing phrases | 0.48 | 0.49 | 0.79 | 0.908 |
| Average | 0.59 | 0.49 | 0.59 | 0.92 |

"Published BERT" is from the study that made the data ([Jones and others, 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6822746/)).

## Figures

![Weighted kappa and AUROC of every model](figures/1_kappa_and_auroc_all_models.png)
![ROC curves of the winner](figures/2_roc_curves_winner.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)
![Winner against a second human](figures/5_model_vs_human.png)
![Weighted kappa by part and model](figures/6_kappa_by_part.png)

## The published result was not reproduced

The 2019 study reported an average of 0.92 for BERT on one held-out fifth of the same stories. This tournament found 0.59 and 0.49. The published numbers are also far above how well two people agree (0.59). For plan, for example, BERT matched the first rater at 0.95 while a trained expert reached 0.40.

The reason is not known. One possibility is that some test stories were also seen in training, but the paper does not say so. The setups also differ: here half of BERT stayed frozen, one model scored all seven parts, and the settings were fixed in advance. Running the original setup with a strict split would be needed before making this claim in a paper.

## Checks

| Check | Weighted kappa (95% interval) |
|---|---|
| Coh-Metrix measures, logistic regression | 0.43 (0.39–0.47) |
| Coh-Metrix measures, gradient boosting | 0.47 (0.42–0.51) |
| Small language model without adjustment | 0.15 (0.12–0.18) |
| Shorter half of stories, winner | 0.49 (0.42–0.55) |
| Longer half of stories, winner | 0.41 (0.35–0.46) |

- **Winner.** BERT's lead over logistic regression in development has a 95% interval of 0.04 to 0.09, so the tie rule did not apply.
- **The lead did not hold on new children.** On the locked test, BERT minus logistic regression is −0.06 to 0.09, so neither is shown to be better. BERT's log loss there is the worst of all models (0.980), because it is too sure of itself.
- **Better than story length.** Length alone reaches 0.39. BERT's lead over it on the locked test has a 95% interval of 0.03 to 0.18.
- **Against a second human.** On the 50 stories, BERT minus the expert is −0.26 to −0.03 in agreement with the first rater. The gap is mostly in setting (0.10 against 0.60), describing phrases (0.49 against 0.79) and problem (0.32 against 0.55). For character, plan, action and ending the model is about level with the expert.
- **Better than luck.** After 999 shuffles of the scores against BERT's finished predictions, none matched the real result (p = 0.001 on the locked test). One full training round on shuffled scores gave -0.02, close to 0 as it should be. One round was run, not many, because each takes about 20 minutes.
- **Small language model.** It was the weakest of the seven. Without adjustment it matched the rater's score only 26% of the time.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | Partly. The app can record a child telling a story for up to 90 seconds, but it has no typed transcript. |
| What is missing? | A transcript, typed by an adult or made by speech recognition. Recognition mistakes on children's speech would lower these scores, and that is untested. |
| What could it safely show? | Draft scores to a therapist, who confirms or changes each one. "Not sure" where the model is unsure. Setting should be left to the therapist. |
| What must it not show? | A language disorder score or label. The data has no diagnosis. |
| Does it fit the app's stories? | Not shown. It learned one story, about aliens, in English. The app has its own stories, in English and Hindi. |
| Licence limit? | None that blocks use. The data is CC BY 4.0 and requires credit; BERT is Apache 2.0. |

For a first version, logistic regression on 21 simple story measures is the practical choice. It did as well on new children and is tiny. The transcript is still needed.

## Limits

- One story, one language, one country, typical US children. Nothing here shows it works for children with language difficulties.
- The files have no age, gender or language background per child, so fairness could not be tested.
- The labels come from trained students, who agreed with the expert only moderately. This limits how high any model can honestly score.
- High scores are rare for some parts. Only 11 children scored 2 or more for setting, and 3 scored 3 for plan.
- BERT used one fixed setting. Tuning might raise its score.
- Score counts, story lengths and human agreement were looked at for all children before training.
- Story length is one of the 21 measures, and longer stories tend to score higher.

## Files

- `tables/`: all metrics, metrics by part, confusion matrices, ROC points, predictions per child, human agreement, checks, "not sure" trade-off
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- [model/winner.json](model/winner.json): the winner's inputs and how to load it
- [DATA_LICENSE.txt](DATA_LICENSE.txt): credit to the dataset's authors, which must stay with these files

Two model files are not in this repository. `bert_trained_half.safetensors` is 86 MB, which is too large (the other half is the public bert-base-uncased). `small_models.joblib` holds all the other models, and opening that kind of file runs code. The scripts can make both again.

## Added on 27 December 2026: macro accuracy and what came after

This report was written before macro accuracy (the average of the accuracy on each class) became the project's main score.

- Macro accuracy for the yes or no question "is this part of the story clearly there", averaged over the seven parts, taken from each model's final score with no tuned cut-off: **70.9% on 83 new children for the winner, BERT (74.7% in development)**; logistic regression 67.3% (70.6%).
- **The model in the app is the logistic regression, not BERT** (BERT needs a Python server). With the cut-off on its chance that the app uses, chosen on the development children, the same seven models reach **73.7% on the same 83 new children (75.4% in development)**: character 91.4%, ending 75.2%, plan 74.4%, describing phrases 71.1%, problem 71.0%, action 68.5%, setting 64.1% (`../portable/story/*.json`, `scores`). Use 73.7% when the text is about the app, and 70.9% only for BERT in the tournament table. Both are under the 80% minimum.
- There was no second round for stories: no larger public data with the same scoring, and two human raters agree only to a weighted kappa of 0.59. The model is in the app as advice only.
- All models side by side, with the latest numbers: `../README.md`.
