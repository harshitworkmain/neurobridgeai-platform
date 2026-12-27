"""Figures, tables and report.md for the tablet dyslexia tournament."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent), str(HERE.parent / 'round2')]
from tab import finish, report, table
from tournament import WithDesktop  # noqa: F401  the saved models were pickled from tournament.py run as a script

folder, out = Path(sys.argv[1]), Path(sys.argv[2])
r = report(folder, out, 'dyslexia', 'no dyslexia', {'locked_test': 'Locked test (279 new tablet children)'}, 'children')
w, D, L, S, C = r['winner'], r['development'], r['locked_test'], r['shuffled_labels'], r['checks']
rg = lambda v: f"{v[0]:.2f} to {v[1]:.2f}".replace('-', '−')
pc = lambda s: f"{s['macro_accuracy']:.0%} ({s['macro_accuracy_low']:.0%}–{s['macro_accuracy_high']:.0%})"
low = lambda n: n[0].lower() + n[1:]
checks = '| Group or check (locked tablet children) | Children | With dyslexia | Macro accuracy (95% interval) | AUROC |\n|---|---|---|---|---|\n' + ''.join(
    f"| {n} | {v['people']} | {v['yes']} | {pc(v)} | {v['auroc']:.2f} |\n" for n, v in C.items())
tie = ('It also scored highest in development.' if r['highest'] == w else
       f"{r['highest']} scored highest in development ({D[r['highest']]['macro_accuracy']:.1%}), but the gap to the simpler {low(w)} has a 95% interval of {rg(r['gap_to_best'][w])}, which includes 0.")
best_l = max(r['models'][:-1], key=lambda n: L[n]['macro_accuracy']); floor = r['models'][-1]; names = r['models'][:-1]
G, GA = C['Game answers only, no age, sex or language answers'], C['Game answers and age, no sex or language answers']
DG, DA = C['Desktop model without sex and language answers (gradient boosting), on the locked tablet children'], C['Desktop model with all answers (gradient boosting), on the locked tablet children']
TR = 'Gradient boosting with desktop children added'
verdict = 'meets the 90% target' if L[w]['macro_accuracy'] >= .9 else 'is above the 80% minimum and under the 90% target' if L[w]['macro_accuracy'] >= .8 else 'is under the 80% minimum'
open(out / 'report.md', 'w').write(f"""# Dyslexia from a game-based test on tablets (third round): results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

{w} wins, with a macro accuracy of {D[w]['macro_accuracy']:.0%} in development and **{L[w]['macro_accuracy']:.0%} on 279 new tablet children** (95% interval {L[w]['macro_accuracy_low']:.0%} to {L[w]['macro_accuracy_high']:.0%}, AUROC {L[w]['auroc']:.2f}). This {verdict}. The desktop model of round two scored 57% on tablet children, so a tablet model of its own is clearly better, but it stays below the desktop result (80.5%).

**No model family came close to 80%.** In development all eight land between {min(D[n]['macro_accuracy'] for n in names if n != 'Small neural network'):.0%} and {max(D[n]['macro_accuracy'] for n in names):.0%}, apart from the small neural network ({D['Small neural network']['macro_accuracy']:.0%}). The original paper reports 61% to 77% for tablet models by age group. The tablet study is smaller (1,395 against 3,644 children) and most children did not get every question, so there is less to learn from.

**Adding the 3,644 desktop children did not help** ({D[TR]['macro_accuracy']:.0%} in development, {L[TR]['macro_accuracy']:.0%} locked). The two versions of the test do not measure the same thing closely enough to pool.

**Here the score does come from the games.** With game answers only, the same model scores {G['macro_accuracy']:.0%} on the locked children, the same as with age, sex and language answers. On desktop the background answers carried about 10 points. On tablets they add nothing: 96% of children gave the same native-language answer.

On the new children the winner finds {L[w]['true_yes']:.0f} of {L[w]['yes']} children with dyslexia ({L[w]['recall_yes']:.0%}) and clears {L[w]['recall_no']:.0%} of the others. Because 1 child in 10 has dyslexia, {L[w]['precision_yes']:.0%} of its "dyslexia" calls are right.

## Data

The tablet study of [Rello and others, PLOS ONE 2020](https://doi.org/10.1371/journal.pone.0241687), data on Kaggle (DOI 10.34740/kaggle/dsv/1617514): 1,395 Spanish-speaking children aged 7 to 17, 148 with a diagnosis. Per question: clicks, right answers, wrong answers, score, and the shares of right and wrong clicks. Plus age, sex, native language, and the column `Otherlang`, which is very probably whether the child has failed a language subject at school. Which questions a child got depended on age: nobody got question 29, a quarter did not get eight others, and two thirds did not get four more.

| | Children | With dyslexia |
|---|---|---|
| Development | {D[w]['people']:,} | {D[w]['yes']} |
| Locked test | {L[w]['people']} | {L[w]['yes']} |

## Development scores

5-fold cross-validation, 3 repeats. The cut-off never comes from the children being scored.

{table(r, 'development')}
## Locked test scores

279 new tablet children, scored once.

{table(r, 'locked_test')}
## Figures

![Macro accuracy and AUROC of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)

## Checks with the winner

{checks}
- **Winner.** {tie}
- **New children.** The best model on the locked test is {low(best_l)} at {L[best_l]['macro_accuracy']:.1%}. The winner minus each other model: {', '.join(f'{low(n)} {rg(v)}' for n, v in r['locked_test_winner_minus'].items() if n != w and n in names)}.
- **Age.** The middle age band does best ({C['Age 9 to 11']['macro_accuracy']:.0%}); the youngest and oldest are weaker ({C['Age 7 to 8']['macro_accuracy']:.0%} and {C['Age 12 to 17']['macro_accuracy']:.0%}), with only 6 to 12 children with dyslexia per age band in the locked test, so these figures are rough.
- **Why the desktop model failed on tablets.** The plan guessed it was the language answer. It is not only that: a desktop model without sex and language answers scores {DG['macro_accuracy']:.0%} on these children, and with all answers {DA['macro_accuracy']:.0%}. The game answers themselves behave differently on a tablet.
- **Age, sex and languages alone** (the floor) score {D[floor]['macro_accuracy']:.0%} in development and {L[floor]['macro_accuracy']:.0%} on the locked children.
- **Better than luck.** With shuffled answers, {S['runs']} runs averaged {S['mean']:.0%} and reached {S['max']:.0%} at most (p = {S['p']:.2f}).

## Use in the platform

| Question | Answer |
|---|---|
| Standing in the platform | Advisory only, as Pranay decided for the dyslexia head. |
| Does the app collect the inputs? | The same kind (clicks, right and wrong answers per question), once the app rebuilds these questions. They are in Spanish. |
| Which model for which device? | This one for tablets and phones, the round-two model for computers. Use the "game answers only" form of each, so that nothing depends on how the Spanish studies recruited. |
| What could it safely show? | "A reading check with a specialist may be worth it." About 3 in 4 flags are false alarms at this accuracy. |
| What must it not show? | A dyslexia label or score for a child. |
| Licence limit? | The Kaggle page states no licence; the paper is CC BY 4.0. Ask the authors before product use. |

## Limits

- Under the 80% minimum, and the data offers no clear way to raise it: eight model families and the larger desktop study were tried.
- Spanish only. The diagnosis was reported by families and schools.
- 29 locked children with dyslexia: the locked score can move 8 points either way.
- These children were looked at once in round two (see the plan), so they are not untouched.

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per child, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- `model/`: the fitted models and how to use the winner
""")
finish(folder, out, [Path(__file__), HERE / 'tournament.py', HERE.parent / 'round2' / 'prepare.py', HERE.parent / 'round2' / 'tab.py', HERE.parent / 'round2' / 'nets.py'],
       {'numpy', 'pandas', 'scikit-learn', 'matplotlib', 'joblib', 'torch'},
       {'input': 'one row per child: age, sex, two language answers, and for each of 32 game questions the clicks, right answers, wrong answers, score and the shares of right and wrong clicks; questions a child did not get are left empty',
        'output': 'chance that the child has a dyslexia diagnosis; at or above the cut-off the child is flagged', 'use': 'advisory and research only: Spanish tablet test; a flag is a reason for a specialist check, never a diagnosis'})
print('report written')
