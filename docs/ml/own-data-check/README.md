# Models from the platform's own play data: the check on made-up children

26 December 2026. **Every number here comes from made-up children. It shows that the training code works. It says nothing about how accurate these models will be on real children.** No real family has played yet, so no real model exists. The files the run made are not kept, and the server refuses any file made from made-up data.

How the models work and where they come from in the research: [own-data.md](../own-data.md). The code: [`ml/own_data`](../../../ml/own_data/README.md).

## What was run

On the cloud machine, with Python 3.13, numpy 2.5 and scikit-learn 1.10. Nothing was trained on the laptop.

1. The tests of the table code: 9 of 9 pass ([output](tables/test_tables_output.txt)).
2. The tests of the fitting code, which train all six models on 500 made-up children: 9 of 9 pass, with no warnings ([output](tables/test_fit_output.txt)).
3. A whole run as the weekly job will do it: 500 made-up children, 15,345 rounds, 2.8 seconds. Of 32 pieces, 26 were made and 6 were held back by their own checks. The full list is in [report.md](report.md) and, as numbers, in [tables/report.json](tables/report.json).

## What came out

| Model | Result on made-up children | What it shows |
|---|---|---|
| Round checker (did someone help?) | Made. AUROC 1.00 on test children | The made-up helping is far too easy to spot. Real play will be harder |
| Break predictor | Made. AUROC 0.70 on test children (0.65 needed). Finds 31% of given-up rounds with 9% false alarms | The check lets through a modest model, as planned |
| Level chooser | Held back for all three games | Correct. With 500 children only 2 to 7 test rounds can tell the model from the hand-written rule, and 30 are needed |
| Personal progress | Made for 12 numbers. Only the share of right answers is steady enough to follow one child (0.78 to 0.80) | The steadiness check separates steady numbers from noisy ones |
| Play by age | Made for 9 numbers, held back for 3 that are the same for every child | 72% to 89% of test children lie between the 10th and 90th centile, where 80% is expected |
| Play-style map | Made for all three games | The map can be drawn. Whether it shows anything is a question for real data |

## What the three runs changed

The check was run three times, and the first two found real faults that were fixed before the third.

- **First run.** A comparison by age was made for a number that is the same for every child. The check for that never fired, because of rounding. Fixed.
- **First run, review.** The level chooser was judged against the rounds as they were played, and a plain copy of the hand-written rule would have passed. It is now judged against the rule on the same rounds.
- **Second run.** A level chooser for one game passed by luck: an estimated gain of 9 points resting on 7 rounds, where the true gain in the made-up data was under 1 point. Now only rounds played at the level the model proposes, where the rule wanted another, are counted, and 30 are needed. In the made-up data that takes about 3,750 children.
- **Second run.** A lopsided comparison by age could pass with almost no child on one side. From 60 test children on, at least 3 in 100 must lie on each side.
- **Third run.** Passed with nothing left to fix.

## What this does not show

- Whether any of these models is right about real children. The made-up children follow simple rules that were written by hand.
- Whether the limits (for example 30 rounds, or an AUROC of 0.65) are the right ones. They are a judgement and should be looked at again with the first real data.
