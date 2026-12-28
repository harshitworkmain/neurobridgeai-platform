# Dyslexia games across devices: plan, 28 Dec 2026, written before these runs
Known beforehand: the first cross-device test (models as in the app) fell to 51-58% macro accuracy. Seen while writing this plan: the
Score column means different things on the two devices (close to Hits on computers, not on tablets), and 27% of the computer children against 96%
of the tablet children are marked as native-Spanish. Both sets of children were used in earlier rounds, so nothing here is a fresh test.
Models: L2 logistic regression (C from .001-.1 by inner 3-fold AUROC, balanced classes) and boosted trees (HistGradientBoosting, fixed settings).
Metrics: AUROC, macro accuracy at the source's cut-off, macro accuracy at the target's best cut-off; 95% intervals by bootstrap over children (1,000).
1 Transfer, both directions, whole source to whole target. Input sets: all as filed; without Score; games+age without Score; games only without
  Score; background only. Variants: as is; each input standardised within its own device (no target labels).
2 Loss split: own-model cross-validated result on the target (ceiling) minus transferred result = cut-off part + ranking part.
3 Same kind of child: repeat 1 within Spanish-only children on both devices, and with target weights by age band and diagnosis.
4 Question shift: per question, share of right answers on device + age + age^2 + sex + dyslexia, then device x dyslexia; Benjamini-Hochberg 5%.
5 How many target children repair it: n = 0,25,50,100,200,400,800 (as many as exist), 20 draws, 5-fold test on target children. Ways: new cut-off
  only; target only; source+target pooled (target children weighted to equal total weight); source score + target answers.
All results reported, whatever they show.

## Added after the results above were seen (28 Dec, post hoc, to be named so in the paper)
6 Case mix: source model's own cross-validated AUROC reweighted to the target's mix of age band x diagnosis x native language; what is left of the drop is model validity.
7 AUROC inside age bands for the transferred and the own model.
8 Only questions that nearly every child of both devices got (>=99%).
9 Paired difference at each n between target-only and source score + target answers.
10 Learning curve for a light update: logistic regression on the old score, age band and their product (5 numbers), because step 7 showed the old computer model ranks tablet children aged 9+ well.
11 Same learning curve scored inside ages 7-8 and 9-17, because the computer model already ranks tablet children aged 9+ well.

## Added during internal review (28 Dec, evening, post hoc; written before running)
12 New children only against the old model at n=100 and 200, interval over children AND draws (paired bootstrap), logistic and boosted trees/random forest.
13 Pooling with the old children at total weight 0.1, 0.25, 0.5 and 1 of the new children's, so equal weight is not a straw man. No choosing on test children: all weights reported.
14 Calibration of the transferred model on the new device (intercept and slope, after undoing class weights), since the title speaks of recalibration.
15 Question analysis again with ability held equal: mean hit share on the other shared questions as an extra term.
16 Found while reading the results of 13: the pooled model had the new children weighted up to the size of the old file, so its penalty was in effect far weaker than that of the model on new children only. Repeat pooling with each new child at weight 1, the old children sharing a total weight of 0.25, 1 or 4 times n, and the same penalty as the model on new children only.

## Added during a second internal review (28 Dec, late evening, post hoc; written before running)
17 Boys and girls apart, for the transferred model and the model of the same device (games and age, logistic; sex is not an input): AUROC, and share of dyslexic children found and of others cleared at the old cut-off, with the girl-boy difference and its interval. All results reported.
18 Share of dyslexic children found when each model is set to clear 80% of the other children (cut-off taken on the scored children, so slightly optimistic for both), a way to compare screeners at an equal number of false alarms.
For the paper on seven skills: scores of the platform models by sex and, where recorded, age band, at levels 2 and 3, for the skills whose public data give sex (speech, dyslexia). And the ten-model table under other rules than the minimum (best level, mean of levels, latest level). All reported.
