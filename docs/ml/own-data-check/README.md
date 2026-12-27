# Models from the platform's own play data: the check on made-up children

26 December 2026. **Every number here comes from made-up children. It shows that the training code works. It says nothing about how accurate these models will be on real children.** No real family has played yet, so no real model exists. The files the run made are not kept, and the server refuses any file made from made-up data.

How the models work and where they come from in the research: [own-data.md](../own-data.md). The code: [`ml/own_data`](../../../ml/own_data/README.md).

## The newest run: several kinds of model compete

27 December 2026, after the methods were [compared and improved](../own-data-research/report.md). All 13 tests of the fitting code and all 11 of the table code pass. The whole run was done twice, and the server's own code accepted every file it made, so the training code and the app agree on the new formats.

| | 500 made-up children | 4,500 made-up children |
|---|---|---|
| Rounds | 15,345 | 134,481 |
| Pieces made | 26 | 28 |
| Held back | 6: three level choosers, three numbers that are the same for every child | 4: one level chooser, the same three numbers |
| Break predictor, AUROC on test children (0.65 needed) | 0.71 | 0.70. Logistic regression won. The additive model and the trees were no better |
| Level chooser, about-right rounds with the rule and with the model | Too few rounds to tell: 2 to 7, and 30 are needed | Bubble Pop 55% and 59%, Memory Match 56% and 61%. Star Catcher 55% and 58%, held back because the gain could be luck |
| Full list | [report](v5/out-500-children/report.md) | [report](v5/out-4500-children/report.md) |

- **The new level model won in all three games** at 4,500 children. It puts the child's ability and the level's difficulty on one scale. The made-up children also behave by such a scale, so this does not show that it suits real children.
- **The comparison of models for the round checker says nothing here.** The made-up "someone helped" is so easy to spot that every kind scores 1.00.
- **The straight version of the comparison by age won everywhere,** because these made-up numbers are not very lopsided. The other versions were tested on a lopsided number in the unit tests.

The earlier runs, with the first version of the models, are below.

## What was run first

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
