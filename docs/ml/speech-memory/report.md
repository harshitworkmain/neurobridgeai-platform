# Less memory for the speech service

28 December 2026. Asked by Pranay: the speech service should be set up on the laptop too, and its memory use brought down. The plan, with the rule for "the accuracy holds", was written before any version was compared: [`plan.md`](plan.md). It has two dated additions, and the report says where the work left the plan.

## In short

- **The service used 2.3 GB of memory, and 2.6 GB at its highest. The new version uses 0.9 GB, and 1.0 GB at its highest, with exactly the same answers.** Of the 0.9 GB only 0.2 GB is the program's own; the rest is a file the system holds and can drop when another program needs the room. After ten minutes without a recording it goes down to 0.3 GB.
- **On the laptop**, where it is in place now: 0.88 to 0.95 GB in use against 1.64 to 1.68 GB before, 1.03 GB at the highest against 2.28 GB, 0.25 GB at rest, and the same speed.
- The laptop's processor cannot do the 16-bit sums the model was trained with at a usable speed (21 seconds for a 3.7-second recording), so it does the sums in 32 bits. **That changes no accuracy figure**: scored once on every recording behind the reported figures, 87.4% stays 87.4% on the 125 new speakers of the first study, 82.2% stays 82.3% on the children among them, and 79.1% becomes 79.0% on the 12 new speakers of the second study (difference -0.13, interval -0.34 to +0.10).
- Keeping the recogniser's tables as 8-bit numbers was tried and is **not offered**: it changed 3.3% of the flags and saved no memory as built.
- One finding on the way: the answers of the service, old and new alike, move a little with the number of processor threads. One last digit in one table changed 8 of 3,538 flags. No accuracy figure moved, but "the same answers" can only be promised on the same machine.

![Memory in use by version](figures/1_memory_by_version.png)

## What was measured, and how

One fresh process per version, on the cloud machine (Linux, 4 processor cores, no graphics card, Python 3.13, torch 2.16). The script [`code/measure_memory.py`](code/measure_memory.py) loads the service, scores the three recordings of the service's own test (2.2 to 3.9 seconds), then the same recordings joined to 10 and to 30 seconds, and reads the memory after every step: what is in use, and the highest since the step before.

"In use" has two parts:

- the program's **own** memory, which nothing else can have while the service runs;
- **files held in memory**: parts of files the system brought in from disk. They count as in use, but the system can drop them at once when another program needs the room, and bring them back from the file later.

The second part is why the new version is lighter than its 0.9 GB looks. On Windows the nearest numbers are the working set (both parts) and the private bytes (the first part, and whatever the program has booked).

## Where the 2.3 GB went

| What | Memory | What the new version does with it |
|---|---|---|
| The recogniser's numbers as downloaded, 32 bits each | 1.26 GB, as a file held in memory | Not loaded any more |
| A second copy of them in 16 bits, made while a recording is scored, because the sums are done in 16 bits | 0.6 GB, the program's own | This copy is written to a file once (0.65 GB) and is the only form in memory |
| The packages (torch 0.22 GB, the transformers package another 0.16 GB) | 0.39 GB | The recogniser's layers are written out in the service, so transformers is not needed: 0.22 GB |
| The CMU dictionary, built as a Python table of 126,000 words | 0.07 GB | Each word is looked up in the dictionary's 3.6 MB of text: 0.004 GB |
| Working memory for a recording | 0.03 GB for 4 seconds, 0.3 to 0.6 GB for 30 seconds | Long recordings pass through the first layers in pieces of 5 seconds: under 0.1 GB for 30 seconds |

The recogniser is the public model `facebook/wav2vec2-lv-60-espeak-cv-ft` (315 million numbers, Apache 2.0). The model that was trained for NeuroBridge, the GRU, is 0.7 MB and plays no part in this.

## Technique by technique

| # | Technique | What it saves | Answers |
|---|---|---|---|
| 1 | Keep the recogniser's numbers only in the 16-bit form the sums are done in | 1.2 GB: from 1.9 GB (both forms) to 0.65 GB | the same |
| 2 | Read that file in place, so the numbers are a file held in memory and not the program's own | nothing in use, but 0.65 GB of the 0.9 GB can now be dropped by the system; the program's own memory is 0.2 GB | the same |
| 3 | Write the recogniser's layers out in the service; no transformers package | 0.16 GB, and one large package less to install | the same |
| 4 | Look words up in the dictionary's text | 0.06 GB | the same (every tenth of 126,000 words checked) |
| 5 | Pass long recordings through the first seven layers in pieces of 5 seconds | on a 30-second recording 0.25 GB with 16-bit sums. With 32-bit sums the old code went 0.6 GB above its level on such a recording, the new code 0.1 GB | the same |
| 6 | Let the numbers go after 10 minutes without a recording (`SPEECH_REST_AFTER`) | 0.6 GB while nobody records: 0.33 to 0.37 GB at rest here, 0.25 GB on the laptop. The next recording brings them back; no delay was seen here | the same |
| 7 | 32-bit sums from the 16-bit file (`SPEECH_SUMS=32`), for processors without 16-bit sums | against 32-bit sums from the 32-bit numbers: 0.6 GB. Against 16-bit sums it costs 0.07 GB and is about 3 times faster here, 20 times faster on the laptop | changed a little; accuracy unchanged, see below |
| 8 | Keep the long tables as 8-bit numbers | nothing as built: 1.0 GB, because making the tables from the file leaves 0.6 GB behind. The tables themselves are 0.3 GB | changed too much: 3.3% of flags. Not offered |

## The versions side by side

| Version (cloud machine, 4 cores) | Answers against the model as trained | In use after short recordings | of which its own | Highest, 30-second recording | At rest | Seconds for a 4-second recording |
|---|---|---|---|---|---|---|
| Before, as in the repository: 16-bit sums through the transformers package | the reference | 2.32 GB | 0.99 GB | 2.60 GB | stays in use | 2.2 |
| Before, as the laptop ran it: 32-bit sums through the transformers package | changed a little | 1.77 GB | 0.44 GB | 2.45 GB | stays in use | 1.1 |
| **New, 16-bit sums** | the same, to the last digit | 0.92 GB | 0.20 GB | 1.01 GB | 0.33 GB | 2.5 |
| **New, 32-bit sums from the 16-bit file** | changed a little | 0.99 GB | 0.28 GB | 1.10 GB | 0.37 GB | 0.7 |
| New code, 32-bit sums from the 32-bit numbers (compared only) | changed a little | 1.58 GB | 0.28 GB | 1.73 GB | 0.36 GB | 0.8 |
| New code, 8-bit tables (not offered) | changed too much | 0.97 GB | 0.87 GB | 1.01 GB | stays in use (as built) | 0.3 |

[`tables/memory_by_version.csv`](tables/memory_by_version.csv), and every step in [`tables/memory_step_by_step.csv`](tables/memory_step_by_step.csv). The 8-bit version's highest was 1.56 GB, while it built its tables.

On the laptop (i5-1240P, Windows, other programs running; the same script, 32-bit sums):

| | Before | New |
|---|---|---|
| In use after a recording | 1.64 to 1.68 GB | 0.88 to 0.95 GB |
| Highest, recordings up to 10 seconds | 1.85 GB | 1.04 GB |
| Highest, 29-second recording | 2.28 GB | 1.03 GB |
| After the rest | no such step | 0.25 GB |
| Private bytes after the 29-second recording | 2.40 GB | 1.10 GB |
| 3.7-second recording | 0.9 to 1.0 s | 0.7 to 1.1 s |
| 9.8-second recording | 1.6 to 1.8 s | 1.6 to 2.8 s |
| 29.3-second recording | 5.1 and 5.5 s, once 23 s | 4.9 to 7.1 s |

The memory rows of "New" are from the files as they are now; the times and the 10-second row are from the first run of the new files an hour earlier. On 220 sounds no flag changed against the version the laptop ran before. With 16-bit sums the 3.7-second recording took 21 seconds there.

In that first run the private bytes were 1.80 GB, because the file was opened in a way that lets Windows book all of it (0.65 GB) for the program although nothing is ever written. The file is now opened read-only, and the private bytes fell to 1.10 GB.

## The same answers: how that was checked

The new version with 16-bit sums is not a close copy of the old one. It is the same model: the same numbers go through the same sums in the same order.

- All 3,538 sounds of 144 recordings (84 of speechocean762, 60 of L2-ARCTIC; 96 speakers; 1.8 to 15.7 seconds, 25 of them longer than 5 seconds) get exactly the same chance and the same start time from the old and the new version. [`tables/same_answers_check.csv`](tables/same_answers_check.csv). Training-side speakers, since any recording will do for this.
- The same on the service's three test recordings with 1, 2, 3 and 4 processor threads (the recogniser's output, number for number), and on two joined recordings of 10 and 30 seconds with 4 threads.
- One recording as a browser sends it (webm), through the service's door: the same reply from both, and the same reply again after a rest.
- `test_infer.py` passes, and now also checks the rest and the dictionary.

**What the first run of this check found.** With one processor thread the two versions did not agree, although with four they did. The cause was one table of the recogniser that is stored as a length and a direction and multiplied out when the model loads. The last digit of that product depends on how many threads compute it, and the first new version had stored the product made with four threads. That one digit changed 8 of 3,538 flags (0.23%) and moved one chance by 0.25. No accuracy figure moved (80.8% and 96.7% on those recordings, both ways). The new version now multiplies the table out when it starts, as the old one did.

So the service's answers depend a little on the machine's thread count, and they always did. The figures in the reports were made with one thread. 0.23% of flags is the size of change that means nothing, and it is the yardstick for the next section.

Writing the layers out also fixes which sums are done. The transformers package has two ways to do one step (attention), and which one runs depends on the package's version and settings. The two give slightly different numbers (measured here). The service now always does that step the way the model was trained with.

## Changed answers: 32-bit sums and 8-bit tables

### On the training side

430 recordings of speakers the model learnt from (250 of the 125 speechocean762 training speakers, 180 of the 12 L2-ARCTIC training speakers), every version beside the model as trained. [`tables/training_side.csv`](tables/training_side.csv).

| Version, against the model as trained | L2-ARCTIC, 6,302 sounds: flags changed; macro accuracy | speechocean762, 4,686 sounds: flags changed; macro accuracy |
|---|---|---|
| 32-bit sums from the 16-bit file | 0.67%; -0.14 (-0.33 to +0.04) | 0.26%; -0.57 (-1.96 to +0.07) |
| 32-bit sums from the 32-bit numbers (as the laptop ran it before) | 0.70%; -0.06 (-0.23 to +0.09) | 0.23%; -0.59 (-1.96 to +0.06) |
| 8-bit tables | 3.32%; -0.38 (-0.69 to -0.09) | 0.90%; -0.51 (-1.66 to +0.15) |

- 8-bit tables fail the rule (under 1% of flags changed) and are out.
- 32-bit sums pass the flags part on both studies and the accuracy part on L2-ARCTIC. **On speechocean762 the accuracy part of the rule is not met as it was written**: the interval reaches -1.96, and the rule asked for one point. That sample holds 174 wrongly said sounds, so each flag lost on one of them is 0.29 points, and two were lost. The rule asked for more than 250 recordings can show.
- These are recordings the model learnt from, and it knows some of their wrongly said sounds by heart. A small change to its inputs can undo that and cannot add to it: the 32-bit versions lost 3 or 4 flags on wrongly said sounds and gained none. So this side overstates the loss and cannot say what happens on new people. The plan had not foreseen that; it was added to the plan before the test side was scored.
- The two 32-bit versions against each other ([`tables/training_side_small_against_full.csv`](tables/training_side_small_against_full.csv)): 0.16% and 0.06% of flags differ, macro accuracy -0.08 (-0.24 to +0.02) and +0.01 (-0.02 to +0.05). That is less than the thread count moves. **The 16-bit file can replace the 32-bit numbers.**

### On the test side

The version for the laptop, 32-bit sums from the 16-bit file, was scored **once** on every recording behind the reported figures: all 2,500 recordings of the 125 locked speechocean762 speakers and the first 60 marked sentences of each of the 12 L2-ARCTIC speakers kept out of training (717 recordings). 69,578 sounds, each compared with the chance that was saved when the reported figures were made. [`tables/test_side_all.csv`](tables/test_side_all.csv).

| People the model had not learned from | As reported (16-bit sums) | 32-bit sums from the 16-bit file | Difference | Flags changed |
|---|---|---|---|---|
| 125 speakers of speechocean762, 47,369 sounds | 87.35% (83.7 to 89.6) | 87.35% (83.7 to 89.6) | 0.00 (-0.11 to +0.12) | 0.27% |
| The 64 children among them, 21,617 sounds | 82.24% (69.4 to 88.5) | 82.26% (69.4 to 88.5) | +0.02 (-0.01 to +0.06) | 0.22% |
| 12 speakers of L2-ARCTIC, 22,209 sounds | 79.11% (76.8 to 80.9) | 78.98% (76.9 to 80.6) | -0.13 (-0.34 to +0.10) | 1.14% |

![Accuracy on the test side](figures/2_accuracy_on_the_test_side.png)

Both test sets had been scored before (they are the sets behind 87.4% and 79.1%). This was a reuse, declared in the plan before it was run, and nothing was chosen on it: the version had been fixed on the training side and by the laptop's timing.

**Which part of that is the sums?** The reported chances came from the tournament's own code, the new ones from the service, and those two differ a little by themselves. So the model as trained (16-bit sums) was also run through the service on a sample of the same recordings: 250 of speechocean762 and 360 of L2-ARCTIC. [`tables/test_side_paired.csv`](tables/test_side_paired.csv), [`tables/test_side_paired_against_reported.csv`](tables/test_side_paired_against_reported.csv).

| On the 610 recordings | speechocean762, 4,822 sounds | L2-ARCTIC, 11,419 sounds |
|---|---|---|
| 32-bit sums against 16-bit sums, both through the service | 0.12% of flags changed; macro accuracy 0.00 (-0.05 to +0.05) | 0.53%; +0.13 (-0.03 to +0.31) |
| The service with 16-bit sums against the reported chances | 0.17%; -0.02 (-0.08 to +0.03) | 0.91%; -0.08 (-0.36 to +0.24) |

Most of the 1.14% on L2-ARCTIC is the difference between the service and the tournament's code, which was there before. The sums alone change 0.1% and 0.5% of the flags, the same size as the thread count, and no accuracy figure.

## What this means for the app and the paper

- The figures for speech stay as they are, also for a machine that does the sums in 32 bits: 87.4% on new speakers of the first study, 82.2% on the children among them, 79.1% (79.0% with 32-bit sums) on new speakers of the second. Cross-validation (89.3% and 76.0%) was not rerun and has no reason to move more than these did.
- Speech's lowest result on people it had not learned from stays 76.0%, one point above the app's 75% line. Nothing in this work changes whether speech counts.
- For the paper: the service runs in under 1 GB on a laptop without a graphics card, at about a quarter of a second of computing per second of speech there. And the sentence about thread counts belongs in the limits.

## Honest notes

- **The plan's accuracy rule was not met as written on the training side** (speechocean762, interval to -1.96). The reason and the decision are in the plan's second addition, written before the test side was scored. The test side then showed no loss.
- The plan had two additions after it was first written, both dated in the file: one when the laptop's timings arrived (16-bit sums are not usable there, so the number to beat became 1.65 GB), one after the training-side comparison.
- Both test sets were reused. Each had been scored three times before: by the model as it was, and by the two retraining attempts of 27 December.
- The cloud machine and the laptop count memory differently, and the cloud's timings do not carry over: its processor imitates 16-bit sums about ten times faster than the laptop's does. Memory on the laptop was measured in separate runs there.
- The versions were compared on Linux only. Everything about Windows comes from the runs on the laptop: the first run found four things to fix, the second confirmed the fixes and the read-only opening.
- The one-time step that writes the 16-bit file takes up to 1.5 GB for about 5 seconds, most of it the downloaded file held in memory.
- The same answers were checked with torch 2.16. Another torch version may round a last digit differently, as another thread count does.
- The 8-bit version was built the simple way. A file written in 8 bits beforehand would use about 0.6 GB, but its answers would be the ones that failed here.

## Not tried

- **Running the recogniser without torch** (ONNX Runtime). torch alone is 0.22 GB of the 0.9 GB. Without it the service might reach 0.5 GB, but only with 8-bit tables, which changed too many answers, or with 32-bit numbers, which are 1.26 GB.
- **A smaller recogniser.** The 95-million-number wav2vec 2.0 would halve the memory again, but it has no public version that names sounds, and the GRU would have to be trained and tested anew. That is a new tournament, not a setting.

## Files

| Where | What |
|---|---|
| [`plan.md`](plan.md) | the plan and its two dated additions |
| [`ml/speech_service/`](../../../ml/speech_service/README.md) | the new version itself, with its settings. In use in the app since 28 December 2026 |
| [`tables/`](tables/) | memory by version and step by step; the same-answers check; training side; test side |
| [`figures/`](figures/) | the two figures, png and pdf |
| [`code/`](code/) | `measure_memory.py` (also for Windows), `compare_versions.py`, `analyse.py`, `join_test_side.py`, `tables_and_figures.py`, and the scratch versions that were compared |

Rows for single recordings are not here. They are kept with the other rows that stay out of the repository.

## Sources

- Recogniser: Xu, Baevski and Auli (2021), "Simple and effective zero-shot cross-lingual phoneme recognition"; `facebook/wav2vec2-lv-60-espeak-cv-ft` on Hugging Face, Apache 2.0.
- speechocean762: Zhang and others (2021), CC BY 4.0. L2-ARCTIC: Zhao and others (2018), CC BY-NC 4.0, Hugging Face copy `chikingsley/l2-arctic-manual-v5.0-16k`.
- The model and its figures: [`../external-validation/report.md`](../external-validation/report.md) and [`../round-5/report.md`](../round-5/report.md).
