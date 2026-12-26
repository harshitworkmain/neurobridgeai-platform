"""Writes report.md for the webcam gaze tournament from the results.

usage: write_report.py <run folder> <output folder>"""
import json, sys
from pathlib import Path

import pandas as pd

from tournament import FLOOR, SIMPLEST_FIRST

run, out = Path(sys.argv[1]), Path(sys.argv[2]); r = json.load(open(run / 'results.json')); w = r['winner']; per = pd.read_csv(out / 'tables' / 'per_person.csv')
pc = lambda v: f'{100 * v:.0f}%'; p1 = lambda v: f'{100 * v:.1f}%'
D, L, C = r['development'], r['locked_test'], r['checks']; dw, lw, dm, lm = D[w]['webgazer'], L[w]['webgazer'], D[w]['mpiifacegaze'], L[w]['mpiifacegaze']
rng = lambda s: f"{pc(s['macro_accuracy_low'])} to {pc(s['macro_accuracy_high'])}"
lp = per[(per.part == 'locked_test') & (per.dataset == 'webgazer')].sort_values('accuracy'); dp = per[(per.part == 'development') & (per.dataset == 'webgazer')]
rows = '\n'.join(f"| {n}{' **(winner)**' if n == w else ''} | {p1(D[n]['webgazer']['macro_accuracy'])} ({rng(D[n]['webgazer'])}) | {p1(L[n]['webgazer']['macro_accuracy'])} ({rng(L[n]['webgazer'])}) | {D[n]['webgazer']['macro_f1']:.2f} / {L[n]['webgazer']['macro_f1']:.2f} | "
                 f"{D[n]['webgazer']['auroc']:.2f} / {L[n]['webgazer']['auroc']:.2f} | {D[n]['webgazer']['log_loss']:.2f} / {L[n]['webgazer']['log_loss']:.2f} | {D[n]['webgazer']['error_cm']:.1f} / {L[n]['webgazer']['error_cm']:.1f} | "
                 f"{pc(D[n]['mpiifacegaze']['macro_accuracy'])} / {pc(L[n]['mpiifacegaze']['macro_accuracy'])} |" for n in SIMPLEST_FIRST + [FLOOR])
def partial_shuffle():
    """The shuffled-label test was paused before its three runs ended: report the runs that did end, from the log."""
    v = [float(l.split()[2]) for l in open(run / 'log.txt') if l.startswith('shuffled ')]
    if not v: return 'The shuffled-label test was paused on 26 December before its first run ended; it has to be run again.'
    return (f"With the screen targets shuffled among each person's looks before training, the winner scores {' and '.join(pc(x) for x in v)} ({len(v)} of 3 planned runs; the test was paused on 26 December and the other runs are still to do). "
            f"The real score is {pc(dw['macro_accuracy'])} and chance is 11%. Shuffled labels probably stay above chance because the personal calibration still uses the true dots; that was not tested separately.")

ck = lambda k: C[k]['macro_accuracy']
nc = json.load(open(run / 'shuffled_without_calibration.json')) if (run / 'shuffled_without_calibration.json').exists() else {}
sh = r.get('shuffled'); shuffled = (f"With the screen targets shuffled among each person's looks before training, the winner scores {pc(sh['mean'])} on average over {sh['runs']} runs (highest {pc(sh['max'])}); chance is 11%. "
                                    f"Only {sh['runs']} runs were made because each needs five trainings of the network, so the smallest p-value this test can give is {sh['p']:.2f}. "
                                    f"The shuffled runs stay above chance because the personal calibration still uses the true dots: scored without calibration, runs 2 and 3 give {pc(nc['run 2, calibration False'])} and {pc(nc['run 3, calibration False'])}. "
                                    f"The test was paused after run 1 and finished by `code/resume_shuffle.py`, which uses the shuffles the tournament would have used." if sh else partial_shuffle())
pr = pd.read_csv(out / 'tables' / 'predictions_webgazer_looks.csv'); cc = [c for c in pr.columns if c.startswith('chance ')]; pr['top'] = pr[cc].max(axis=1); pr['ok'] = pr.zone == pr.called
pd_, pl_ = pr[pr.part == 'development'], pr[pr.part == 'locked_test']
cut = next(t for t in sorted(pd_.top.unique()) if pd_[pd_.top >= t].ok.mean() >= 0.90); da, la = pd_[pd_.top >= cut], pl_[pl_.top >= cut]
not_sure = (f"- **Letting the model say \"not sure\".** The lowest cut-off on the model's own chance at which the answered development looks are 90% right is {cut:.2f}; it answers {pc(len(da) / len(pd_))} of development looks. "
            f"On the locked people the same cut-off answers {pc(len(la) / len(pl_))} of the looks and {pc(la.ok.mean())} of those are right (macro accuracy {pc(la.groupby('zone').ok.mean().mean())}). "
            f"This check was added after the locked scores were seen, so it is a description, not a planned result. Figure 5 shows the whole trade-off.")
text = f"""# Eye tracking with an ordinary webcam (third round): report

26 December 2026. Plan: `protocol.md` (written before any frame was processed; choices the plan left open were added before any model was trained).

## Result in short

- **Winner: {w.lower()}** (a small network trained here on the two eye pictures, with head position added).
- **Development (33 new-to-the-model people, cross-validated): {p1(dw['macro_accuracy'])} macro accuracy** over 9 screen zones ({rng(dw)}).
- **Locked test (11 people, scored once): {p1(lw['macro_accuracy'])}** ({rng(lw)}), macro F1 {lw['macro_f1']:.2f}, AUROC {lw['auroc']:.2f}, log loss {lw['log_loss']:.2f}. **This is under the 80% minimum.** With only 11 people the interval is wide and includes both 60% and 89%.
- The locked people split in two: 9 of 11 are between {pc(lp.accuracy.iloc[2])} and 100% (median person {pc(lp.accuracy.median())}); two are at {pc(lp.accuracy.iloc[0])} and {pc(lp.accuracy.iloc[1])}, both on laptops with glasses.
- Coarser questions do better on the locked people: **left, middle or right: {pc(lw['columns_only'])}**; top, middle or bottom: {pc(lw['rows_only'])}.
- Average distance between the model's point and the true point: {lw['error_cm']:.1f} cm on the screen ({lw['error_degrees']:.1f} degrees). A laboratory eye tracker reaches about 0.5 degrees.
- **It does not replace the eye tracker of round one's dyslexia model.** That model needs to know which word the eye rests on. This one can say which third of the screen a person looks at.

## What was asked

Pranay asked for a model that lets a normal phone or webcam camera do the eye tracker's work, trained from public data with the same tournament approach and goal (90% macro accuracy, 80% minimum). A gaze model gives a point, so the goal was fixed in advance as: name which of 9 screen zones (3 by 3) is looked at, on people the model never saw, after a 9-dot click calibration, judged on one-second looks.

## Data

| | WebGazer (Brown University, 2018) | MPIIFaceGaze (Max Planck Institute, 2017) |
|---|---|---|
| People | 51 adults (38 development, 13 locked); 44 have the final dot test (33 / 11) | 15 adults (11 development, 4 locked) |
| Camera | webcam, 640 by 480, laptop (27 people) or desktop screen (24) | laptop webcam, daily use over weeks |
| Used | first dot test (clicks on 9 dots: calibration) and final dot test 20 to 30 minutes later (each dot 3 seconds: test) | every photo; 27 random photos per person calibrate, the rest test |
| Frames | 16,203 | 37,373 (222 with a target outside the screen left out) |
| Licence | released with the ETRA 2018 paper for research use (see the dataset page) | CC BY-NC-SA 4.0 (non-commercial) |

In 72 of 53,798 frames no face was found. GazeCapture (1,474 people on phones and tablets) was not used because it needs a signed registration. So there are **no phones, no tablets and no children** in this tournament.

## How it was scored

- Face and iris points come from the public MediaPipe face model, which runs in a browser. The eye pictures are cut out around the eye corners (64 by 32 pixels, grey).
- Every model gives a screen point in cm. A personal correction (shift, stretch, slant) is fitted on the calibration frames only. The corrected points of one second are joined by their median and turned into a zone.
- **Main score: macro accuracy over the 9 zones on the WebGazer final dot test.** MPIIFaceGaze is the harder side test: single photos, targets anywhere, many of them next to a zone border.
- Development: 5-fold cross-validation over people. Locked people: every model fitted once on all development people and scored once.
- Winner: the simplest model whose gap to the highest development score has a 95% interval that includes 0.

## All models

Macro accuracy with 95% interval (bootstrap over people); the other columns are development / locked test.

| Model | WebGazer, development | WebGazer, locked test | Macro F1 | AUROC | Log loss | Error in cm | MPIIFaceGaze macro accuracy |
|---|---|---|---|---|---|---|---|
{rows}

- The highest development score is the blend ({p1(D['Blend of two']['webgazer']['macro_accuracy'])}; {r['blend_of'][0].lower()} averaged with {r['blend_of'][1].lower()}). Its gap to the eye network alone ({r['gap_to_best'][w][0]:+.3f} to {r['gap_to_best'][w][1]:+.3f}) includes 0, so the simpler eye network wins. On the locked people the two are level ({p1(L['Blend of two']['webgazer']['macro_accuracy'])} and {p1(lw['macro_accuracy'])}).
- **Every model dropped from development to the locked people**, by 3 to 17 points. The locked group happens to hold more of the hard cases (6 of 11 wear glasses, against 11 of 33 in development), and 11 people is a small test.
- Head and face position alone give {pc(D[FLOOR]['webgazer']['macro_accuracy'])}: people do not simply turn their heads, the eyes carry the answer.
- Features of a general pretrained image network (MobileNetV3) are poor at this ({pc(D['Ridge on image-network features']['webgazer']['macro_accuracy'])}); a small network trained on the eyes is far better.
- {shuffled}
{not_sure}

## Checks (winner, development people)

| Check | Macro accuracy |
|---|---|
| No calibration at all | {pc(ck('WebGazer, no calibration'))} |
| Calibration with one click on 5 dots | {pc(ck('WebGazer, calibration: the first click on 5 dots'))} |
| Calibration with one click on each of the 9 dots | {pc(ck('WebGazer, calibration: the first click on each dot'))} |
| Calibration with all clicks (main score) | {pc(dw['macro_accuracy'])} |
| Single frames instead of one-second looks | {pc(ck('WebGazer, single frames'))} |
| Scored by the nearest dot instead of thirds of the window | {pc(ck('WebGazer, scored by the nearest dot'))} |
| No glasses or contact lenses (17 people) | {pc(ck('WebGazer, normal'))} |
| Glasses (11 people) | {pc(ck('WebGazer, glasses'))} |
| Contact lenses (5 people) | {pc(ck('WebGazer, contacts'))} |
| Desktop screen with a webcam on top (19 people) | {pc(ck('WebGazer, pc'))} |
| Laptop (14 people) | {pc(ck('WebGazer, laptop'))} |
| A model fitted only on the person's own calibration clicks (how the WebGazer library works) | {pc(ck("WebGazer, a model from the person's own clicks only"))} |
| Trained on MPIIFaceGaze only, tested on WebGazer people | {pc(ck('trained on MPIIFaceGaze only, tested on WebGazer'))} |
| Trained on WebGazer only, tested on MPIIFaceGaze people | {pc(ck('trained on WebGazer only, tested on MPIIFaceGaze'))} |
| MPIIFaceGaze photos, target under 1 cm from a zone border | {pc(ck('MPIIFaceGaze, target 0 to 1 cm from a zone border'))} |
| MPIIFaceGaze photos, target more than 3 cm from a zone border | {pc(ck('MPIIFaceGaze, target more than 3 cm from a zone border'))} |

What these say:

- **Calibration matters and is cheap.** One click on each of 9 dots is enough; without it the score falls by 13 points.
- **Glasses cost about 10 points** in development (92% against 82%), and the locked people show the same pattern.
- **The shared model is what makes it work.** A model built only from the person's own nine clicks is far worse ({pc(ck("WebGazer, a model from the person's own clicks only"))}).
- **It carries over from one study to another in one direction.** Trained only on MPIIFaceGaze photos it reaches {pc(ck('trained on MPIIFaceGaze only, tested on WebGazer'))} on WebGazer people it never saw, with other cameras and rooms. The other way round does not work ({pc(ck('trained on WebGazer only, tested on MPIIFaceGaze'))}): nine dots do not teach a model the whole screen.
- **Borders are the problem, not the model's aim.** On MPIIFaceGaze the average error is about 3 cm; zones on a laptop are about 10 by 6 cm, so targets near a border are often named as the neighbour. Away from borders the score is {pc(ck('MPIIFaceGaze, target more than 3 cm from a zone border'))}.

## What it can and cannot replace

| Job of a laboratory eye tracker | With this model |
|---|---|
| Which word the eye rests on, how long, how the eye jumps along a line (round one's dyslexia measures) | **No.** Needs about 0.5 degrees; this model is at 3.5 to 5.5 degrees. |
| Which of 9 pictures on the screen a person looks at | Partly: {pc(dw['macro_accuracy'])} in development, {pc(lw['macro_accuracy'])} on new people; worse with glasses. |
| Left, middle or right of the screen | {pc(dw['columns_only'])} in development, {pc(lw['columns_only'])} on new people. |
| Looking at the screen or away, head turned or not | Not tested here; MediaPipe gives head position directly. |

## For the platform

- **Does the app collect the inputs today?** No. It needs camera permission, the MediaPipe face model in the browser (the video never has to leave the device), a 9-dot click calibration at the start of a game, and the ONNX model in `model/` (0.4 MB, under 1 ms per frame; MediaPipe itself takes most of the time).
- **Files:** `model/eyes_cnn.onnx` (winner, for the browser), `model/winner.json` (inputs, calibration formula, zone rule, zone chances, three worked examples), `model/ridge_on_measures.json` (the simplest model as plain numbers), `code/extract.py` (how the eye pictures and head measures are made).
- **What it may show:** nothing to the child or parent as a judgement. At most, for research and with consent, which third of the screen was looked at during a game. No attention or reading label.
- **Licence:** MPIIFaceGaze is non-commercial, so the trained weights are for research and demo only.
- **Status:** experimental. Under the 80% minimum on new people.

## Limits

- All 66 people are adults sitting at a desk. Children move more and have smaller faces in the picture. **Nothing here shows the model works for children.**
- No phones or tablets. The camera is assumed at the top middle of the screen; the calibration absorbs other positions.
- The locked test has 11 people for the main score and 4 for MPIIFaceGaze. Two people out of 11 change the score by 10 points.
- The WebGazer dots sit at the edges and centre of the window, so that test is exactly the 9-zone task with targets far from the borders. Real pictures in a 3 by 3 grid fill their zones, and looks near a border will be named wrong more often (see the MPIIFaceGaze numbers).
- The first extraction had a fault (every WebGazer person got the last person's screen geometry). It was found before training and the targets were set again from each person's log; `prepare.py` shows it.
- The deep networks are small because training ran without a graphics card. A larger network and the registration-only GazeCapture data (2.4 million frames, phones and tablets) are the known way to do better; published models reach about 2 cm on phones with it.

## Files

- `protocol.md`: the plan. `report.md`: this report.
- `figures/` (png and pdf): 1 all models, 2 ROC curves, 3 confusion matrices, 4 where the looks landed, 5 calibration and "not sure", 6 checks.
- `tables/` (csv): all metrics, confusion matrices, ROC points, per person, checks, "not sure" trade-off, predictions, and `results.json`.
- `code/`: fetch_wg.py, extract.py, prepare.py, nets.py, tournament.py, resume_shuffle.py, save_models.py, report.py, write_report.py, requirements.txt.
- `model/`: the winner and the simplest model.
"""
open(out / 'report.md', 'w').write(text); print(len(text), 'characters'); print(text[:1800])
