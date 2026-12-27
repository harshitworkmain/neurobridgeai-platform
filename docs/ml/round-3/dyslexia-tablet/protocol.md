# Dyslexia from a game-based test on tablets (third round): plan

26 December 2026. Written before any model of this tournament was trained.

## Why

In round two the model trained on desktop players scored 57% on children who played on tablets. Pranay asked for a separate tablet model, with the same tournament approach and goal: 90% macro accuracy, 80% as the minimum.

## Question

Can a child's answers in the tablet version of the game-based test tell whether the child has a dyslexia diagnosis?

## Data

The tablet study of Rello and others (PLOS ONE 2020; Kaggle, DOI 10.34740/kaggle/dsv/1617514): 1,395 children aged 7 to 17, 148 with a diagnosis (10.6%). Same measures as the desktop study: per question the clicks, right answers, wrong answers and score, plus age, sex and two language answers.

> *Note, 27 December 2026: one of the two language answers is very probably whether the child has ever failed a language subject at school.*

Two things differ from the desktop study and were seen before this plan was written:

- **Questions depend on age.** Nobody got question 29; about a quarter did not get questions 13, 18 to 20, 24 and 26 to 28; about two thirds did not get questions 21, 25, 31 and 32.
- **The language answers are distributed the other way round.** On desktop 27% answered that Spanish is the only native language; on tablet 96% did. The desktop model leaned on that answer, which is a likely reason it failed on tablets. The two files may code the answer differently; the data page does not say.

## Split

By child. 279 children (20%) are locked away at random within diagnosis and age band, and scored once at the end. The other 1,116 are for development: 5-fold cross-validation, 3 repeats.

## Models, simplest first

1. Logistic regression
2. Support vector machine
3. Random forest
4. Gradient boosting
5. Small neural network
6. Transformer that reads the test question by question
7. Blend of logistic regression, random forest and gradient boosting
8. Gradient boosting trained on the tablet children together with all 3,644 desktop children, with a marker for the device (does the larger study help?)

Missing questions are filled with the typical value and marked as missing; gradient boosting uses them as missing. Floor: age, sex and languages only.

## Scoring

Same as round two. Main score: macro accuracy, with the cut-off always chosen on children who are not being scored. Also AUROC, macro F1, log loss, precision, recall, confusion matrix, calibration, "not sure" trade-off. Winner: the simplest model whose gap to the highest development score has a 95% interval that includes 0. Shuffled-label test for the winner (19 runs).

Checks: by age band (7 to 8, 9 to 11, 12 to 17) and sex; game answers only; and the desktop model without sex and language answers, scored on the locked tablet children, to see whether the device or the language answer broke it.

## Declared in advance

- In round two all 1,395 tablet children were scored once with the desktop models (52% to 60%), and one gradient boosting model was cross-validated within the tablet children (69%, AUROC 0.78). So these children are not untouched; no setting was chosen from those runs.
- The original paper reports 61% to 77% accuracy for tablet models by age group. A result near 90% here would be a warning sign of a mistake.
- With 279 locked children (about 30 with dyslexia) the interval on the locked score will be about 8 points either way.
- The label is "has a diagnosis", the test is in Spanish, and the diagnosis was reported by families and schools.
