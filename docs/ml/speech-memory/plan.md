# Less memory for the speech service: plan

Written on 28 December 2026, 10:53 UTC, after the first measurements of memory and before any version was compared for accuracy.

## What was asked

The speech service uses about 2.5 GB of memory while it runs. It should use less on a Windows laptop, and its accuracy must hold against the current version: speech counts towards the app's summary, and its weakest result on people it had not learned from is 76%, one point above the app's 75% line.

## What is measured

- Memory of one fresh process, step by step: after the packages load, after the model loads, after each of five recordings (2 to 4 seconds, then 10 and 30 seconds), and at rest. Two numbers at each step: in use now, and the highest since the step before.
- "In use" has two parts. The program's **own** memory, which nothing else can have. And **files held in memory**, which the system brought in from disk and can drop again when another program needs the room.
- Measured on the cloud machine (Linux, 4 cores, no graphics card, Python 3.13, torch 2.16). Windows counts memory a little differently, so the same script (`code/measure_memory.py`) is there to run on the laptop.

## Techniques to try

1. Keep the recogniser's numbers only in the 16-bit form the sums are done in (today both the 32-bit and the 16-bit form are in memory).
2. Read those numbers straight from their file, so they count as a file held in memory and not as the program's own.
3. Write the recogniser out in the service, without the transformers package.
4. Look words up in the dictionary's text, without building the whole dictionary in memory.
5. Pass long recordings through the recogniser's first layers in pieces.
6. Let the recogniser's numbers go after some minutes without a recording.
7. Do the sums in 32 bits from the 16-bit file (not smaller, but likely faster).
8. Keep the long tables as 8-bit numbers.

## When does the accuracy hold

- **Same answers.** A version whose chance for every sound is the same number as the current version's, on every recording tried, needs no accuracy test: it is the same model. Techniques 1 to 6 are meant to be of this kind. Checked on the three recordings of the service's own test, on two long joined recordings, and on about 140 recordings of training-side speakers of both studies.
- **Changed answers** (techniques 7 and 8). Compared with the current version on training-side recordings only: 250 recordings of the 125 speechocean762 training speakers and 180 of the 12 L2-ARCTIC speakers the model was trained with. For every sound: is the flag at the app's cut-off (0.0673) the same? The version holds if under 1% of the flags change and the difference in macro accuracy on those recordings, with its interval from resampling speakers, lies within one point either way. These speakers were in training, so their accuracy is higher than on new people; only the difference between versions is read.
- A version with changed answers that holds would then be scored once on test-side recordings (the 125 locked speechocean762 speakers and the 12 L2-ARCTIC speakers kept out of training). Both sets have been scored before, so that would be a reuse, and nothing would be chosen on it.
- If a same-answers version exists, it is the one recommended for the app. A version with changed answers is then only an option, with its numbers beside it.

## Added on 28 December 2026, 11:18 UTC, before any version with changed answers was compared

Two things were learnt since the plan was written. No accuracy comparison had been run yet; the only check finished is the same-answers check of techniques 1 to 6 (all 3,538 sounds of 144 training-side recordings identical).

1. **From the laptop** (measured there): its processor has no 16-bit sums of its own and imitates them, which took 14 to 54 seconds for a recording of 2 to 4 seconds. The service there now does the sums in 32 bits from the 32-bit numbers (1 to 3 seconds a recording; 1.65 GB after scoring, 1.75 GB at the highest). So on the laptop the number to beat is 1.65 GB, and the version to compare with is "32-bit sums", whose answers already differ a little from the model as trained and tested (16-bit sums).
2. **From the same-answers check**: the current version's own answers move a little with the number of processor threads, because one table's last digit depends on it. That one digit changed 8 of 3,538 flags (0.23%) and no accuracy figure. This is the size of change that means nothing.

What follows from that:

- The reference stays the model as trained and tested: 16-bit sums, the numbers in the reports.
- Three versions with changed answers are compared with it on the training-side recordings, by the rule above (under 1% of flags changed, macro accuracy within one point either way, on each study):
  - **32-bit sums from the 32-bit numbers** (what the laptop runs now),
  - **32-bit sums from the 16-bit file** (technique 7; half the memory of the first),
  - **8-bit tables** (technique 8).
- Which one is recommended for a processor without 16-bit sums is fixed now: of the versions that hold on the training side, the one with the least memory in use, provided its timing on the laptop is not slower than 32-bit sums from the 32-bit numbers by more than half. The test side has no say in it.
- The versions that hold are then scored once on the test side, as planned: on a paired sample (250 recordings of the 125 locked speechocean762 speakers, 360 of the 12 L2-ARCTIC speakers kept out of training) beside the reference, and the recommended one also on the full locked test of speechocean762 (2,500 recordings) and all 720 L2-ARCTIC test recordings, the sets behind 87.4% and 79.1%. Both sets have been scored before. This is a reuse, declared here, and nothing is chosen on it. If the recommended version falls short there (more than one point under the reference on either set), that is reported and the laptop keeps 32-bit sums from the 32-bit numbers or the slow 16-bit sums.

## Added on 28 December 2026, 11:51 UTC, after the training-side comparison and before anything was scored on the test side

**What the training side showed** (430 recordings; `tables/training_side.csv`):

| Version, against the model as trained (16-bit sums) | L2-ARCTIC, 12 speakers, 6,302 sounds | speechocean762, 125 speakers, 4,686 sounds |
|---|---|---|
| 32-bit sums from the 16-bit file | 0.67% of flags changed; macro accuracy -0.14 (-0.33 to +0.04) | 0.26% of flags changed; -0.57 (-1.96 to +0.07) |
| 32-bit sums from the 32-bit numbers (the laptop today) | 0.70%; -0.06 (-0.23 to +0.09) | 0.23%; -0.59 (-1.96 to +0.06) |
| 8-bit tables | 3.32%; -0.38 (-0.69 to -0.09) | 0.90%; -0.51 (-1.66 to +0.15) |

- **8-bit tables are out**: 3.3% of flags changed on L2-ARCTIC, over the 1% of the rule. They also saved no memory as built (1.0 GB).
- **32-bit sums**, both kinds: the flags part of the rule is met on both studies, and the accuracy part on L2-ARCTIC. On speechocean762 the accuracy part is **not met as written**: the interval reaches -1.96. The sample holds only 174 wrongly said sounds there, so each flag lost on one of them is 0.29 points, and two were lost (none gained). The rule asked for more than 250 recordings can show.
- Something the plan did not foresee: these are recordings the model learnt from, and it knows some of their wrongly said sounds by heart (training 95.7% against 89.3% in cross-validation). Any small change to its inputs can only undo that, never add to it: over both studies the 32-bit versions lost 3 or 4 flags on wrongly said sounds and gained none. So the training side overstates what a changed version loses, and cannot say what it loses on new people.
- The two 32-bit versions against **each other**: 0.16% and 0.06% of flags differ, macro accuracy -0.08 (-0.24 to +0.02) and +0.01 (-0.02 to +0.05). That is under the 0.23% that one last digit moved in the same-answers check. By the rule, the 16-bit file holds against the 32-bit numbers.

**What is decided now, with the test side still unseen:**

1. On a processor without 16-bit sums the choice is not between 16-bit and 32-bit sums any more: 16-bit sums took 21 seconds for a 3.7-second recording on the laptop. The laptop runs 32-bit sums. The open question is which numbers describe that version, and whether the smaller file may replace the 32-bit numbers. The second is answered above: yes.
2. The recommended version for such processors is therefore **32-bit sums from the 16-bit file**. The laptop's timing of it is in: as fast as the version it replaces.
3. No more training-side recordings are added: they would only narrow an estimate that is biased downwards.
4. The test side is scored once for this version, on every recording behind the reported figures (2,500 recordings of the 125 locked speechocean762 speakers; the first 60 marked sentences of each of the 12 L2-ARCTIC test speakers), and compared sound by sound with the chances saved when those figures were made (87.4%, children 82.2%, 79.1%). The reference (16-bit sums, through the service) is also run on the paired sample of 610 recordings, to tell the effect of the sums from the small differences between the service and the tournament's own code. This reuses both test sets, as declared, and nothing is chosen on it.
5. Whatever comes out is what is reported for 32-bit sums. If it is more than one point under the reported figures on either set, the report says so first, and whether speech still counts in the app is for the app's rule to say (lowest result on people the model had not learned from, against 75%). The 16-bit version with the same answers stays available for processors that have such sums.
