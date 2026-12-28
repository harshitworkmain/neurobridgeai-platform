# Leakage check on the ADHD EEG data: plan
27 December 2026. Written before the check was run, after the tournament's results were known (so it is an added check, not a planned one).

Question: how much of the accuracy reported on this data can come from recognising the child instead of ADHD?

- Data: the 91 development children of the round-two EEG tournament only. The 30 locked children are not used.
- Models: random forest on band power per window, EEGNet, CNN with GRU (the tournament's own networks, one network each, same settings).
- Two ways to make five folds: (a) by child, (b) windows shuffled at random, so windows of one child are in training and test.
- Two sets of labels: (1) the real ones, (2) labels permuted between children (5 permutations for the random forest, 3 for the networks). With permuted labels nothing about ADHD can be learned, so anything above 50% comes from recognising the child.
- Score: macro accuracy per window at a cut-off of 0.5, one repeat of five folds. 95% intervals by resampling children for the real labels.
