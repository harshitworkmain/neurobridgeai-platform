# Models from the platform's own play data

Six small models that learn from rounds played on Neurobridge itself. **None of them exists yet**, because no real family has played. This folder holds the code that makes them once there is enough data, and until then the app keeps to its hand-written rules.

The research behind the choices, with sources, is in [docs/ml/own-data.md](../../docs/ml/own-data.md), and the comparison with other methods in [docs/ml/own-data-research](../../docs/ml/own-data-research/report.md).

| Model | File it writes | The app uses it to |
|---|---|---|
| Round checker | `own/round-checker.json` | Tell a professional that a round with no answer to "did someone help?" was probably helped |
| Break predictor | `own/break.json` | Suggest a break before a round that would probably be given up |
| Level chooser | `own/level-GAME.json`, one for each game | Propose the next level in Play mode, in place of the rule |
| Personal progress | `own/tables.json` | Tell real change between two Measure rounds from a good or bad day |
| Play by age | `own/tables.json` | Compare a number of a Measure round with children of the same age |
| Play-style map | `own/tables.json` | Nothing yet. A few numbers for each round that later models can build on |

## The steps

Training never runs on a family's or a developer's computer. The scheduled run in [.github/workflows/own-models.yml](../../.github/workflows/own-models.yml) does all three steps on GitHub's machines every Monday, once its three settings exist.

```
npm run research:export -- EXPORT "ethics approval number"     # families who agreed to research; no names, dates or free text
npm run research:features -- EXPORT FEATURES                   # one row of numbers for each round, from the games' own rules
cd ml && python -m own_data.train FEATURES OUT                 # fits what has enough data, writes OUT/own and OUT/report.md
```

Then a person reads `OUT/report.md` and copies the folder `OUT/own` into the server's models folder (`MODELS_DIR`). The server checks every file against the worked examples inside it, and the app picks the models up within an hour.

## What keeps a bad model out

- **A minimum amount of data** for every model, in [gates.py](gates.py). With less, the report says "waiting" and what is short.
- **A small tournament on the training side.** For four of the six, several kinds of model compete, and the simplest one that is level with the best is used. The report lists them all.
- **A check on families the model has not seen.** The export puts every family on the training or the testing side for good, and brothers and sisters stay together. A model that is not good enough there is "held back" and no file is written.
  - Round checker and break predictor: how well they rank test rounds (AUROC). The break predictor's cut-off is set so that at most one finished round in ten would have been interrupted.
  - Level chooser: would children have had more "about right" rounds with the model than with the hand-written rule? The app picks a nearby level by chance in one Play round of ten and saves how likely each level was, and that is what makes this question answerable. The model is used only if enough test rounds can tell the two apart and even the careful end of the range is above no gain.
  - Play by age: about eight of ten test children must lie between the 10th and the 90th centile, and not more than two in ten on either side.
- **No child's round in a file.** The files hold fitted numbers and worked examples made up from averages.
- **Made-up data cannot reach a child.** `python -m own_data.simulate` writes made-up rounds for testing this code. Whatever is trained from them is marked, and the server refuses it.

## Tests

```
cd ml
python -m unittest own_data.test_tables     # needs only Python
python -m unittest own_data.test_fit        # needs numpy, scipy and scikit-learn: for the training machine
```

`test_fit` trains all six on 500 made-up children. On 27 December 2026 it passed on the cloud, and the files it made were read by the server's own code. The cloud run also reviewed the statistics, and the level chooser's check was made stricter after it. A second run on 27 December passed too. It showed that a level chooser made from 500 children is luck (a gain of 9 points resting on 7 rounds), so the rounds that count are now only those played at the model's level where the rule wanted another, and 30 of them are needed. In the made-up data that takes about 3,750 children. The comparison by age is now also held back when almost no test child lies on one side. A third run confirmed it: with 500 made-up children 26 pieces are made and 6 held back, and no level chooser is made. With several kinds of model competing, `test_fit` passed again the same day, and so did whole runs with 500 and 4,500 made-up children: [the check](../../docs/ml/own-data-check/README.md). That shows the code works. It says nothing about how good the models will be on real children.

## Limits

- Boosted trees can win the tournament, but the app cannot run them. The report then says so, and the best of the other kinds is used.
- The numbers in `gates.py` are a judgement, not a result.
- A suggested break is not saved anywhere yet, so once the break predictor is in use, later training sees fewer of the rounds it would have stopped.
- The comparison by age assumes that children of one age are spread like a bell curve around the usual value, if need be after straightening a lopsided number. The check on test children catches the worst of it, not all.
- The play-style map is a plain summary (principal components). A model that reads the whole sequence of moves needs far more rounds than the first families will give.
