"""Figures, tables and report.md for the child-or-adult tournament."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tab import report, table

folder, out = Path(sys.argv[1]), Path(sys.argv[2])
r = report(folder, out, 'adult', 'child', {'locked_test': 'Locked test (new people)'})
w, D, L, S, C = r['winner'], r['development'], r['locked_test'], r['shuffled_labels'], r['checks']
rg = lambda v: f"{v[0]:.2f} to {v[1]:.2f}".replace('-', '−')
pc = lambda s: f"{s['macro_accuracy']:.0%} ({s['macro_accuracy_low']:.0%}–{s['macro_accuracy_high']:.0%})"
checks = '| Check on the development people | Measures used | Macro accuracy (95% interval) | AUROC |\n|---|---|---|---|\n' + ''.join(
    f"| {n} | {v.get('measures', 42)} | {pc(v)} | {v['auroc']:.2f} |\n" for n, v in C.items())
tie = (f"It also scored highest in development." if r['highest'] == w else
       f"{r['highest']} scored highest in development ({D[r['highest']]['macro_accuracy']:.1%}), but the gap to the simpler {w.lower()} has a 95% interval of {rg(r['gap_to_best'][w])}, which includes 0.")
open(out / 'report.md', 'w').write(f"""# Touch, second round: is a child or an adult playing? Results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

{w} wins. It tells adults from children aged 3 to 6 with a macro accuracy of {D[w]['macro_accuracy']:.0%} in development and **{L[w]['macro_accuracy']:.0%} on 31 new people** (AUROC {L[w]['auroc']:.2f}). That meets the 90% target, on a small test. On the new people it found {L[w]['true_yes']:.0f} of {L[w]['yes']} adults and recognised {L[w]['true_no']:.0f} of {L[w]['people'] - L[w]['yes']} children.

The first round asked for a child's age group on the same data and reached 52%. The data cannot answer that question well, but it answers this one, and the app needs it: a round played by a parent would spoil the child's record.

## Data

[Children's Touch Input](https://raduvatavu.usv.ro/projects/ChildrenTouchInput/) by Vatavu and others: 89 children aged 3 to 6 and 30 adults, each on a phone and a tablet. Each person became 21 measures per device (42 in all). Development: 66 children and 22 adults. Locked test: 23 children and 8 adults.

## Development scores

5-fold cross-validation, 10 repeats. Macro accuracy is the average of the share of adults found and the share of children recognised. The cut-off never comes from the people being scored.

{table(r, 'development')}
## Locked test scores

31 new people, scored once.

{table(r, 'locked_test')}
## Figures

![Macro accuracy and AUROC of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)

## Checks

{checks}
- **Winner.** {tie}
- **New people.** All seven models got all 31 locked people right, so the locked test cannot tell them apart. The floor (trials finished only) got {L['Trials finished only']['true_yes'] + L['Trials finished only']['true_no']:.0f} of 31.
- **How sure is 31 of 31?** With 8 adults, 8 of 8 right still fits a true rate as low as 63%, and 23 of 23 children a true rate as low as 85% (exact 95% limits). The development score of {D[w]['macro_accuracy']:.0%} ({D[w]['macro_accuracy_low']:.0%} to {D[w]['macro_accuracy_high']:.0%}) is the better guide.
- **One device is enough.** The app sees one device at a time. With the phone alone the score is {C['Phone only']['macro_accuracy']:.0%}, with the tablet alone {C['Tablet only']['macro_accuracy']:.0%}.
- **What the app can measure today.** With only the {C['Only what the app can measure today']['measures'] // 2} measures per device that the app's games already save, the score is {C['Only what the app can measure today']['macro_accuracy']:.0%} ({C['Only what the app can measure today, phone only']['macro_accuracy']:.0%} on the phone alone).
- **Oldest children.** Against only the 5 to 6-year-olds, the score is {C['Adults against the oldest children only (5 to 6 years)']['macro_accuracy']:.0%}.
- **Better than luck.** With shuffled answers, {S['runs']} runs averaged {S['mean']:.0%} and reached {S['max']:.0%} at most (p = {S['p']:.2f}).
- **Trials finished only** (the floor) scores {D['Trials finished only']['macro_accuracy']:.0%}: adults finish every trial and many small children do not, so part of the signal is simply that.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | Partly. Tap and drag games save where and how the finger moved; the app has no double-tap or two-finger task. The check above shows the saved measures are enough. |
| What could it safely show? | A quiet flag for the therapist or parent: "this round may have been played by an adult". Flagged rounds can be left out of progress charts and later models. |
| What must it not show? | Anything about the child's ability or age. |
| Licence limit? | The data page asks only that the paper is cited. |

## Limits

- The children are 3 to 6 years old. The app's children are mostly older, and older children touch more like adults, so expect a lower score until it is tested on them. No public data for that age is free of a signed licence.
- The locked test has 31 people, so one mistake would move the score by several points.
- 30 adults from one lab, on two devices from 2015.
- The model saw a whole session of about 30 trials per device. One short game round holds fewer touches.
- The eight locked adults were part of two earlier quick looks (see the plan).

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per person, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- `model/`: the fitted models and how to use the winner
""")
print('report written')
from tab import finish
finish(folder, out, [Path(__file__), Path(__file__).with_name('tournament.py'), Path(__file__).resolve().parent.parent / 'tab.py', '/tmp/w/to/features.py'], {'numpy', 'pandas', 'scikit-learn', 'matplotlib', 'joblib'},
       {'input': 'one row per person: 21 touch measures per device (features.py), phone and tablet side by side', 'output': 'chance that an adult is playing; at or above the cut-off the round is flagged',
        'use': 'a flag for a person to check; trained on children aged 3 to 6 and 30 adults only'})
