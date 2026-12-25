# Touch tournament: protocol

Written on 25 December 2026, before any model was trained.

**Question.** Can taps and drags alone tell which age group a child is in (3, 4 or 5 years and over, up to 6)? The aim is a fair comparison of a child's touch skill with children of the same age.

**Data.** Children's Touch Input (Vatavu and others, 2015): 89 children (28 aged 3, 31 aged 4, 30 in the oldest group), 30 adults, 4,069 trials on a phone and a tablet. The files match these counts.

**Locked test.** 23 children (about a quarter), drawn at random within each age group with seed 2026 and scored once, after the winner is chosen. No second public dataset like this could be opened without a signed form, so this test uses new children from the same study, not a new study.

**Development data.** The other 66 children.

**Inputs.** Measures of speed, accuracy, steadiness and completion from tapping, double tapping, dragging, and dragging with two fingers. Each measure is scaled within each device using training children only, then averaged over the two devices. Gender is not used.

**Cleaning.** Touch points outside the screen are recording faults and are removed.

**Contenders.** Linear model (logistic regression), support vector machine, random forest, gradient boosting, small neural network.

**Choosing the winner.** 10 repeats of 5-fold cross-validation, split by child, with settings tuned inside each training part. Main score: AUROC averaged over the three age groups (0.5 is chance, 1.0 is perfect). If a simpler model cannot be told apart from the best one (the 95% interval of the difference includes 0), the simpler model wins. Order of simplicity: as listed above.

**Also reported.** Confusion matrix, macro F1, log loss, per-group precision and recall, average age error in groups, a shuffled-label test, results by gender, results from one device only, training on the phone and testing on the tablet, and results without the completion measures.

**For the app.** A table of typical values by age, and how well each measure agrees between phone and tablet.
