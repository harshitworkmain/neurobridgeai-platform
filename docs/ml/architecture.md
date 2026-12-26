# Machine learning architecture

**Status on 26 December 2026: no model runs in the signed-in app.** The attention tournament is done and no model passed its test on a new study. The touch tournament is done and its winner is not exact enough to use. The dyslexia reading tournament is done for research only, because its winner needs an eye tracker. The story tournament is done, but the app has no typed transcripts to score. The first speech tournament is done: its winner is the best candidate so far, but only to help a therapist, and it has not been tested on children in speech therapy. The movement tournament is done, and its winner names the activity, not how well it was done.

**A second round** of five tournaments is done too. The speech model improved to 91% macro accuracy on new speakers and stays the best candidate, for a therapist only. A movement model names 11 moves, which shows that Copy Cat could check a move one day. A touch model tells a young child from an adult. Dyslexia from language games fails on tablets, and ADHD from EEG is too weak to use. All numbers are in [results.md](results.md). The full reasoning, with sources, is in the [ML plan](https://claude.ai/artifact/T74vJ72n9t28nn5VdfrqeX).

## What the models are for

They give practice feedback and measure progress. **They never diagnose, and there is no combined "disorder score".** No public dataset was recorded on this platform, so none can support a claim about its own users.

```mermaid
flowchart LR
  D1[Public datasets] --> T1[Tournament<br/>one per skill]
  T1 --> W[Winner per skill]
  W --> X[Final round:<br/>a dataset it has never seen]
  X --> S[Can it say<br/>not sure?]
  S --> A[Practice feedback<br/>in the app]
  D2[Platform's own rounds<br/>after launch, with consent] --> T2[App-data models]
  T2 --> A
```

## One head for each skill

| Head | Contenders | Data | Use in the app | Status |
|---|---|---|---|---|
| Speech sounds | Logistic regression on audio features, recogniser match, gradient boosting, CNN, wav2vec2, WavLM, Whisper | speechocean762. PERCEPT-R and UltraSuite are not used yet | None yet. First, show a therapist which sounds to listen to. Later, speech practice: right, wrong or not sure | **Done with speechocean762. Recogniser match won, also on new children.** [Report](speech/report.md). **Round two: a sequence network (GRU) that hears the whole sentence did better.** [Report](round-2/speech-in-context/report.md). PERCEPT-R not run |
| Movement and imitation | Logistic regression, distance matching, random forest, LSTM, temporal CNN, graph network, small transformer | DREAM, then MMASD | None. The labels name the activity, not whether a move was copied, so Copy Cat needs the platform's own rounds | **Done with DREAM. Names the activity only.** [Report](movement/report.md). **Round two with MMASD: names 11 moves well.** [Report](round-2/movement-named-moves/report.md) |
| Touch skill by age | Linear model, random forest, gradient boosting, SVM, small neural network | Children's Touch Input, ChildCIdb | None as a model. Bubble Pop and Trace Trail can show the child's own accuracy and steadiness | **Done with Children's Touch Input. Not exact enough.** [Report](touch/report.md). **Round two: tells a young child from an adult.** [Report](round-2/touch-child-or-adult/report.md) |
| Attention steadiness | Logistic regression, mixed-effects model, random forest, gradient boosting, SVM | OpenNeuro ds002424, ds005899 and ds003500 | None as a model. Star Catcher can show the child's own steadiness | **Done. No model passed.** [Report](attention/report.md). **Round two with EEG, for the paper only: 70% on new children.** [Report](round-2/attention-eeg/report.md) |
| Story and language | Logistic regression, word counts, random forest, gradient boosting, sentence embeddings, BERT, small language model | Automated Narrative Analysis. ENNI and Gillam, from TalkBank, are not used yet | None yet. Later, draft scores for Story Time that a therapist confirms, once there is a transcript | **Done with Automated Narrative Analysis. Level with simple models on new children.** [Report](story/report.md) |
| Dyslexia reading | Logistic regression, SVM, random forest, gradient boosting, small neural network, CNN | ETDD70, then the language games of Rello and others | None. Research only: one needs an eye tracker, and the other is Spanish and fails on tablets | **Done. Reading time alone did as well.** [Report](dyslexia/report.md). **Round two with games: 80% on new children, 57% on tablets.** [Report](round-2/dyslexia-games/report.md) |
| Autism gaze | Not decided | French eye-tracking set, Saliency4ASD | None. Research only, because it needs an eye tracker | Not planned |

## Speech sounds: the data

| | PERCEPT-R | speechocean762 | UltraSuite (UXTD, UXSSD, UPX) |
|---|---|---|---|
| Speakers | 281 in the paper, 280 on the corpus page, aged 6–24 | 122 children aged 6–15, 128 adults | 86 children: 58 typical, 28 with a speech sound disorder |
| Recordings | 105,232 | 5,000 | 14,456 |
| Hours | 32.47 | 5.6, of which children 2.4 | 37.28, of which child speech about 13.2 |
| Audio size | About 10 GB (estimate) | 0.67 GB (measured) | About 6 GB (estimate); 383 GB with ultrasound |
| Labels | The "r" sound only, right or wrong. Listeners fully agree on 47,656: 31,106 wrong, 16,550 right | Every sound scored 0–2 by five experts. Children have 40,637 scored sounds, 514 averaging below 0.5 | No right or wrong. Only which children have a disorder |
| Language | American English | English by Mandarin speakers | English |
| Licence | CC BY-NC-SA 3.0, as listed by the ChildVox paper | CC BY 4.0 | CC BY-NC 4.0 |
| Access | Free PhonBank login | Open download | Open, by rsync |

**Total: 617 speakers, 124,688 recordings, 75.3 hours, about 17 GB of audio.** Only PERCEPT-R and speechocean762 can teach right from wrong.

What to watch in PERCEPT-R:

- **The same person may appear in several studies.** The linked tables list 22 studies with 298 entries for about 281 people. The split must follow the person across all of them. This is checked first.
- **Two kinds of raters.** About 72,000 recordings were rated by online listeners and 33,000 by speech specialists or students. Results are reported for each kind, and the final test leans on the specialists where possible.
- **Citation.** TalkBank asks for at least one corpus paper, for example Benway et al. 2022 (INTERSPEECH).

## The other heads: the data

| Head | Dataset | Children | Licence or terms |
|---|---|---|---|
| Attention steadiness | OpenNeuro ds002424, ds005899, ds003500 | 167, of whom 73 with ADHD | CC0 |
| | EEG data for ADHD / Control children | 121, of whom 61 with ADHD | CC BY 4.0, credit the authors |
| Story and language | Automated Narrative Analysis | 413 | CC BY 4.0, credit the authors |
| | ENNI and Gillam (TalkBank) | About 1,050 | Non-commercial |
| Touch skill by age | Children's Touch Input | 89 | BSD licence. The page offers it for research |
| | ChildCIdb | 438 | Needs a signed form |
| Dyslexia reading | ETDD70 | 70, of whom 35 with dyslexia | CC BY 4.0, credit the authors |
| | Language games (Rello and others) | 5,039 aged 7–17, of whom 540 with dyslexia | Paper CC BY 4.0. The data page states none, so ask before product use |
| Movement and imitation | MMASD | 32 | Not stated on the data page. Paper CC BY-NC-SA 4.0, so treated as non-commercial |
| | DREAM | 61 | CC BY-NC-SA 4.0: non-commercial, share alike, credit the authors |

**TalkBank's rules** cover PERCEPT-R, ENNI and Gillam: students register through a faculty adviser, nothing goes to an online AI service that stores it, and nothing is used in a commercial product. So these files are processed on a local computer only, never attached to a chat and never put in this folder.

## Proposed split

The speechocean762 split has been used. The other two are proposed, not approved yet.

| Dataset | Use |
|---|---|
| PERCEPT-R | By person, about 70/15/15: train on about 197, choose the winner with 42, lock 42 for one final test |
| speechocean762 | Done with its official halves: 125 speakers to choose the winner, 125 locked. Round two scored the locked speakers a second time, so they cannot serve as a fresh test again |
| UltraSuite | Not touched until the very end |

The first speech tournament covered all English sounds, read by Mandarin speakers. The next one, with PERCEPT-R, covers the "r" sound only, and includes children in speech therapy.

## Rules for every tournament

1. **Split by child,** never by recording.
2. **The final test set is locked and used once,** by the winner.
3. **Every contender gets the same data, split and effort.** Model size must match the amount of data.
4. **Close scores are a tie,** and the simpler model wins.
5. **Accuracy is not enough.** Also report missed cases, false alarms, whether the confidence is honest, results by age and sex, and speed.
6. **The winner must work on a dataset it has never seen.**
7. **It must know when not to answer.** Report accuracy against the share of recordings answered.
8. **Write down every run,** good or bad, in [results.md](results.md).

## Models from the platform's own data

They need real families, their consent to research and an ethics committee's approval, so they come after launch.

| Model | Learns from | Does |
|---|---|---|
| Round checker | "Someone helped", unfinished rounds | Leaves out rounds that do not show the child's own play |
| Personal progress | The same child's Measure rounds | Tells real change from a good or bad day |
| Level chooser | Whether the next answer was right | Keeps a game neither too easy nor too hard |
| Break predictor | Whether the child stopped or went idle | Suggests a break before frustration |
| Play by age | Age in months | Shows how play compares with children of the same age |
| Play-style map | Hidden parts of the move sequence | One summary the other models can reuse |

The app already saves what they need: every move, the level with its probability, which games were shown, and a fixed train or test side for each family. See the [research export](../data-model.md#research-export).

## The paper

Does a child speech scorer still work on children, accents and recordings it was not trained on, and does it know when not to answer? Recent work mostly trains and tests inside one collection. Using children's data from the platform needs ethics approval first.

## Where things live

- **Datasets never go in this repository.** The licences forbid sharing some of them, and they are too large.
- **Trained weights** stay out too. Two of the speech datasets are non-commercial, and both movement datasets are treated that way, so a model trained on them stays in research or a free demo until the licences are cleared.
- **Each finished tournament** has its own folder here with the plan, report, figures, tables and code, such as [attention/](attention/report.md). The second round is in `round-2/`.
- `npm run research:repeat` already measures how steady each game number is. It needs real rounds.

## Data to avoid

- **Autism face photos.** In the largest public set, 99.3% of the autism test images show a child who is also in training.
- **Questionnaire tables whose label is the total score.** A model only relearns the scoring rule.
