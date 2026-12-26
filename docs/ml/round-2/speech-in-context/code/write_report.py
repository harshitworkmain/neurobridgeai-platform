"""report.md for the second speech round (run after report.py)."""
import json
import sys
from pathlib import Path

import pandas as pd

out = Path(sys.argv[1]); r = json.load(open(out / 'tables' / 'results.json')); S = pd.read_csv(out / 'tables' / 'by_sound_locked_test.csv')
w, old, D, L, C, P = r['winner'], r['models'][0], r['development'], r['locked_test'], r['checks'], r['shuffled_labels']
rg = lambda v: f"{v[0]:.2f} to {v[1]:.2f}".replace('-', '−')
short = lambda n: n.replace(' (each sound alone)', '')


def table(part, g):
    o = '| Model | Macro accuracy (95% interval) | AUROC | Macro F1 | Log loss | Wrong sounds found | Right sounds cleared | Flags that are right |\n|---|---|---|---|---|---|---|---|\n'
    for n in r['models']:
        s = r[part][n][g]
        o += (f"| {short(n)}{' (winner)' if n == w else ''} | {s['macro_accuracy']:.1%} ({s['macro_accuracy_low']:.0%}–{s['macro_accuracy_high']:.0%}) | {s['auroc']:.2f} | {s['macro_f1']:.2f} | {s['log_loss']:.3f} | "
              f"{s['recall_yes']:.0%} | {s['recall_no']:.0%} | {s['precision_yes']:.0%} |\n")
    return o


KL, KO = C[f'Children with their own cut-off, {w} (locked)'], C[f'Children with their own cut-off, {old} (locked)']
la, lc, oa, oc = L[w]['all'], L[w]['children'], L[old]['all'], L[old]['children']
checks = '| Group | Speakers | Wrong sounds | Macro accuracy (95% interval) | AUROC |\n|---|---|---|---|---|\n' + ''.join(
    f"| {n} | {v['speakers']} | {v['yes']} | {v['macro_accuracy']:.0%} ({v['macro_accuracy_low']:.0%}–{v['macro_accuracy_high']:.0%}) | {v['auroc']:.2f} |\n" for n, v in C.items())
checks = checks.replace(' (each sound alone)', '')
word, wordc = C['Gradient boosting that sees only the word (development)'], C['The same, children only (development)']
tie = ('It also scored highest in development.' if r['highest'] == w else
       f"{short(r['highest'])} scored highest in development ({D[r['highest']]['all']['macro_accuracy']:.1%}), but the gap to the simpler {short(w).lower()} has a 95% interval of {rg(r['gap_to_best'][w])}, which includes 0.")
verdict = 'meets the 90% target' if la['macro_accuracy'] >= .9 else 'is above the 80% minimum and just under the 90% target' if la['macro_accuracy'] >= .8 else 'is under the 80% minimum'
open(out / 'report.md', 'w').write(f"""# Speech sounds, second round: models that hear the whole sentence. Results

26 December 2026. Plan written before training: [protocol.md](protocol.md).

## Result

{short(w)} wins. On 125 new speakers its macro accuracy is **{la['macro_accuracy']:.1%}** (95% interval {la['macro_accuracy_low']:.0%} to {la['macro_accuracy_high']:.0%}; round one: {oa['macro_accuracy']:.1%}) and its AUROC {la['auroc']:.2f} (round one: {oa['auroc']:.2f}). On the 64 new children it is **{lc['macro_accuracy']:.0%}** (round one: {oc['macro_accuracy']:.0%}). This {verdict}.

Children make more mistakes than adults, so a cut-off of their own suits them better. With the cut-off chosen from development children only, the winner reaches **{KL['macro_accuracy']:.0%} on the new children** ({KL['macro_accuracy_low']:.0%} to {KL['macro_accuracy_high']:.0%}); round one with the same treatment reaches {KO['macro_accuracy']:.0%}. Ages 10 to 15 stay the weak spot at {C['Children aged 10 to 15']['macro_accuracy']:.0%}.

What changed is what the model sees. In round one each sound was judged alone. Now the model also sees the neighbouring sounds, the rest of the word and sentence, and what the recogniser heard instead of the expected sound.

On the new speakers it finds {la['true_yes']:,.0f} of {la['yes']:,} wrong sounds ({la['recall_yes']:.0%}) and clears {la['recall_no']:.0%} of the right ones. Wrong sounds are rare (3 in 100), so {la['precision_yes']:.0%} of its flags are right. It is a good first listener for a therapist, not a judge.

## Data

[speechocean762](https://www.openslr.org/101/) (free for research and commercial use), the same as in round one: 5,000 English sentences by 250 Mandarin speakers, 94,445 sounds scored by five experts. Development: 125 speakers ({D[w]['all']['yes']:,} wrong sounds, {D[w]['children']['yes']} from children). Locked test: 125 other speakers ({la['yes']:,} wrong, {lc['yes']} from children). Each sound now has {r['measures_per_sound']} measures in the table models.

## Development scores, all speakers

5-fold cross-validation split by speaker, 3 repeats. Macro accuracy is the average of the share of wrong sounds found and the share of right sounds cleared. The cut-off never comes from the speakers being scored.

{table('development', 'all')}
## Locked test scores, all speakers

125 new speakers.

{table('locked_test', 'all')}
## Locked test scores, children under 16 only

{table('locked_test', 'children')}
## Figures

![Macro accuracy of every model](figures/1_macro_accuracy_all_models.png)
![ROC curves](figures/2_roc_curves.png)
![Confusion matrices of the winner](figures/3_confusion_matrices_winner.png)
![Winner: precision and recall, calibration, not-sure trade-off](figures/4_winner_detail.png)
![Each sound, round one against round two](figures/5_each_sound_round_one_and_two.png)

## Checks with the winner

On the locked speakers unless the row says development.

{checks}
- **Winner.** {tie}
- **New speakers.** On the locked test, the winner minus each other model: {', '.join(f'{short(n).lower()} {rg(v)}' for n, v in r['locked_winner_minus'].items() if n != w and n in r['models'][:-1])}.
- **One word at a time.** The app records single words as well as sentences. A model that sees only the word reaches {word['macro_accuracy']:.1%} in development ({wordc['macro_accuracy']:.0%} for children), against {D['Gradient boosting']['all']['macro_accuracy']:.1%} for the same model with the whole sentence. So single words lose almost nothing.
- **By sound.** Weakest on the locked test: {', '.join(f"{x.sound} ({x.round_two:.0%})" for x in S.tail(3).itertuples())}. Best: {', '.join(f"{x.sound} ({x.round_two:.0%})" for x in S.head(3).itertuples())}.
- **Better than luck.** With answers shuffled among the same sound, {P['runs']} runs of the winner averaged {P['mean']:.0%} and reached {P['max']:.0%} at most (p = {P['p']:.2f}, the smallest possible with {P['runs']} runs).

## Use in the platform

| Question | Answer |
|---|---|
| Does the app collect the inputs? | Yes. The speech page records known words and sentences, and it knows which words were asked for. |
| What is missing? | The recogniser must run on a server (about 1.2 GB), and the app needs the list of sounds for each word. English only. |
| What could it safely show? | To the therapist: the sounds to listen to first, in order of doubt. To the child: nothing about a sound being wrong yet. |
| What must it not show? | A speech disorder score or label. |
| Licence limit? | None from the data. The recogniser is Apache 2.0. |

## Limits

- **Second use of the locked speakers.** Round one scored its models on them once. No round-two choice was made from them, but this is weaker evidence than a fresh test.
- The children's own cut-off was not in the plan. It was added after the development scores showed children well below adults, and before the locked children were scored with it.
- The speakers are Mandarin speakers reading English, not children with a speech sound disorder. Their mistakes come from a second language.
- The experts marked sounds while hearing the whole sentence. Part of the gain from context may be the model learning how experts mark, for example that mistakes come in groups.
- The large speech models were used as they are, not fine-tuned.
- Chances from the model are not well calibrated on new speakers; use the order of doubt, not the number.

## Files

- `tables/`: all metrics (all speakers and children), confusion matrices, ROC points, predictions per sound, by sound, checks, "not sure" trade-off, results.json
- `figures/`: each figure as png (300 dpi) and pdf
- `code/`: scripts and package versions
- `model/`: the fitted models and how to use the winner
""")
print('report written')
