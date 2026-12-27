"""report.md for the named-moves tournament (run after report.py)."""
import json
import sys
from pathlib import Path

from tournament import ACTIVITIES, SETS

out = Path(sys.argv[1]); r = json.load(open(out / 'tables' / 'results.json'))
w, D, L, S, C, sp = r['winner'], r['development'], r['locked_test'], r['shuffled_labels'], r['checks'], r['split']
rg = lambda v: f"{v[0]:.2f} to {v[1]:.2f}".replace('-', '−')


def table(part):
    o = '| Model | Macro accuracy, all 11 moves (95% interval) | Macro accuracy within the group (95% interval) | Accuracy | Macro F1 | AUROC | Log loss |\n|---|---|---|---|---|---|---|\n'
    for n in r['models']:
        s = r[part][n]
        o += (f"| {n}{' (winner)' if n == w else ''} | {s['macro_accuracy']:.1%} ({s['macro_accuracy_low']:.0%}–{s['macro_accuracy_high']:.0%}) | {s['macro_accuracy_within_group']:.1%} ({s['within_low']:.0%}–{s['within_high']:.0%}) | "
              f"{s['accuracy']:.0%} | {s['macro_f1']:.2f} | {s['auroc']:.2f} | {s['log_loss']:.3f} |\n")
    return o


group = {a: g for g, ks in SETS.items() for a in (ACTIVITIES[k] for k in ks) if not (a == 'Drumming' and g == 'Robot')}
moves = '| Move | Group | Development | Locked test |\n|---|---|---|---|\n' + ''.join(
    f"| {a} | {'Robot and rhythm' if a == 'Drumming' else group[a]} | {D[w]['by_activity_within_group'][a]:.0%} | {L[w]['by_activity_within_group'].get(a, float('nan')):.0%} |\n" for a in ACTIVITIES)
checks = '| Check on the development children | Children | Clips | Macro accuracy, all moves | Within the group (95% interval) |\n|---|---|---|---|---|\n' + ''.join(
    f"| {n} | {v['children']} | {v['clips']} | {v['macro_accuracy']:.0%} | {v['macro_accuracy_within_group']:.0%} ({v['within_low']:.0%}–{v['within_high']:.0%}) |\n" for n, v in C.items())
leak = next(v for k, v in C.items() if k.startswith('Clips split at random'))
tie = ('It also scored highest in development.' if r['highest'] == w else
       f"{r['highest']} scored highest in development ({D[r['highest']]['macro_accuracy']:.1%}), but the gap to the simpler {w.lower()} has a 95% interval of {rg(r['gap_to_best'][w])}, which includes 0.")
weak = sorted(ACTIVITIES, key=lambda a: L[w]['by_activity_within_group'].get(a, 1))[:2]
hit = L[w]['macro_accuracy_within_group']
open(out / 'report.md', 'w').write(f"""# Movement, second round: which named move is being done? Results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

{w} wins. On {sp['locked_test']['children']} new children it names the move correctly with a macro accuracy of **{L[w]['macro_accuracy']:.0%} over all 11 moves and {hit:.0%} when it chooses among the moves of the clip's own group** (development: {D[w]['macro_accuracy']:.0%} and {D[w]['macro_accuracy_within_group']:.0%}). {'That meets the 90% target.' if hit >= .9 else 'That is above the 80% minimum and under the 90% target.' if hit >= .8 else 'That is under the 80% minimum.'} The first round, on other data, reached 69% for three therapy activities.

**The deeper models did better still on the new children.** The GRU network reaches {L['GRU network']['macro_accuracy']:.0%} and the small transformer {L['Small transformer']['macro_accuracy']:.0%}, and the small transformer's lead over logistic regression there is larger than chance (its interval excludes 0; the GRU's just touches it). Logistic regression is the winner only because the rule set in advance prefers the simplest model when development cannot separate them, and 24 development children could not. The small transformer was highest in development ({D['Small transformer']['macro_accuracy']:.1%}) and is the one I recommend carrying forward.

The within-group score is the honest one for the app: the app knows which game is on, so the model only has to tell that game's moves apart. The weakest moves on the new children are {weak[0].lower()} ({L[w]['by_activity_within_group'][weak[0]]:.0%}) and {weak[1].lower()} ({L[w]['by_activity_within_group'][weak[1]]:.0%}).

## Data

[MMASD](https://github.com/Li-Jicheng/MMASD-A-Multimodal-Dataset-for-Autism-Intervention-Analysis) (Li and others, 2023): 1,693 clips of 32 autistic children aged 5 to 12 in play therapy, as 3D body points (24 per person) that the authors made from video. Three clips had nobody who could be followed for long enough, which leaves 1,690. The paper describes 1,315 clips. We do not know why the shared files hold more.

| | Children | Clips | People followed |
|---|---|---|---|
| Development | {sp['development']['children']} | {sp['development']['clips']:,} | {sp['development']['people_followed']:,} |
| Locked test | {sp['locked_test']['children']} | {sp['locked_test']['clips']:,} | {sp['locked_test']['people_followed']:,} |

Three groups of children did three sets of moves: robot (arm swing, body swing, chest expansion, squat, drumming), rhythm (drumming, maracas forward shaking, maracas shaking, sing and clap) and yoga (frog, tree, twist). Each clip shows the child with one or more therapists, and the files do not say who is who, so a clip's answer is the average over the people in it.

## Development scores

5-fold cross-validation split by child, 3 repeats. Macro accuracy is the average over the moves of the share of clips named correctly. Guessing gives 9% over all moves and about 26% within a group.

{table('development')}
## Locked test scores

{sp['locked_test']['children']} new children (3 robot, 3 rhythm, 2 yoga), scored once.

{table('locked_test')}
## The winner, move by move (within the group)

{moves}
## Figures

![Macro accuracy of every model](figures/1_macro_accuracy_all_models.png)
![Confusion matrices of the winner](figures/2_confusion_matrices_winner.png)
![Each move](figures/3_each_move.png)
![ROC curves of the winner](figures/4_roc_curves_winner.png)
![Checks](figures/5_checks.png)

## Checks

{checks}
- **Clips marked y, n or i.** Each clip's file name ends in one of these letters. The data page does not say what they mean, so they are reported as they are.
- **Winner.** {tie}
- **New children.** On the locked test, the winner minus each other model (all 11 moves): {', '.join(f'{n[0].lower() + n[1:] if not n.startswith("GRU") else n} {rg(v)}' for n, v in r['locked_winner_minus'].items() if n != w and n in r['models'][:-1])}.
- **Random split.** When clips are split at random, so that the same children are in training and test, the same model scores {leak['macro_accuracy']:.0%} ({leak['macro_accuracy_within_group']:.0%} within the group) against {D[w]['macro_accuracy']:.0%} ({D[w]['macro_accuracy_within_group']:.0%}) with children kept apart. Published work on this data uses both kinds of split. [One study](https://www.preprints.org/frontend/manuscript/e77cfe8b75c37c00f9d47ffd89d5acef/download_pub) that tried both, on 2D points and ten moves, reports 95% at random and 90% with sessions kept apart.
- **Clip length and number of people alone** (the floor) score {D['Clip length and number of people only']['macro_accuracy']:.0%} over all moves and {D['Clip length and number of people only']['macro_accuracy_within_group']:.0%} within the group, so the models are not just reading the setting.
- **Better than luck.** With answers shuffled within each child, {S['runs']} runs averaged {S['mean']:.0%} and reached {S['max']:.0%} at most (p = {S['p']:.2f}, the smallest possible with {S['runs']} runs). That is far above the 9% of pure guessing because the three groups look different, so a model can still tell which group's moves to guess from; it matches guessing within a group.

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | No. The app uses the camera only as a mirror and saves no body points. |
| Could it? | Yes, with a public body-tracking tool that runs in the browser, so no video leaves the device. The model must then be tested again, because those body points differ from the ones in this data. |
| What could it safely show? | In Copy Cat: "that looked like the move" as encouragement, with the therapist's own mark kept as the record. |
| What must it not show? | An autism score, or a judgement of how well a child moves. Nobody marked quality in this data. |
| Licence limit? | Not stated on the download page; the paper is CC BY-NC-SA. Research and a paper are fine; ask the authors before product use. |

## Limits

- The model names the move. It does not know whether the child, or only the therapist beside the child, did it. A copy check needs the child alone in view.
- All children are autistic, 27 of 32 are boys, and each group was filmed in its own setting.
- 8 locked children (2 of them in the yoga group), so the intervals are wide. Frog pose fell to 58% on them after 99% in development.
- Averaging over everyone in the clip matters: with only the person seen longest the score falls to 74%. Therapists doing the move beside the child help the model.
- The moves of this study are not the moves of Copy Cat. The method carries over; the trained model does not.
- Each network used one fixed setting, chosen in advance.

## Files

- `tables/`: all metrics, metrics by move, confusion matrices, ROC points, predictions per clip, checks, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- `model/`: the fitted models and how to use the winner
""")
print('report written')
