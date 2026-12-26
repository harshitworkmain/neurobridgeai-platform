# Story tournament: protocol

Written on 25 December 2026, before any model was trained. The score counts, story lengths, their correlation with each score, and the agreement between the two human raters had been looked at for all children, to check the files.

**Question.** Can a model score how well a child's told story is built, as closely as a second trained person would?

**Data.** Automated Narrative Analysis data from Utah State University (CC BY 4.0): transcripts of 414 US children aged 5 to 9 telling the "Aliens" picture story, with seven scores each from 0 (missing) to 3 (mastered). The scores are character, setting, problem (initiating event), plan, action, ending (consequence) and describing phrases (elaborated noun phrases). One transcript appears twice with the same scores and is used once, leaving 413 children.

**Locked test.** 83 children (20%), scored once, after the winner is chosen. It holds all 50 stories that an expert also scored, plus 33 drawn at random with seed 2026. The 50 stories allow a direct comparison between model and human agreement.

**Development data.** The other 330 children.

**Contenders.**

1. Logistic regression on 21 simple story measures (length, sentences, kinds of words)
2. Logistic regression on word counts (words and word pairs)
3. Random forest on the story measures
4. Gradient boosting on the story measures
5. Sentence embeddings (all-mpnet-base-v2, frozen) with logistic regression
6. BERT (bert-base-uncased), upper half fine-tuned, one fixed setting
7. Small language model (Qwen2.5-1.5B-Instruct, frozen) that is given a written scoring guide; logistic regression then adjusts its answers using training stories

**One rule for every model.** Each model gives a chance for each score from 0 to 3. The final score is the average of those chances, rounded.

**Main score.** Quadratic weighted kappa, averaged over the seven scores. It measures agreement beyond luck and counts big misses more (0 is luck, 1 is perfect). The other heads used AUROC, but these labels are ordered steps, and the study that made the data used this kappa.

**AUROC.** Also reported, for "is this part clearly there": a score of 2 or more. For setting it is 1 or more, because only 11 children scored 2 or more.

**Choosing the winner.** 5-fold cross-validation split by child, 5 repeats (3 for BERT, which is slow). Settings are tuned inside each training part, except for BERT. If a simpler model cannot be told apart from the best one (the 95% interval of the difference includes 0), the simpler model wins. Order of simplicity: 1 to 7 as listed.

**Baseline.** Logistic regression on the number of words alone. A useful model must beat it.

**Checks.** The 108 Coh-Metrix language measures supplied with the data in place of the simple measures; the small language model without adjustment; scores for short and long stories; a shuffled-label test for the winner (fewer shuffles if the winner is slow to train).

**Also reported.** Confusion matrices, macro F1, log loss, exact and within-one-point agreement, calibration, and a "not sure" trade-off.

**Not possible.** The files have no age, gender, language background or diagnosis for each child, so fairness between groups cannot be tested.
