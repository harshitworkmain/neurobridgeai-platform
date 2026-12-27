"""Figures, tables and report.md for the EEG attention tournament."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tab import finish, report, table
sys.path.insert(0, str(Path(__file__).resolve().parent))
from tournament import Columns, ConvGru, WindowNet  # noqa: F401  the saved models were pickled from tournament.py run as a script, so their classes are looked up here

folder, out = Path(sys.argv[1]), Path(sys.argv[2])
r = report(folder, out, 'ADHD', 'no ADHD', {'locked_test': 'Locked test (30 new children)'}, 'children')
w, D, L, S, C = r['winner'], r['development'], r['locked_test'], r['shuffled_labels'], r['checks']
rg = lambda v: f"{v[0]:.2f} to {v[1]:.2f}".replace('-', '−')
pc = lambda s: f"{s['macro_accuracy']:.0%} ({s['macro_accuracy_low']:.0%}–{s['macro_accuracy_high']:.0%})"
low = lambda n: n if n.startswith(('EEGNet', 'CNN')) else n[0].lower() + n[1:]
checks = '| Group (development children) | Children | With ADHD | Macro accuracy (95% interval) | AUROC |\n|---|---|---|---|---|\n' + ''.join(
    f"| {n} | {v['people']} | {v['yes']} | {pc(v)} | {v['auroc']:.2f} |\n" for n, v in C.items())
tie = ('It also scored highest in development.' if r['highest'] == w else
       f"{r['highest']} scored highest in development ({D[r['highest']]['macro_accuracy']:.1%}), but the gap to the simpler {low(w)} has a 95% interval of {rg(r['gap_to_best'][w])}, which includes 0.")
best_l = max(r['models'][:-1], key=lambda n: L[n]['macro_accuracy']); floor = r['models'][-1]; hi = r['highest']
verdict = 'meets the 90% target' if L[w]['macro_accuracy'] >= .9 else 'is above the 80% minimum and under the 90% target' if L[w]['macro_accuracy'] >= .8 else 'is under the 80% minimum'
open(out / 'report.md', 'w').write(f"""# Attention from EEG (second round, paper only): results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

{w} wins, with a macro accuracy of {D[w]['macro_accuracy']:.0%} in development and **{L[w]['macro_accuracy']:.0%} on 30 new children** (95% interval {L[w]['macro_accuracy_low']:.0%} to {L[w]['macro_accuracy_high']:.0%}, AUROC {L[w]['auroc']:.2f}). This {verdict}. The highest model in development was {low(hi)} at {D[hi]['macro_accuracy']:.0%} ({L[hi]['macro_accuracy']:.0%} on the new children). Round one, from game behaviour, reached 54% on a new study.

**Split by child, every model family here lands between {min(D[n]['macro_accuracy'] for n in r['models'][:-1]):.0%} and {max(D[n]['macro_accuracy'] for n in r['models'][:-1]):.0%} in development.** Published scores on this data vary widely. Two studies that also keep children apart report 82% ([T-GARNet](https://www.mdpi.com/2227-7390/13/24/4026)) and 93%, or 99% with data augmentation ([ADHDeepNet, a preprint](https://arxiv.org/html/2509.08779v1)). Not every paper says how it split the data. If windows are split at random, a model is tested on children it trained on, which can raise the score. We have not measured how much on this data.

On the new children the winner finds {L[w]['true_yes']:.0f} of {L[w]['yes']} children with ADHD and clears {L[w]['true_no']:.0f} of {L[w]['people'] - L[w]['yes']} without.

## Data

Nasrabadi and others, IEEE DataPort 2020 (DOI 10.21227/rzfh-zn36), single-file copy on Kaggle (danizo/eeg-dataset-for-adhd): 121 children aged 7 to 12, 61 with ADHD diagnosed by a psychiatrist and 60 without. 19 EEG channels at 128 Hz while the child counted characters in pictures; 62 to 338 seconds per child. After cleaning: 8,222 four-second windows.

| | Children | With ADHD |
|---|---|---|
| Development | {D[w]['people']} | {D[w]['yes']} |
| Locked test | {L[w]['people']} | {L[w]['yes']} |

## Development scores

5-fold cross-validation split by child, 3 repeats. The cut-off never comes from the children being scored.

{table(r, 'development')}
## Locked test scores

30 new children, scored once.

{table(r, 'locked_test')}
## Figures

![Macro accuracy and AUROC of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)

## Checks with the winner

{checks}
- **Winner.** {tie}
- **New children.** The best model on the locked test is {low(best_l)} at {L[best_l]['macro_accuracy']:.0%}. With 30 children one child is 3 points, so the order of the models there means little.
- **Recording length alone** (the floor) scores {D[floor]['macro_accuracy']:.0%} in development and {L[floor]['macro_accuracy']:.0%} on the locked children. Children with ADHD took longer over the task (155 against 125 seconds on average), so part of any score on this data can come from the task, not the brain signal. The three simplest band-power models do no better than this floor. The networks see fixed 4-second windows and cannot read the length directly.
- **Better than luck.** With shuffled answers, {S['runs']} runs averaged {S['mean']:.0%} and reached {S['max']:.0%} at most (p = {S['p']:.2f}).

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | No. The app cannot record EEG, and should not ask families to. |
| What is it for? | The paper only: seven model families compared on one public EEG set, with children kept apart. |
| What must it not show? | Anything about ADHD for a child. |
| Licence limit? | IEEE DataPort open access (CC BY). |

## What this adds for the paper

- A like-for-like comparison of seven model families on a public ADHD EEG set with children kept apart.
- Together with round one: neither game behaviour (54%) nor a short EEG gives an ADHD answer good enough to show a family.

## Limits

- One clinic, one device, 121 children. No second EEG study was used to test on.
- 30 locked children give intervals of about 15 points either way.
- Each network used one fixed setting, chosen in advance; EEGNet was trained once per fold, not as an ensemble, to fit the processor time.

## Files

- `tables/`: all metrics, confusion matrices, ROC points, predictions per child, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- `model/`: the fitted models and how to use the winner
""")
finish(folder, out, [Path(__file__), Path(__file__).with_name('tournament.py'), Path(__file__).with_name('prepare.py'), Path(__file__).resolve().parent.parent / 'tab.py'],
       {'numpy', 'pandas', 'scikit-learn', 'matplotlib', 'joblib', 'torch', 'scipy'},
       {'input': 'a 19-channel EEG recording at 128 Hz, filtered and cut into 4-second windows (prepare.py); table models use the band power and channel-link measures per child, the networks read the windows',
        'output': 'chance that the child has an ADHD diagnosis', 'use': 'research only; not for the app'})
print('report written')
