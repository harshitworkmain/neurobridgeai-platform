# Attention tournament: protocol

Written on 25 December 2026, before any model was trained.

**Question.** Can reaction times and mistakes alone separate children with an ADHD label from children without one, and does the result hold on a different study?

**Development data.** OpenNeuro ds002424: 79 children, 35 with a parent-reported ADHD diagnosis. Working-memory tasks.

**Locked test.** OpenNeuro ds005899: all 61 children, 26 with ADHD. Stop-signal task. It is scored once, after the winner is chosen on ds002424.

**Second outside check.** OpenNeuro ds003500: children only (27, of whom 12 have ADHD). It has block averages, so it is reported only as a comparison of basic measures, not as a model test.

**Inputs.** 16 measures per child from reaction times and mistakes. Age, sex, medication and brain scans are not used. Each measure is standardised within its own study, without using labels, because the two studies use different tasks.

**Contenders.** Logistic regression, mixed-effects model, support vector machine, random forest, gradient boosting.

**Choosing the winner.** 10 repeats of 5-fold cross-validation, split by child, with settings tuned inside each training part. Main score: area under the ROC curve (AUC; 0.5 is chance, 1.0 is perfect). If a simpler model's score cannot be told apart from the best one (the 95% interval of the difference includes 0), the simpler model wins. Order of simplicity: as listed above.

**Also reported.** Balanced accuracy, sensitivity, specificity, Brier score, calibration, "not sure" trade-off, speed, a permutation test, and a comparison using age and sex alone.

**Known problem.** All 35 ADHD children in ds002424 are boys, while 14 of the 44 others are girls. The analysis is therefore repeated on boys only.

**For the app.** Each measure's run-to-run repeatability is reported, because the app can show a child's own steadiness only if the measure is stable.
