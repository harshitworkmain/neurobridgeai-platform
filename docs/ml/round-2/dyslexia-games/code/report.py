"""Figures, tables and report.md for the game-based dyslexia tournament."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tab import report, table

folder, out = Path(sys.argv[1]), Path(sys.argv[2])
r = report(folder, out, 'dyslexia', 'no dyslexia', {'locked_test': 'Locked test (new children, desktop)', 'tablet': 'Tablet study (new children, new device)'}, 'children')
w, D, L, T, S, C = r['winner'], r['development'], r['locked_test'], r['tablet'], r['shuffled_labels'], r['checks']
TT = C['Trained and tested within the tablet study (gradient boosting, cross-validated)']; G, GA = C['Game answers only, no age, sex or language answers'], C['Game answers and age, no sex or language answers']
rg = lambda v: f"{v[0]:.2f} to {v[1]:.2f}".replace('-', '−')
pc = lambda s: f"{s['macro_accuracy']:.0%} ({s['macro_accuracy_low']:.0%}–{s['macro_accuracy_high']:.0%})"
checks = '| Group | Children | With dyslexia | Macro accuracy (95% interval) | AUROC |\n|---|---|---|---|---|\n' + ''.join(
    f"| {n} | {v['people']} | {v['yes']} | {pc(v)} | {v['auroc']:.2f} |\n" for n, v in C.items())
tie = (f"It also scored highest in development." if r['highest'] == w else
       f"{r['highest']} scored highest in development ({D[r['highest']]['macro_accuracy']:.1%}), but the gap to the simpler {w.lower()} has a 95% interval of {rg(r['gap_to_best'][w])}, which includes 0.")
best_l = max(r['models'][:-1], key=lambda n: L[n]['macro_accuracy'])
open(out / 'report.md', 'w').write(f"""# Dyslexia from a game-based test (second round): results

26 December 2026. Plan written before the locked test: [protocol.md](protocol.md).

## Result

{w} wins, with a macro accuracy of {D[w]['macro_accuracy']:.0%} in development and **{L[w]['macro_accuracy']:.0%} on 729 new children** (95% interval {L[w]['macro_accuracy_low']:.0%} to {L[w]['macro_accuracy_high']:.0%}, AUROC {L[w]['auroc']:.2f}). The first round, with an eye tracker and 70 children, reached 61% on new children.

**This is at the 80% minimum and well short of the 90% target.** No model family did better: all seven land within a few points of each other and of the published result on this data (about 80%). That points to a limit in the data, not in the models.

**Part of that 80% does not come from the games.** In this study 25% of the Spanish-only children have a diagnosis but only 6% of the bilingual children, so the native-language answer already helps to separate the classes. The model also sees what is very probably a school record (`Otherlang`, see Data). With the game answers only, the same model scores {G['macro_accuracy']:.0%} on the new children (AUROC {G['auroc']:.2f}); with age added, {GA['macro_accuracy']:.0%}. That is the honest figure for what the games measure.

**The model does not carry over to another device.** On {T[w]['people']:,} children from a separate tablet study the desktop model scores only {T[w]['macro_accuracy']:.0%}. A model trained on tablet children themselves reaches {TT['macro_accuracy']:.0%}, so the tablet answers can be learned, but each device needs its own model.

On the new children the winner finds {L[w]['true_yes']:.0f} of {L[w]['yes']} children with dyslexia ({L[w]['recall_yes']:.0%}) and clears {L[w]['recall_no']:.0%} of the others. Because only 1 child in 9 has dyslexia, {L[w]['precision_yes']:.0%} of its "dyslexia" calls are right.

## Data

[Rello and others, PLOS ONE 2020](https://doi.org/10.1371/journal.pone.0241687), data on Kaggle (DOI 10.34740/kaggle/dsv/1617514): a 15-minute online test of 32 game questions in Spanish. Desktop study: 3,644 children aged 7 to 17, 392 with a professional dyslexia diagnosis. Tablet study: 1,395 other children, 148 with a diagnosis. For each question: clicks, right answers, wrong answers, score, and the shares of right and wrong clicks (worked out again, because the file's own columns are damaged). Plus age, sex, whether Spanish is the child's only native language, and a column named `Otherlang`. The data page does not explain it. It is very probably the paper's "language subject" answer: whether the child has ever failed a language subject at school.

| | Children | With dyslexia |
|---|---|---|
| Development (desktop) | {D[w]['people']:,} | {D[w]['yes']} |
| Locked test (desktop) | {L[w]['people']:,} | {L[w]['yes']} |
| Tablet study | {T[w]['people']:,} | {T[w]['yes']} |

## Development scores

5-fold cross-validation, 3 repeats. Macro accuracy is the average of the share of children with dyslexia found and the share of children without it cleared. The cut-off never comes from the children being scored.

{table(r, 'development')}
## Locked test scores

729 new children from the desktop study, scored once.

{table(r, 'locked_test')}
## Tablet study scores

1,395 children on another device, scored once with the desktop models. Many of them did not get every question; missing answers were filled with the typical desktop value.

{table(r, 'tablet')}
## Figures

![Macro accuracy and AUROC of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)

## Checks with the winner

{checks}
- **Winner.** {tie}
- **New children.** The best model on the locked test is {best_l.lower()} at {L[best_l]['macro_accuracy']:.1%}. The winner minus each other model: {', '.join(f'{n.lower()} {rg(v)}' for n, v in r['locked_test_winner_minus'].items() if n != w and n in r['models'][:-1])}.
- **Age, sex and languages alone** (the floor) score {D['Age, sex and languages only']['macro_accuracy']:.0%} in development and {L['Age, sex and languages only']['macro_accuracy']:.0%} on the locked children, but the game answers alone reach only about the same level (see the language answer below).
- **Better than luck.** With shuffled answers, {S['runs']} runs averaged {S['mean']:.0%} and reached {S['max']:.0%} at most (p = {S['p']:.2f}).
- **Language answer.** "Spanish-only" means the family answered that Spanish is the child's only native language; the others are bilingual. The diagnosis rates (25% against 6%) suggest the two groups were recruited in different ways. Trained and tested inside one group, the model scores {C['Spanish-only children: trained and tested within this group']['macro_accuracy']:.0%} for Spanish-only and {C['Bilingual children: trained and tested within this group']['macro_accuracy']:.0%} for bilingual children.
- **Published result.** The original paper reports 79.8% accuracy and ROC 0.873 with 10-fold cross-validation and all the answers, language included. Our {L[w]['macro_accuracy']:.1%} and {L[w]['auroc']:.2f} on locked children repeat it. The paper trained separate tablet models (61% to 77% by age group); it did not test the desktop model on tablets.
- **Why not higher?** The label is "has a diagnosis". Some children without one will have undiagnosed dyslexia, and a 15-minute test is noisy. The original authors reached the same level.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | The same kind: clicks, right and wrong answers per game question. The app does not have these 32 questions, and they are in Spanish. |
| Phone or computer? | The model must be trained on the device it will run on. The desktop model failed on tablets. |
| What would it take? | Build similar questions in English and Hindi, collect our own answers, and train again. This model cannot be moved across languages. |
| What could it safely show? | After that: "a reading check with a specialist may be worth it", never "has dyslexia". At this accuracy about 7 in 10 flags would be false alarms. |
| What must it not show? | A dyslexia label or score for a child. |
| Licence limit? | The Kaggle page states no licence; the paper is CC BY 4.0. Fine for research and a paper; ask the authors before product use. |

## What this adds for the paper

- A dyslexia screen from game answers alone, with no eye tracker, tested on new children.
- A second negative result: about 5 to 10 points of our score come from the background answers, not from the games. They probably reflect both how children were recruited and their school record.
- A clear negative result: a model trained on desktop answers fails on tablet answers, which published work on this data did not test.
- A like-for-like comparison of seven model families against the original paper's random forest, with honest cut-offs.
- Evidence that deeper models do not beat simple ones on this kind of data.

## Limits

- Spanish only. Ages 7 to 17.
- The diagnosis was reported by families and schools in an online study; nobody checked it.
- The tablet study differs in two ways at once (device and missing questions), so it cannot say which one breaks the desktop model.
- A first look on all desktop children was made before the split (see the plan).

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per child, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- `model/`: the fitted models and how to use the winner
""")
print('report written')
from tab import finish
finish(folder, out, [Path(__file__), Path(__file__).with_name('tournament.py'), Path(__file__).with_name('prepare.py'), Path(__file__).with_name('save_models.py'), Path(__file__).with_name('extra_checks.py'), Path(__file__).resolve().parent.parent / 'tab.py', Path(__file__).resolve().parent.parent / 'nets.py'],
       {'numpy', 'pandas', 'scikit-learn', 'matplotlib', 'joblib', 'torch'},
       {'input': 'one row per child: age, sex, two language answers, and for each of 32 game questions the clicks, right answers, wrong answers, score and the shares of right and wrong clicks (prepare.py)',
        'output': 'chance that the child has a dyslexia diagnosis; at or above the cut-off the child is flagged', 'use': 'research only: Spanish desktop test; a flag is a reason for a specialist check, never a diagnosis'})
