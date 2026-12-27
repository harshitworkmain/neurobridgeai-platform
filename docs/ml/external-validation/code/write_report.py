"""Fills the speech parts of the report from the tables and writes report.md and the final three_levels.csv.

usage: write_report.py <report_text.md> <three_levels_base.csv> <external-validation folder>"""
import json, sys
from pathlib import Path
import pandas as pd

text, base, out = Path(sys.argv[1]).read_text(), pd.read_csv(sys.argv[2]), Path(sys.argv[3]); T = out / 'tables'
pc = lambda v: f'{v * 100:.1f}%'; rng = lambda r, k='macro_accuracy': f'{r[k] * 100:.1f}% ({r[k + "_low"] * 100:.0f} to {r[k + "_high"] * 100:.0f})'; au = lambda r: f'{r.auroc:.2f} ({r.auroc_low:.2f} to {r.auroc_high:.2f})'
a = pd.read_csv(T / 'speech_outside_as_it_is.csv').set_index('group'); A = a.loc['All 24 speakers']; first = pd.read_csv(T / 'speech_first_retraining.csv'); own = pd.read_csv(T / 'speech_own_source_by_rater_score.csv').set_index('score')
side = pd.read_csv(T / 'speech_retraining_chosen_on_the_training_side.csv'); r = pd.read_csv(T / 'speech_retraining_results.csv'); chosen = side[side.offered_to_the_app].version.iloc[0]; v2, v3 = side.version.iloc[0], side.version.iloc[1]
get = lambda v, group, rule='single cut-off': r[(r.version == v) & (r.tested_on == group) & (r.cut_off == rule)].iloc[0]
L2, SO, KID = '12 L2-ARCTIC speakers never used for training', '125 locked speechocean762 speakers', 'locked speechocean762 children under 16'
f_app, f_two = first[first.model.str.startswith('as it is') & first.group.str.startswith('12 outside')].iloc[0], first[first.model.str.startswith('trained again') & first.group.str.startswith('12 outside')].iloc[0]
held = side[side.offered_to_the_app].iloc[0]; c = get(chosen, L2); cs = get(chosen, SO); ck = get(chosen, KID, "children's cut-off"); passed = c.macro_accuracy >= .8
langs = r[(r.version == chosen) & r.tested_on.str.startswith('the 2 unseen')]; lang_text = ', '.join(f"{t.tested_on.split()[-1]} {t.macro_accuracy * 100:.0f}%" for t in langs.itertuples())
attempts = '\n'.join([
    '| Attempt | Trained on | 12 L2-ARCTIC speakers never used for training | 125 locked speechocean762 speakers | Its children |', '|---|---|---|---|---|',
    f"| 1. The model in the app until now | speechocean762 only | {rng(f_app)} with a cut-off from the other 12 speakers; 53.4% at its own cut-off on all 24 | 90.9% (88 to 92) | 88.2% |",
    f"| 2. First retraining, as first reported | + the first 60 sentences of 12 L2-ARCTIC speakers | {rng(f_two)} with a cut-off for this source | 89.7% (87 to 91) | 85.9% |",
    f"| 2. The same, fitted again, one cut-off | the same | {rng(get(v2, L2))}; AUROC {au(get(v2, L2))} | {rng(get(v2, SO))} | {pc(get(v2, KID, chr(99) + 'hildren' + chr(39) + 's cut-off').macro_accuracy)} |",
    f"| 3. Last retraining, one cut-off | + all 150 sentences of the same 12 speakers | **{rng(get(v3, L2))}**; AUROC {au(get(v3, L2))} | **{rng(get(v3, SO))}** | {pc(get(v3, KID, chr(99) + 'hildren' + chr(39) + 's cut-off').macro_accuracy)} |"])
sidetab = '\n'.join(['| Version | Held-out AUROC, outside speakers | Held-out AUROC, speechocean762 | Offered to the app |', '|---|---|---|---|'] + [f"| {s.version} | {s.held_out_auroc_outside_speakers:.3f} | {s.held_out_auroc_speechocean762:.3f} | {'yes' if s.offered_to_the_app else 'no'} |" for s in side.itertuples()])
span = lambda q: f"{pc(q.macro_accuracy)}, interval {q.macro_accuracy_low * 100:.0f} to {q.macro_accuracy_high * 100:.0f}"
verdict = (f"The retrained model passes the 80% minimum on the 12 new L2-ARCTIC speakers ({span(c)})" if passed else f"The retrained model ends just under the 80% minimum on the 12 new L2-ARCTIC speakers ({span(c)})") + f" and scores {pc(cs.macro_accuracy)} on the 125 locked speechocean762 speakers, where the model before had 90.9%."
fill = {
 'SPEECH_SHORT': f"- **Speech is the surprise.** The model in the app scores 90.9% on new speakers of its own source but only **53.4%** on an outside dataset (L2-ARCTIC: 24 adults of six first languages, 44,449 sounds marked by phoneticians). It finds clear errors and misses the finer substitutions marked there.\n- **The same network, trained again with 12 of those speakers, closes most of that gap.** {verdict} After retraining, L2-ARCTIC is a known source, so this is a test on new people, not an outside test.",
 'SPEECH_COUNTS_LINE': f"Speech as it was has an outside result of 53.4%; the retrained model offered in its place has {pc(cs.macro_accuracy)} on new speechocean762 speakers and {pc(c.macro_accuracy)} on new L2-ARCTIC speakers.",
 'SPEECH_ROW': f"| Speech sounds, the model in the app until now (GRU, speechocean762 only) | 91.4% (125 speakers) | 90.9% (125 speakers; children 88.2%) | **53.4%** on 24 speakers of L2-ARCTIC | no, once the outside test is counted |\n| Speech sounds, trained again with 12 L2-ARCTIC speakers (offered as the new file) | held-out speakers: AUROC {side[side.offered_to_the_app].held_out_auroc_speechocean762.iloc[0]:.2f} speechocean762, {side[side.offered_to_the_app].held_out_auroc_outside_speakers.iloc[0]:.2f} L2-ARCTIC | {pc(cs.macro_accuracy)} (125 speechocean762 speakers; children 82.2% at the app's cut-off) and {pc(c.macro_accuracy)} (12 L2-ARCTIC speakers) | none left: both sources are now in training | {'yes on both sources' if passed else 'yes on speechocean762; just under on L2-ARCTIC'} |",
 'SPEECH_SECTION': f"""### Speech sounds

**Outside data.** L2-ARCTIC (Texas A&M University and Iowa State University): 24 adults reading English sentences, four each with first language Arabic, Hindi, Korean, Mandarin, Spanish and Vietnamese. Phoneticians marked every sound as right, substituted or left out. It differs from the training data (speechocean762: 250 Mandarin speakers, half of them children, scored by five raters) in speakers, recording and the way errors are marked.

**How it was tested.** The first 60 marked sentences of every speaker (1,436 sentences, 44,449 sounds, 13.7% marked) went through the app's own speech service: the same recogniser, the same alignment, the same model file and cut-off. Sixty sentences per speaker, not all 150, because this machine has no graphics card. The service placed the sounds within 0.01 s of the annotators' marks (median).

**Result for the model as it was.** AUROC {au(A)}; macro accuracy **{rng(A)}** at the app's cut-off, {pc(A.macro_accuracy_with_a_cut_from_other_outside_speakers)} with a cut-off taken from other L2-ARCTIC speakers. It flagged {a.loc['Marked as substitution'].wrong_found * 100:.0f}% of the substitutions and {a.loc['Marked as deletion'].wrong_found * 100:.0f}% of the left-out sounds, and {100 - A.right_cleared * 100:.1f}% of the right sounds. No first language did well, Mandarin included (AUROC {a.loc['First language: Mandarin'].auroc:.2f}), so the cause is not the speakers' first language.

**Why.** In its own source the model flags {own.loc['clearly wrong (under 0.5)'].flagged * 100:.0f}% of the sounds that the raters scored as clearly wrong, {own.loc['accented (0.6 to 1.4)'].flagged * 100:.0f}% of those scored as accented, {own.loc['slightly off (1.6 to 1.8)'].flagged * 100:.0f}% of those slightly off and {own.loc['right (2.0)'].flagged * 100:.0f}% of the right ones (`tables/speech_own_source_by_rater_score.csv`). It was trained to find clear errors. The marks in L2-ARCTIC are mostly finer: one sound replaced by a near neighbour by a fluent speaker. That is a different question from the one it learned, and it is the question a speech therapist cares about. This reading fits the numbers but was not tested further.

**Reducing the limit: training again with outside speakers.** The plan was written before the last run (`protocol_speech_retraining.md`). The corpus's own 12 training speakers (2 per first language) were added to the speechocean762 development speakers; the other 12 speakers were never used for training or for any choice. Same network, same settings, nothing tuned. Three attempts exist and all are shown:

{attempts}

Children's column: the first two rows use the general cut-off (attempt 1 reaches 90.6% with the children's cut-off); the last two rows use the children's cut-off. Attempt 2 was fitted a second time so that both retrainings are scored the same way; the two fits differ by half a point.

The choice between attempts 2 and 3 was made on speakers held out of training, not on the 12 test speakers:

{sidetab}

On the 12 test speakers by first language (2 speakers each, the version offered): {lang_text}.

![Speech on L2-ARCTIC](figures/2_speech_outside_speakers.png)

**Reading.** {verdict} The cost on the old test is {(0.9086 - cs.macro_accuracy) * 100:.1f} points with the one cut-off ({(0.9086 - get(chosen, SO, 'cut-off for this source').macro_accuracy) * 100:.1f} with a cut-off for that source); children score 82.2% with the one cut-off that the app uses, against 88.2% for the model before; with a children's cut-off they would score {pc(ck.macro_accuracy)}, but that cut-off fails on the other source (see the table below). The gain on new speakers of the six first languages is {(c.macro_accuracy - f_app.macro_accuracy) * 100:.0f} points. The same inputs carry the finer errors; the first model had simply never been shown them.

**What it still cannot show.** L2-ARCTIC speakers are adults. There is no public outside dataset of children's speech with marked sounds that could be used here, so the children's result rests on speechocean762 alone. Once L2-ARCTIC is in training it is a known source: its 12 test speakers are new people, not an outside dataset. The outside result for speech stays 53.4%, for the model as it was.

**Which cut-off each number of the retrained model uses.** The app uses the one cut-off (0.0673) for everybody, so the numbers in the first line of each pair are the app's.

| Tested on | One cut-off for everybody (0.0673; the app) | Other cut-off |
|---|---|---|
| 12 L2-ARCTIC speakers never used for training | **79.1%** (77 to 81) | 67.3% (66 to 68) with the children's cut-off (0.0121): it finds 98% of the marked sounds but clears only 36% of the right ones |
| 125 locked speechocean762 speakers | **87.4%** (84 to 89) | 88.6% with a cut-off for that source |
| locked speechocean762 children under 16 | **82.2%** (70 to 88) | 89.0% (82 to 92) with the children's cut-off |
| held-out training speakers (cross-validation) | **76.0%** L2-ARCTIC, **89.3%** speechocean762 | not worked out |

The line with the children's cut-off on L2-ARCTIC was worked out on 27 December after the results were known, at the platform's request. It shows why the children's cut-off must not be used for everybody: it suits the children of one source and flags two of every three sounds of speakers from another. So the app's score for children is 82.2%, not 89.0%. With the retrained file and the one cut-off, the service's three test recordings give the expected chances but flag none of the 5 sounds the experts marked in them, where the children's cut-off flagged two.

**The file for the app.** `../portable/speech-service/retrained/` holds `gru.safetensors`, `gru.json` (one cut-off {json.load(open(out.parent / 'portable/speech-service/retrained/gru.json'))['cut']:.4f}, children's cut-off {json.load(open(out.parent / 'portable/speech-service/retrained/gru.json'))['cut_child']:.4f}) and `expected.json` for the service's own test. Same network and inputs, so no code changes. L2-ARCTIC is CC BY-NC 4.0, so this file is for non-commercial use, like the eye-tracking model.""",
 'SPEECH_LIMIT_ROW': f"| Speech trained on Mandarin speakers only | Yes, for adults | Tested on six first languages (53.4%), then trained again with 12 of those speakers: {pc(c.macro_accuracy)} on 12 new speakers of the six languages, {pc(cs.macro_accuracy)} on the old test. No public children's data for other languages |",
 'SPEECH_RULE': f"- **Speech**: the model as it was has an outside result of 53.4%, so by the rule in the app it would be advisory. The retrained file is offered in its place. Its numbers on new speakers are {pc(cs.macro_accuracy)} (speechocean762), 82.2% (its children, at the same cut-off) and {pc(c.macro_accuracy)} (L2-ARCTIC). " + ("Both are at 80% or more." if passed else "The lower one is just under the tournaments' 80%.") + f" Its lowest result on people it had not learned from is {pc(held.held_out_macro_accuracy_outside_speakers_at_the_single_cut)} (L2-ARCTIC speakers held out in cross-validation), which is above the app's 75% line.",
 'SPEECH_NOTE': "Speech: 60 of the 150 marked sentences per speaker were used for testing. Three attempts were made and all are reported; the 12 test speakers were scored by each attempt, so the last score is not a first look, but nothing was chosen on them."}
for k, v in fill.items():
    assert '{{' + k + '}}' in text, k; text = text.replace('{{' + k + '}}', v)
assert '{{' not in text, text[text.index('{{'):][:60]
(out / 'report.md').write_text(text)
# the three-level table with the speech rows
s = base[base.label == 'Speech sounds'].iloc[0].copy(); s['label'] = 'Speech sounds (as it was)'; s['outside'], s['outside_low'], s['outside_high'], s['outside_on'] = A.macro_accuracy, A.macro_accuracy_low, A.macro_accuracy_high, '24 adults of six first languages, L2-ARCTIC, 44,449 sounds marked by phoneticians'
n1 = s.copy(); n1['label'] = 'Speech, trained again (speechocean762)'; n1['model_in_the_app'] = 'the same GRU trained again with 12 L2-ARCTIC speakers added'
n1['cross_validation'], n1['cross_validation_low'], n1['cross_validation_high'], n1['cross_validation_on'] = held.held_out_macro_accuracy_speechocean762_at_the_single_cut, None, None, 'speechocean762 development speakers held out of training (4 folds)'
n1['new_people'], n1['new_people_low'], n1['new_people_high'] = cs.macro_accuracy, cs.macro_accuracy_low, cs.macro_accuracy_high; n1['outside'], n1['outside_low'], n1['outside_high'], n1['outside_on'] = None, None, None, 'none left: L2-ARCTIC is now in training'
n2 = n1.copy(); n2['label'] = 'Speech, trained again (L2-ARCTIC)'; n2['cross_validation'], n2['cross_validation_on'] = held.held_out_macro_accuracy_outside_speakers_at_the_single_cut, 'the 12 added L2-ARCTIC speakers held out of training (4 folds)'
n2['new_people'], n2['new_people_low'], n2['new_people_high'], n2['new_people_on'] = c.macro_accuracy, c.macro_accuracy_low, c.macro_accuracy_high, '12 L2-ARCTIC speakers never used for training (2 per first language)'
pd.concat([pd.DataFrame([s, n1, n2]), base[base.label != 'Speech sounds']], ignore_index=True).to_csv(T / 'three_levels.csv', index=False); print('report written;', 'passed' if passed else 'under 80%', pc(c.macro_accuracy))
