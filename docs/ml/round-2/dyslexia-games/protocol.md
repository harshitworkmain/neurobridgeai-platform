# Dyslexia from a game-based test (second round): plan

26 December 2026. Written while the development runs were starting and before any model was scored on the locked children.

## Why a second round

The first dyslexia tournament used eye tracking of 70 children and reached a macro accuracy of 61% on new children. Pranay set a target of 90% macro accuracy, with 80% as the minimum, and asked for larger public data. This data set is 50 times larger and needs no eye tracker.

## Question

Can a child's answers in a 15-minute game-based test tell whether the child has a dyslexia diagnosis?

## Data

"Predicting risk of dyslexia with an online gamified test" (Rello and others, PLOS ONE 2020), published on Kaggle (DOI 10.34740/kaggle/dsv/1617514).

- Desktop study: 3,644 Spanish-speaking children aged 7 to 17, 392 with a professional dyslexia diagnosis (10.8%).
- Tablet study: 1,395 other children, 148 with a diagnosis. Many did not get every question.
- For each of 32 questions: clicks, right answers, wrong answers and score. Plus age, sex and two language questions.

  > *Note, 27 December 2026: one of the two language answers is very probably whether the child has ever failed a language subject at school.*

- The file's own "accuracy" and "miss rate" columns are damaged (values up to 875), so both are worked out again from the counts.

## Split

- Development: 2,915 desktop children (314 with dyslexia).
- Locked test: 729 other desktop children (78 with dyslexia), drawn at random within age and diagnosis. Scored once.
- Second test: all 1,395 tablet children. A different device and missing questions, so a harder test. Scored once.

## Models, simplest first

Logistic regression, support vector machine, random forest (the method of the original paper), gradient boosting, a small neural network, a transformer that reads the test question by question, and a blend of three of them. As a floor: age, sex and languages only.

## Scoring

- Main score: macro accuracy, the average of the share of children with dyslexia found and the share of children without it cleared.
- Also AUROC, macro F1, log loss, precision, recall, confusion matrix, calibration.
- Development: 5-fold cross-validation, 3 repeats. The cut-off for "dyslexia" always comes from children the model is not being scored on.
- Winner: the simplest model whose gap to the best macro accuracy has a 95% interval that includes 0.
- Locked and tablet tests: every model is fitted once on all development children, with the cut-off taken from the development predictions.
- Shuffled-label test for the winner (19 runs).
- Checks by age, sex and first language.

## Declared in advance

- A first look (5-fold cross-validation on all 3,644 desktop children, AUROC 0.88, macro accuracy 79%) was run before the split, to see whether the data was worth a tournament. No model or setting was chosen from it.
- The published result on this data is an accuracy of about 80% (AUROC 0.87). A result far above that would be a warning sign of a mistake, not a success.
- The label is "has a diagnosis". Some children without one may have undiagnosed dyslexia, which limits any model's score.
- The test is in Spanish. A result here does not carry over to English or Hindi without new data.
