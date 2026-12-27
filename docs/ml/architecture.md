# Machine learning architecture

**Status on 27 December 2026: all six trained heads and the camera eye tracking run in the signed-in app, as hints for a child's professionals only.** Families do not see them. Three heads (speech, movement, touch) can set the one-line summary on the Model notes page. Story, attention, looking and dyslexia are **advisory only**, because they are not reliable enough on new people: they add a remark to the other heads and to the summary and can never raise it by themselves. There is no combined score and no diagnosis. Every head says what it learned from and where it is weak, and gives no answer when it has too little to go on. See [How the heads run in the platform](#how-the-heads-run-in-the-platform).

**The models that learn from the platform's own play data are written but not trained,** because no real family has played. See [own-data.md](own-data.md).

**A second round** of five tournaments is done too. The speech model improved to 91% macro accuracy on new speakers and stays the best candidate, for a therapist only. A movement model names 11 moves, which shows that Copy Cat could check a move one day. A touch model tells a young child from an adult. Dyslexia from language games fails on tablets, and ADHD from EEG is too weak to use. All numbers are in [results.md](results.md).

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
| Speech sounds | Logistic regression on audio features, recogniser match, gradient boosting, CNN, wav2vec2, WavLM, Whisper | speechocean762. PERCEPT-R and UltraSuite are not used yet | Shows a professional which sounds to listen to again. Later, speech practice: right, wrong or not sure | **Done with speechocean762. Recogniser match won, also on new children.** [Report](speech/report.md). **Round two: a sequence network (GRU) that hears the whole sentence did better.** [Report](round-2/speech-in-context/report.md). PERCEPT-R not run |
| Movement and imitation | Logistic regression, distance matching, random forest, LSTM, temporal CNN, graph network, small transformer | DREAM, then MMASD | In Move Along: does the move the camera saw match the one that was asked | **Done with DREAM. Names the activity only.** [Report](movement/report.md). **Round two with MMASD: names 11 moves well.** [Report](round-2/movement-named-moves/report.md) |
| Touch skill by age | Linear model, random forest, gradient boosting, SVM, small neural network | Children's Touch Input, ChildCIdb | Hints that a grown-up, not the child, touched the screen in Bubble Pop and Trace Trail | **Done with Children's Touch Input. Not exact enough.** [Report](touch/report.md). **Round two: tells a young child from an adult.** [Report](round-2/touch-child-or-adult/report.md) |
| Attention steadiness | Logistic regression, mixed-effects model, random forest, gradient boosting, SVM | OpenNeuro ds002424, ds005899 and ds003500 | Advice only, from Star Catcher | **Done. No model passed.** [Report](attention/report.md). **Round two with EEG, for the paper only: 70% on new children.** [Report](round-2/attention-eeg/report.md) |
| Story and language | Logistic regression, word counts, random forest, gradient boosting, sentence embeddings, BERT, small language model | Automated Narrative Analysis. ENNI and Gillam, from TalkBank, are not used yet | Draft of the story parts in a typed story, for a professional to check | **Done with Automated Narrative Analysis. Level with simple models on new children.** [Report](story/report.md) |
| Dyslexia reading | Logistic regression, SVM, random forest, gradient boosting, small neural network, CNN | ETDD70, then the language games of Rello and others | Advice only, from Letter Detective, for ages 7 to 17. The eye-tracker model stays research only | **Done. Reading time alone did as well.** [Report](dyslexia/report.md). **Round two with games: 80% on new children, 57% on tablets.** [Report](round-2/dyslexia-games/report.md) |
| Looking | Ridge, gradient boosting, small networks on measures and on eye pictures | WebGazer, MPIIFaceGaze | Advice only: how long the child looked at the game, beside the attention head | **Done with webcams. 76% over 9 screen zones on new people, under the minimum.** [Report](round-3/gaze-webcam/report.md). **Round four added GazeCapture, 1,468 people on phones and tablets: the same model stays the winner.** [Report](round-4/gaze-gazecapture/report.md) |
| Autism gaze | Not decided | French eye-tracking set, Saliency4ASD | None. Research only, because it needs an eye tracker | Not planned |

## How the heads run in the platform

The trained files are not in the repository. They are copied into the server's `models` folder ([models/README.md](../../models/README.md)), hold only numbers, and each brings worked examples that the server recomputes when it starts. A file whose examples come out differently is refused. A background job reads what the app saved and writes notes, which only professionals linked to the child can read.

**Which heads count.** A head counts for the summary when its model was right for at least **75%** of people it had not learned from (macro accuracy). Below that it is advice only. There are up to three such results, and the lowest one counts. The numbers are one table in the code, [accuracy.ts](../../server/models/accuracy.ts), so a new test changes one line.

**The 75% is a choice for the app, made on 27 December 2026 after the results were known.** The tournaments keep the target of 90% and the minimum of 80% that were fixed before their training, and a paper has to report those.

| Head | Cross-validation by person | Locked test, new people of the same study | Another study's data | Counts |
|---|---|---|---|---|
| Speech sounds, trained again on two studies | 89% on speechocean762, **76%** on 12 adults with six first languages (L2-ARCTIC) | 87%, 125 speakers (their children: 82%). 79%, 12 other adults of L2-ARCTIC | None left. The version before it, which had not learned from L2-ARCTIC, got 53% there | Yes, just over the line |
| Movement | **85%** | 93%, 8 children (used for the third time) | No full test. In videos of adults it recognised 89% of squats (81% to 96%) and only 4% of clapping (0% to 11%) | Yes, but turns that ask for clapping are shown and not counted. The game adds a turn to a round with a clap, so four always count |
| Touch, drags or both | **90%** to 92% | 96% to 100%, 31 people | No such data exists | Yes |
| Touch, taps alone | Phone 77%, tablet **71%** | Phone **72%**, tablet 87%, 31 people | No such data exists | Advice only |
| Looking | 87% over nine zones | **76%**, 11 adults at computers | 37% on phones and tablets, where the app does not offer it | Advice only. It is over the line, but was right only 12% of the time for one adult who passed the nine dots, and the app cannot notice that |
| Dyslexia | Tablets **68%**, computers 76% | Tablets 75% (279 children), computers 76% (729) | Computer model on tablet children 51%, tablet model on computer children 58%. The app uses each on its own device | Advice only |
| Story | 77% | **76%**, the average of seven parts, 83 stories (used for the third time) | No such data exists | Advice only. It is over the line by less than a point, and the last gain of 2 points may be chance |
| Attention | 64% | None held out | **46%**, a guess: 61 children (ds005899) | Advice only |

**Every full test on another study's data gave a much lower number.** Attention and the first speech model were near a guess. Speech, movement and touch count because of tests inside the studies they learned from, so their numbers may also fall when they meet other children. All tests: [external-validation](external-validation/report.md).

| Head | Reads | Counts for the summary | What it says, and its limits |
|---|---|---|---|
| Speech sounds | English word and sentence recordings, with the family's consent to voice. Needs the separate service in [ml/speech_service](../../ml/speech_service/README.md). Recorded without the browser's sound clean-up, which made the model flag more sounds in a check with one recording | Yes | Which sounds to listen to again, also shown on the therapist's review card. Learned from Mandarin speakers of English, half of them children, and 12 adults with six first languages. It misses about one in three wrong sounds of children, so no flag does not mean the speech is fine. The weights are for non-commercial use. About one flagged sound in four is really wrong |
| Movement | The new game Move Along: 13 body points from the camera while the child copies a move, with consent to the camera. No picture is saved | Yes | Whether the move it sees is the one that was asked. Learned from 32 children filmed by a room camera. Depth is not measured by a webcam. Data licence is non-commercial: research and demo only |
| Touch | Taps in Bubble Pop and straight strokes in Trace Trail, on a touch screen. The Measure round of Trace Trail opens with two straight lines for this | Yes, but with taps alone it is **advice only** | Whether the touch looks like a young child's or an adult's hand, which hints that a grown-up played. From taps alone it is right about seven times in ten. When both games were played within half an hour on the same screen, the model for taps and drags together is used, which was right for 98% (phone) and 100% (tablet) of 31 new people |
| Story | A story typed word for word under a Story Time round or by a professional. English, at least 15 words | **Advice only** | Which of seven story parts seem to be there: how the story is built and which words are in it, joined. The scores 0 to 3 come from the first of the two alone. A draft for a person to check |
| Attention | Star Catcher rounds, once 30 rounds of 10 children exist at the same level | **Advice only** | Whether a round is among the least steady tenth at its level here. The model's own cut-off is not used: an average child is already above it. On a second study the model was no better than a guess |
| Looking | Where the eyes point in Star Catcher, Letter Detective and Look Where?, on a computer with a webcam, after nine dots, with consent to the camera. One place a second is saved, no picture | **Advice only** | How long the child looked at the game, elsewhere (more than 6 cm from the board, the model's average miss) or with the face away. A remark when at least a third of the time was away in most of three or more rounds. That limit was set by hand and never tested. Learned from adults only, worse with glasses, passing the nine dots does not prove that it works for that child, and it cannot say which word or letter is read. Data licence is non-commercial: research and demo only |
| Dyslexia | The new check Letter Detective (32 questions, Measure mode only), with a mouse or on a tablet. Nothing on a phone, which the study never used | **Advice only** | Learned from Spanish-speaking children of 7 to 17, so it gives no answer for other ages. Right about three times in four. **It depends on how fast the child plays.** Made-up children who played three times as fast as the study's children were never flagged, even with weak reading, and nobody knows yet how fast children play our game. So "nothing noted" does not mean "no difficulty" |

Round three looked for two things the platform lacked. A dyslexia model for tablets reached 75% on new children, under the 80% the tournaments ask for, and is what the dyslexia head uses on a tablet: [report](round-3/dyslexia-tablet/report.md). Eye tracking with an ordinary camera names the right one of nine screen zones 76% of the time on new people, also under the minimum. It is in the app as advice only, for the simpler question whether the child looks at the game: [report](round-3/gaze-webcam/report.md). Round four trained the eye models on 1,268 more people, from phones and tablets. That gave no reliable gain on computers, so the app keeps the model of round three: [report](round-4/gaze-gazecapture/report.md).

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

Six models learn from rounds played here, once families who agreed to research have played enough and an ethics committee has approved. The code, its checks and the scheduled cloud run are in place, and the app already uses each model when its file exists: [own-data.md](own-data.md).

| Model | Learns from | Does |
|---|---|---|
| Round checker | "Someone helped" | Flags rounds that probably do not show the child's own play |
| Personal progress | The same child's Measure rounds | Tells real change from a good or bad day |
| Level chooser | Whether a level was too hard, about right or too easy | Proposes the next level in place of the rule |
| Break predictor | Whether the child stopped or went idle | Suggests a break before a round that would be given up |
| Play by age | Age in months | Shows how play compares with children of the same age here |
| Play-style map | The numbers of every round | One summary later models can reuse |

## The paper

Does a child speech scorer still work on children, accents and recordings it was not trained on, and does it know when not to answer? Recent work mostly trains and tests inside one collection. Using children's data from the platform needs ethics approval first.

## Where things live

- **Datasets never go in this repository.** The licences forbid sharing some of them, and they are too large.
- **Trained weights** stay out too. Two of the speech datasets are non-commercial, and both movement datasets are treated that way, so a model trained on them stays in research or a free demo until the licences are cleared.
- **Each finished tournament** has its own folder here with the plan, report, figures, tables and code, such as [attention/](attention/report.md). The later rounds are in `round-2/`, `round-3/` and `round-4/`.
- `npm run research:repeat` already measures how steady each game number is. It needs real rounds.

## Data to avoid

- **Autism face photos.** In the largest public set, 99.3% of the autism test images show a child who is also in training.
- **Questionnaire tables whose label is the total score.** A model only relearns the scoring rule.
