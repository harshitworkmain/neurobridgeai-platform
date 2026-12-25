# Dyslexia reading tournament: protocol

Written on 25 December 2026, before any model was trained. Group middle values for the dataset's own summary columns had been looked at for all 70 children, to check the files.

**Question.** Can eye movements during reading separate children with dyslexia from children without it? Do they add anything to simply timing the reading?

**Data.** ETDD70 (Dostalova and others, 2024): 70 Czech children aged 9–10, 35 with dyslexia, each reading syllables, a meaningful text and a made-up-word text. The files match these counts: 70 children, 3 tasks, 840 files.

**Locked test.** 18 children (9 with dyslexia, 9 without), drawn at random with seed 2026 and scored once, after the winner is chosen. They come from the same study.

**Development data.** The other 52 children (26 and 26).

**Inputs.** 14 measures per reading task: time, number and length of pauses (fixations), jumps, jumps back, and how words are visited. Each is scaled within its task using training children only, then averaged over the three tasks. Pupil size, raw screen positions and child numbers are not used, because they could reveal the recording session instead of the reading.

**Contenders.** Logistic regression, support vector machine, random forest, gradient boosting, small neural network, and a sequence network (1D CNN) that reads the order of fixations directly.

**Choosing the winner.** 10 repeats of 5-fold cross-validation, split by child, with settings tuned inside each training part. The CNN uses one fixed setting. Main score: AUROC (0.5 is chance, 1.0 is perfect). If a simpler model cannot be told apart from the best one (the 95% interval of the difference includes 0), the simpler model wins. Order of simplicity: as listed above.

**Stopwatch check.** Logistic regression on the three reading times alone. This needs no eye tracker.

**Known problem.** Child numbers are not mixed evenly: the highest numbers are all children with dyslexia, so the groups may have been recorded at different times. The winner's scores for early-numbered and late-numbered children with dyslexia are compared.

**Also reported.** Confusion matrices, macro F1, log loss, per-class precision and recall, calibration, "not sure" trade-off, a shuffled-label test, and each reading task alone.
