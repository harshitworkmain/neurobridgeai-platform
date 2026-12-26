# Touch, second round: is a child or an adult playing? Plan

26 December 2026. Written before the tournament and before any model was scored on the locked people.

## Why a second round

The first touch tournament asked for a child's age group (3, 4 or 5 to 6 years) and reached a macro accuracy of 52% on new children. Pranay set a target of 90% macro accuracy, with 80% as the minimum. The only larger public touch data set (ChildCIdb, 438 children) needs a signed licence, so it cannot be used. The same public data also holds 30 adults, which allows a different question that the app needs.

## Question

From the way someone taps and drags, is it a child aged 3 to 6 or an adult?

Use in the app: a game round played by a parent or therapist would spoil the child's record. A flag "this round looks like an adult played it" protects the data that every later model learns from.

## Data

Children's Touch Input (Vatavu and others, 2015): 89 children aged 3 to 6 and 30 adults, each on a phone and a tablet, four tasks (tap, double tap, drag, two-finger drag). Each person and device becomes 21 measures, the same as in the first round.

## Split

- Development: 66 children and 22 adults.
- Locked test: the 23 children locked in the first round and 8 adults drawn at random. Scored once. The first round used these children for another question (age group); no child-or-adult model has seen them.

## Models, simplest first

Logistic regression, nearest neighbours, support vector machine, random forest, gradient boosting, a small neural network, and a blend of three. As a floor: only the number of trials each person finished.

## Scoring

- Main score: macro accuracy (the average of the share of adults found and the share of children recognised).
- Also AUROC, macro F1, log loss, precision, recall, confusion matrix, calibration.
- Development: 5-fold cross-validation, 10 repeats, with the cut-off taken from people the model is not being scored on.
- Winner: the simplest model whose gap to the best has a 95% interval that includes 0.
- Shuffled-label test for the winner (99 runs).
- Checks: phone only, tablet only, only the measures the app's games can supply, taps only, and adults against only the oldest children (5 to 6 years).

## Declared in advance

- The first round already ran a child-or-adult check with its winning model on the development children plus all 30 adults (AUROC 0.99), and today a quick check on all 119 people gave 98%. So 8 of the locked people (the adults) were part of those looks; the 23 locked children were not labelled against adults before.
- The locked test is small (31 people), so its interval will be wide.
- The children are 3 to 6 years old. Older children touch more like adults, so the score will be lower for the app's 7 to 12-year-olds. No public data covers them without a signed licence.
- The adults' sex is not recorded, so no check by sex is possible.
