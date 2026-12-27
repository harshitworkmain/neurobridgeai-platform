# Which model suits each play-data model? Research without real play data

27 December 2026. Demo and testing only. Nothing here was measured on children who use NeuroBridge, because there are none yet.

## Why this exists

The six play-data models in the app (round checker, break predictor, level chooser, personal progress, play by age, play-style map) were given a model type by judgement. No tournament could be run for them, because the platform has no play data yet. This report asks, for each of the six, which model type is most likely to work best on the kind of data the platform will produce, how that changes as more children play, and what to change in the code now.

## What these comparisons can and cannot tell

| Source | What it is | What it can tell | What it cannot tell |
| --- | --- | --- | --- |
| Open school data (Junyi Academy practice log, Kaggle, CC BY-NC-SA 4.0, no login): 15,000 children, 618,898 rounds, 168,783 sittings | Maths practice on the web, school grades 1 to 12, mostly 3 to 8 | How model types rank on questions of the same shape as ours (a few numbers per round, many rounds per child, noisy labels from behaviour), and how the ranking changes from 30 to 10,000 children | How accurate our models will be. The children are older, the tasks are maths, and the labels are stand-ins ("left after this round", "used a hint") |
| Open game data (Rello and others, the dyslexia game test from round 2): 3,644 children of 7 to 17, one round each | Real, skewed game measures with ages | Which way of making age norms places new children best, and which map of a round is most stable | Anything about children under 7 or about touch games |
| Made-up children | Children drawn from a formula, with a known truth | Whether a method is right when its assumption holds, how much data it needs, and how it fails when its assumption is wrong. Three different truths were used each time | Which truth real children follow. A method that wins under all three truths is a safer bet, not a proven one |

So every recommendation below is a starting choice. The last section says how the app can settle each one on real data by itself.

## Recommendation in short

| Model | In the app now | Recommended now | Switch as children grow | Evidence here |
| --- | --- | --- | --- | --- |
| Break predictor | Logistic regression on 8 numbers known before the round | Keep logistic regression and add one input: the child's own earlier rate of giving up | From about 3,000 children, let an additive model or boosted trees compete; the gain is small | Open school data: the child's own rate lifts AUROC from 0.61 to 0.66 at every size. No other model type gives more than 0.015, and only from 3,000 children |
| Round checker | Logistic regression on the rhythm of the round | Logistic regression while there are under about 1,000 labelled rounds; add the child's own earlier rate | Additive model from about 1,000 labelled rounds; boosted trees from about 4,000 | Open school data: logistic regression stays at 0.79 to 0.80 however many children; additive model 0.81 to 0.85; boosted trees and random forest 0.83 to 0.89 |
| Level chooser | Three-band logistic regression on the last round, weighted | A model that puts the child's ability and the level's difficulty on one scale, using all of the child's rounds | From about 1,000 children per game, let boosted trees compete | Made-up children, three truths: +3 to +5 points of "about right" rounds over the rule from 100 children. The current model gains nothing even at 3,000. {{BAND_SHORT}} |
| Personal progress | Change minus practice gain, over the error of a difference (reliable change index) | Keep it until a measure has 60 pairs | From 60 pairs: regression-based change on rank-based normal scores | Made-up children: on skewed measures the current rule finds 8% to 20% of real drops, the regression-based rule 40%, with the same share of false flags |
| Play by age | Two curves (usual value and spread), bell shape assumed | The same two curves after the values are reshaped (Box-Cox power) | Let the growth-chart method (LMS) compete from 100 children. Do not use quantile regression for flags | Open game data: centile error 0.050 now, 0.034 to 0.040 reshaped or LMS, from 100 children; the app's own check is passed 57% to 63% of the time now, 76% to 86% after |
| Play-style map | Principal components, 3 | Keep | Nothing to switch to | Open game data: independent components and factor analysis give the same map; a small autoencoder is worse and unstable |

## 1. Break predictor (will this round be given up?)

Stand-in question on the open school data: does the child leave after this round, from what is known before it starts (rounds and minutes in the sitting, poor rounds so far, the same exercise in a row, experience, difficulty, grade). About 27% of rounds are followed by leaving.

AUROC on 3,000 children the models never saw:

{{STOP}}

- This is a hard question: nothing gets past 0.66. The app's gate asks for 0.65, so a model may well be held back at first. That is the gate doing its job.
- The one thing that helps is knowing the child. The child's own earlier rate, pulled towards a middle value while the child is new ((times left + 1) / (rounds + 5)), adds 0.05 to 0.07 at every size. More flexible models add 0.015 at most, and reach that only from 3,000 children. Below 300 children they are worse than logistic regression.
- Recommended: keep logistic regression; add the child's own earlier rate of unfinished rounds as an input.

## 2. Round checker (did someone help in this round?)

Stand-in question: was a hint used in the round, from the rhythm of the round only (how many answers, how long, how uneven), with nothing that counts right answers. 45% of rounds used a hint.

{{HINT}}

- Here the shape of the model matters from the start. The link between rhythm and help is curved (very fast and very slow rounds both stand out), and a straight-line model cannot follow that. Logistic regression does not improve with more children.
- An additive model (one smooth curve per input, added up) gains 0.02 at 30 children and 0.05 from 300. Boosted trees and a random forest gain 0.05 to 0.09 and are ahead at every size here.
- One caution on sizes. A child in the open school data has about 40 rounds, all labelled. In the app only the rounds where a grown-up answered the question are labelled. So think in labelled rounds: about 1,500 for the first column, 4,000 for the second, 12,500 for the third.
- Recommended: logistic regression at the start, as now. Let an additive model compete from about 1,000 labelled rounds and boosted trees from about 4,000. Add the child's own earlier rate as an input (+0.02 to +0.03 for logistic regression).

Figure for sections 1 and 2: `figures/1_learning_curves_open_school_data.png`.

## 3. Level chooser (which nearby level will be about right?)

Two comparisons.

**Made-up children, three truths.** Every model type learned from rounds played under the app's rule with one round in ten at a chance-picked nearby level, as the app saves them. It then chose levels for 4,000 new made-up children, and the score is the true share of rounds that came out "about right" (50% to 85% right). The table gives the gain over the hand-written rule in points; the rule itself gets 58%, 48% and 52% under the three truths.

{{LEVEL}}

- The current model (three bands, logistic regression, weights) gains nothing over the rule under any truth, even with 3,000 children (between -2.4 and +0.3 points). It sees the last round only, which is what the rule sees.
- Boosted trees on the same inputs lose up to 8 points with 100 to 300 children and gain about 1 point with 1,000 to 3,000. A straight-line model for the share right itself gains 1 to 2 points under two truths and loses half a point under the first.
- A model that puts the child's ability and each level's difficulty on one scale (the idea behind Elo ratings and the Rasch model, used in children's practice systems such as Math Garden) gains 3 to 5 points from 100 children under all three truths, also where its own assumption is wrong (a level out of order, children who tire). Its gain comes from using all of the child's rounds, not only the last one, and from learning how far apart the levels really are.
- What this cannot show: real children may be less steady from round to round than these made-up ones, and then the gain shrinks. The app's existing check (the model must beat the rule on chance-picked rounds) will show it.

**Open school data.** Stand-in question: was the round too hard, about right or too easy, from the difficulty of the exercise, the round before and experience.

{{BAND}}

Recommended: add the ability and difficulty model as a second kind of level chooser, keep the present gate, and let the gate decide between the rule, the present model and the new one. Figure: `figures/4_level_chooser_made_up_children.png`.

## 4. Personal progress (did this child really change between two Measure rounds?)

Made-up children with a known true change, under three truths. Each rule was set up from a group of children without true change and then asked about 20,000 new children. Flags were set at 5% a side for this comparison (the app uses 2.5% a side; the ranking is the same).

{{PROGRESS}}

- With bell-shaped ups and downs the app's rule is as good as anything: 5% false flags, 45% of real drops found.
- When the practice gain depends on the first score (weak first rounds gain most), it finds about 36% where regression-based change finds about 47%.
- On a skewed measure, such as a time or a count of misses, it finds only 8% to 20% of real drops, and fewer the more pairs it is set up from. Regression-based change on rank-based normal scores keeps 5% false flags a side and finds about 40%, from 60 pairs on. With 30 pairs it flags 6% to 7%.
- Leaving out the practice gain, which the app does not do, would double or triple the false "improved" flags. The app's choice is right.
- Recommended: keep the present rule up to 60 pairs. From 60 pairs use regression-based change on rank-based normal scores (predict the later score from the first score and age; divide the miss by the usual size of misses). Figure: `figures/3_personal_progress.png`.

## 5. Play by age (is this value usual for the age?)

Open game data: 14 measures of a real game test, norms made from 100 to 2,944 children and checked on 700 others. The centile error is how far the share of new children under the 5th, 10th, 25th, 50th, 75th, 90th and 95th centile is from those numbers.

{{AGE}}

- The current method assumes a bell shape. Its error stays at 0.05 however many children it learns from, it puts 3% under the 5th centile and 6% over the 95th, and only about 6 in 10 measures pass the app's own check. On strongly skewed measures (counts of misses) its error is 0.08 to 0.09 against about 0.02 for the other methods (`tables/age_norms_by_measure_all_children.csv`).
- Reshaping the values first (one Box-Cox power for a measure) and then fitting the same two curves brings the error to 0.034 to 0.040 from 100 children, with tails of 5.5% and 4.5%. The growth-chart method (LMS, as used for height and weight charts) does the same and passes the app's check most often (81% to 86%).
- Quantile regression and centiles per year of age are closest in the middle from 300 children, but they put 7% to 9% of new children outside the 5th or 95th centile. For a rule that flags unusual values that is the wrong direction.
- Recommended: reshape first, keep the two curves. Let LMS compete. Figure: `figures/2_age_norms.png`.

## 6. Play-style map

Open game data: 192 numbers of one round for 3,644 children, squeezed into 3 by each method and judged on 700 children it had not seen.

{{MAP}}

Principal components, independent components and factor analysis give the same map (it is the same when learned from other children, 0.98 to 1.00). A small autoencoder keeps no more, tells age and label a little worse, and is not the same map twice with 300 or 1,000 children. Keep principal components. Three numbers keep only 29% of the spread here, so the map is a picture for people, not an input for other models.

## Should a tournament run by itself on real data?

Yes, inside the training step that already exists, with four rules so that it cannot fool itself.

1. **Candidates are few and ordered by simplicity.** Present model first, then the one recommended here, then one flexible challenger. A candidate only enters once there is enough data for it (the sizes in the table above).
2. **The choice is made on the training side only**, from children the model did not see while fitting (the folds by child that the code already uses for the cut-off). The tie rule of the head tournaments applies: the simplest candidate whose gap to the best has a 95% interval, from resampling children, that includes 0.
3. **The test side is used once**, for the chosen candidate only, against the present gate. If the choice were made on the test side, the best of several would look better than it is.
4. **Every candidate's score is written into the training report**, also the ones that lost, so that the paper can show the whole tournament.

With few children this picks the simple model by itself, because the flexible ones are worse or not clearly better. As children arrive it switches when the data says so, not when a size written in this report is reached.

## Changes to suggest in the code

None of these was made by this research; they go to the platform work as a list.

1. Break predictor: one more input in `pauseInputs` (src/portal/games/own.ts): the child's own earlier rate of unfinished rounds, (unfinished + 1) / (rounds + 5). The training code takes new inputs as they come.
2. Round checker: one more input in `checkerInputs`: the child's own earlier rate of helped rounds among the answered ones, (helped + 0.5) / (answered + 5).
3. A new portable kind `additive` beside `logistic` and `softmax`: for each input a short list of knots and a value at each; the chance is the logistic of the constant plus the values read off between the knots. About ten lines in `chances`. In `ml/own_data/fit.py`, `fit_two_way` fits it as a logistic regression on straight pieces between 5 knots per input.
4. The tournament of the section above in `fit_two_way`: candidates, choice on the folds by child, tie rule, all scores in the report. Boosted trees can be scored and reported before there is a portable kind for them; add a `trees` kind only if they win clearly on real data.
5. Level chooser: a second kind `ability`. The file holds a difficulty for each level, a line for the usual ability by age, and two spreads. The app keeps the child's rounds of that game, works out the ability so far, and picks the nearby level most likely to land between 50% and 85%. Worked code: `code/level_chooser_sim.py`, `family_ability`. The present gate (`tell_apart`, gain over the rule) stays as it is.
6. Personal progress: an optional part in the progress row, made when a measure has 60 pairs: reference values for the rank-based normal score, three numbers for the line (constant, first score, age), and the usual size of misses. `realChange` uses it when present. Worked code: `code/progress_sim.py`, `srb`.
7. Play by age: a power and a shift in the age row; the value is reshaped before the two curves. `fit_age` chooses between as-is, reshaped and LMS by the existing check on children it did not fit on. Worked code: `code/age_norms.py`, `changed_first` and `lms`.
8. Play-style map: no change. Write the share of the spread that the 3 numbers keep into the report.

## Limits

- No real play data. Every number here is from stand-in data or made-up children.
- The open school data is older children doing maths on the web. The label stand-ins are close in shape, not in meaning.
- Its times are rounded to 15 minutes, so the order of rounds inside a quarter of an hour is not always known.
- In the learning curves the smaller sizes are averages over 3 to 12 draws of children; the 10,000 size is one draw and is capped at 150,000 rounds, so it is close to the 3,000 size.
- The made-up children are steadier and simpler than real ones, even under the "odd" truths.
- Sizes named for switching are rough; the automatic tournament is what should decide.

## Sources to cite

- Junyi Academy Online Learning Activity Dataset (Kaggle), CC BY-NC-SA 4.0.
- Rello et al., the gamified dyslexia test data used in round 2.
- Jacobson and Truax (1991), reliable change index; McSweeny et al. (1993), regression-based change.
- Cole and Green (1992), the LMS method; Lenhard et al., continuous norming (cNORM).
- Klinkenberg, Straatemeier and van der Maas (2011), Math Garden; Pelánek (2016), Elo ratings in learning systems.
- Karumbaiah et al. (2018), predicting quitting in a learning game.

## Files

- `figures/`: four figures as png and pdf.
- `tables/`: every comparison as a summary and with all runs.
- `code/`: the scripts (`junyi_prepare.py`, `junyi_compare.py`, `age_norms.py`, `progress_sim.py`, `level_chooser_sim.py`, `style_map.py`, `figures.py`, `write_report.py`).
