# Learning from the platform's own play data

**Status on 27 December 2026: the code is written and tested on made-up children. No model exists, because no real family has played.** The models are made by a scheduled run on the cloud once enough families who agreed to research have played. Until then the app uses its hand-written rules, and it goes back to them whenever a model is missing or held back.

How to run it is in [ml/own_data/README.md](../../ml/own_data/README.md). What the check on made-up children showed is in [own-data-check/README.md](own-data-check/README.md).

## Why these models and not the public datasets

The six heads in [architecture.md](architecture.md) learned from other people's recordings: other children, other countries, other tasks. None was recorded on this platform. The models here answer smaller questions, but about the platform's own games and its own children, so their answers can be checked on the platform itself.

## What the app already saves for them

Every touch and every change on the screen with its time, the seed and the level, so a round can be replayed exactly. Whether someone helped. The level the rule asked for, whether chance picked another one, and how likely the level used was. Which games were shown and which was chosen. The research export adds a fixed training or testing side for each family, and from format 3 the minutes since the child's round before, in place of any clock time.

## The six models

| Model | Learns from | Method | Why this method |
|---|---|---|---|
| Round checker | Rounds where a grown-up said whether someone helped | Logistic regression on the rhythm of the round: length, number of events, the gaps between them, success, level, age | Helped rounds are the label the app already asks for. Response-time patterns are the standard sign of answers that are not the test-taker's own |
| Break predictor | Whether each round was finished or given up | Logistic regression on what is known before the round: rounds and minutes in this sitting, how many were given up, the last one | The question "will this round be given up, given that the child is still playing" is a discrete-time survival model, and a logistic regression on rounds is that model |
| Level chooser | Whether a level was too hard, about right or too easy | For each game, a three-way logistic regression on the level, the last level and its success, experience and age. Rounds at a chance-picked level count for more | The right level is a causal question: what would have happened at another level? Only the rounds where chance picked the level can answer it |
| Personal progress | Pairs of Measure rounds of one child, 1 to 30 days apart | Intraclass correlation and standard error of measurement for each number, then the reliable change index | A change smaller than a child's own day-to-day spread is not a change |
| Play by age | Each child's first Measure round | For each number, a curve for the usual value by age and a second one for the spread | Growth-chart methods (LMS, GAMLSS) do the same with more flexible curves. Two simple curves are what a few hundred children can support |
| Play-style map | The numbers of every finished round | Principal components for each game | A first, honest version. See "Later" below |

Each has a minimum amount of data and a check on families it has not seen, in [gates.py](../../ml/own_data/gates.py).

### Choosing the level

Adaptive practice systems such as Math Garden rate child and item on one scale, as in chess, and aim at a fixed chance of success (Klinkenberg, Straatemeier and van der Maas, 2011). That works with thousands of items. A game here has five levels, so the model asks directly which of the levels next to the last one is most likely to be "about right" (half to 85% right, the same limits as the rule).

A model that learns only from levels a rule chose cannot know what another level would have done. This is why the app has, from the start, picked a nearby level by chance in one Play round of ten and saved the chance of the level used. With those chances, rounds can be weighted by how unlikely their level was (inverse propensity weighting), and a new way of choosing can be judged on old rounds before any child meets it (off-policy evaluation; the self-normalised estimate of Swaminathan and Joachims, 2015). The model and the rule are both judged this way on the same test rounds. The model replaces the rule for a game only if at least 30 test rounds were played at the level the model proposes where the rule wanted another, and the lower end of the range for its gain over the rule is above zero. A first version compared the model with the rounds as they were played, and a review on made-up data showed that a plain copy of the rule would have passed that, because the chance-picked levels cost a little. A second review showed that with 500 made-up children a model could pass on 7 such rounds by luck, which is why 30 are needed. In the made-up data that takes about 3,750 children, so the level chooser will be the last of these models to appear. When it is in use, the app still saves the rule's level and the chance of the level used, so the next model can be judged the same way.

### Suggesting a break

Quitting has been predicted from play logs in learning games (Karumbaiah, Baker and Shute, 2018, in Physics Playground), and the risk of not going on has been modelled round by round with discrete-time survival analysis (Kim and Chung, 2012). The model here uses only what is known before a round starts. Its cut-off is set on training children it did not see, so that at most one round in ten that would have been finished is interrupted. A grown-up can always overrule it, as with the daily limit.

### Real change and children of the same age

For each number a game reports, two Measure rounds of the same child give the intraclass correlation (how much of the difference between two rounds is the child, not the day) and the standard error of measurement. The app calls a change real only when it is larger than 1.96 × √2 × that error after taking off the usual gain from knowing the game, which is the reliable change index of Jacobson and Truax (1991). Numbers with a correlation under 0.75 are not compared at all.

The comparison by age fits the usual value as a curve over age and the spread as a second curve, in the spirit of growth charts (Cole and Green, 1992; Rigby and Stasinopoulos, 2005). It answers only inside the ages it learned from. It is checked by counting how many test children fall between the 10th and 90th centile: about eight in ten should, with not more than two in ten on either side. From 60 test children on, at least 3 in 100 must also lie on each side, because an almost empty side shows a lopsided spread.

Both are shown only to the child's professionals, as small lines under the numbers of a round, and both say "here": the comparison is with children on this platform, not with a norm.

### Later: a model that reads the whole round

The other models see a round as a handful of numbers. Self-supervised models of event sequences learn a summary from the raw order of events without any labels: CoLES by contrasting pieces of the same person's sequence (Babaev and others, 2022), player2vec by predicting hidden events as a language model does (2024). They need many thousands of rounds. The map made now is the principal components of each game's numbers, which is the right size for the first families, and the place where such a model would go.

## What is not done

- No model has seen a real child. Every number in the tests comes from made-up children whose behaviour was written into the simulator.
- Using children's data needs the family's consent to research (the app asks for it) and an ethics committee's approval (not asked for yet). The scheduled run does nothing without an approval number.
- A suggested break is not recorded, see the README.

## Sources

- Babaev and others (2022). CoLES: Contrastive Learning for Event Sequences with Self-Supervision. SIGMOD. arXiv:2002.08232.
- Cole and Green (1992). Smoothing reference centile curves: the LMS method and penalized likelihood. Statistics in Medicine.
- Jacobson and Truax (1991). Clinical significance: a statistical approach to defining meaningful change in psychotherapy research. Journal of Consulting and Clinical Psychology.
- Karumbaiah, Baker and Shute (2018). Predicting quitting in students playing a learning game. Educational Data Mining.
- Kim and Chung (2012). CRESST report on discrete-time survival analysis of players' risk of not reaching the next level of an instructional game.
- Klinkenberg, Straatemeier and van der Maas (2011). Computer adaptive practice of maths ability using a new item response model for on the fly ability and difficulty estimation. Computers & Education.
- player2vec: A Language Modeling Approach to Understand Player Behavior in Games (2024). arXiv:2404.04234.
- Rigby and Stasinopoulos (2005). Generalized additive models for location, scale and shape. Applied Statistics.
- Swaminathan and Joachims (2015). The self-normalized estimator for counterfactual learning. NeurIPS.
