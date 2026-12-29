# Master context

Everything about Neurobridge in one file, for a new teammate or a reviewer. **As of 29 December 2026.** After each large piece of work, update this page, the date above and the [change log](#change-log).

Contents: [Goal](#goal) · [Status](#status) · [What it can do](#what-it-can-do) · [Games](#games) · [Questions and results](#questions-and-results) · [Architecture](#architecture) · [Data](#data) · [Security and privacy](#security-and-privacy) · [Machine learning](#machine-learning) · [Numbers](#numbers) · [Decisions](#decisions) · [What is left](#what-is-left) · [Words to use](#words-to-use) · [Change log](#change-log)

## Goal

One place where families in India, their therapists and their clinics can plan therapy, practise at home and keep records together. It starts with autism and speech, and can grow to attention, learning and movement. It should be good enough for real patients, and give a research paper.

**It is not** a diagnostic tool, a medical device or an emergency service. Every result says so.

## Status

| Part | Status |
|---|---|
| The app | Built and tested automatically. Made-up details only |
| Looking around without an account | A made-up family and therapist in the server's memory. `GUESTS=off` switches it off |
| Trying the models without an account | `node tests/model-check/start.ts`: samples for each model, and a page for one's own webcam, hands, words and voice ([how](../tests/model-check/README.md)) |
| Speech model on a computer | One command installs and starts it: `python ml/speech_service/start.py`. It uses about 0.9 GB of memory while it works ([more](../ml/speech_service/README.md)) |
| Attention, learning, movement | Locked drafts until a specialist approves them |
| Questions, consent texts, stories, rhymes, Hindi | Drafts. No clinician, lawyer or language expert has reviewed them |
| Machine learning | Four rounds of tournaments done, and a fifth that trained models again. Seven heads run in the app as hints for professionals: speech, movement and touch count for the summary, and story, attention, looking (camera eye tracking) and dyslexia are advice only. Not tested on children in therapy. Models that learn from the platform's own play are written, not trained |
| Research paper | Two journal papers, one in the Springer format and one in the IEEE format, are at the final-draft stage. They are kept outside this repository and point to it for plans, code and results. The checks made for them are in [ml/paper-checks](ml/paper-checks/README.md) |
| Hosting | Script and steps for one AWS server are written ([deploy/aws](../deploy/aws/README.md)). Not online yet |
| Real users | None |
| Clinic or hospital partner | None |

## What it can do

| For | Features |
|---|---|
| Families | Add a child, decide each consent, do a screening check (statements, camera, speech), play 16 games, type what the child said in Story Time, practise speech, follow a therapy plan, add their own goals and ideas for home, show the child the day in pictures, see the last 7 days, plan visits, video visits, email reminders, timeline, summary to print or send to a hospital (FHIR R4), share with professionals, see who opened the record, delete the record |
| Clinicians and therapists | Patient list with the most pressing first (several concerns, more than last time, answers to sign off, no practice for two weeks, recordings to review), diagnoses with ICD-11 codes, sign-off on results, replay of every game round, model notes (what seven models noticed, as hints to check), practice lists and marks, goals and activities, visit notes, record of ID checks |
| Clinic admins | Add and remove staff |
| Moderators | Approve or hide community posts |
| Platform owner | Make clinics, choose moderators, encrypted backups, research export, repeat-test numbers |

The app is in English and Hindi, works on phones, has a Calm Mode, and keeps unsent game rounds when the internet drops. The [user guide](user-guide.md) explains every feature.

## Games

Every touch is saved with its time, so a round can be replayed exactly. **Play** adapts the level from 1 to 5. **Measure** uses one fixed level for all children.

| Key | Name | Skill | Numbers it reports |
|---|---|---|---|
| `memory` | Memory Match | Remembering | Pairs found, turns, missed a pair already seen, time to first touch |
| `day` | Day Builder | Order of the day | Right at first try, wrong touches, hints, longest step |
| `bubbles` | Bubble Pop | Aiming | Popped, missed touches, time to pop, distance from the centre |
| `stars` | Star Catcher | Waiting, then acting | Stars missed, clouds touched, reaction time and its spread, touches too fast |
| `listen` | Listen and Find | Listening | Right, repeats asked for, answer time |
| `story` | Story Time | Telling a story | Parts told, parts in order, time spent telling. A grown-up marks it |
| `look` | Look Where? | Following eyes | Right, choices, answer time |
| `copy` | Copy Cat | Copying moves | Copied, partly copied, time to start. A grown-up marks it |
| `switch` | Switch It | Changing rules | Right, wrong after a change, slowing after a change |
| `rhyme` | Rhyme Train | Sounds in words | Right, repeats, answer time |
| `names` | Quick Names | Naming things | Named wrong or missed, pictures a minute. A grown-up marks it |
| `trace` | Trace Trail | Finger control | Distance from the path, finger lifted, speed and its unevenness |
| `garden` | Grow a Flower | Patience | Flowers grown, let go too early, time to start |
| `mirror` | Face Mirror | Faces and feelings | Faces tried. No right or wrong, no Measure mode, and no picture is saved |
| `letters` | Letter Detective | Letters and sounds | Questions done, touches, right, wrong. A check of 32 questions, Measure mode only |
| `moves` | Move Along | Copying four whole-body moves, and a clap as a fifth in some rounds | Copied, partly copied, moves the camera followed. A grown-up marks it. The camera is optional and saves 13 body points, never a picture |

**Choosing a level in Play:** 85% right or more goes up one, under 50% goes down one, anything else stays. In 10% of eligible rounds chance picks between that level and its neighbours. The rule's level, the level used and its probability are saved. It never happens in Measure, in a first round or after an unfinished one.

Once a model has learned from play on this platform and passed its check, it proposes the level in place of the rule, and another may suggest a break. Neither exists yet: see [ml/own-data.md](ml/own-data.md).

**No game number has been shown to measure a skill reliably yet.** `npm run research:repeat` will test how steady each one is when a child plays again within 30 days.

## Questions and results

The screening check has three parts: 25 statements for the child's age, games with the camera, and naming 8 pictures aloud. The statements cover being with others, talking, attention, learning, moving and lost skills, with five answers from Agree to Disagree. They were written for this project from the signs that health organisations publish. They are **not** M-CHAT-R/F or any other tested tool. Sources, terms and rules: [screening.md](screening.md).

A full answer that raises a concern counts 2, a slight one 1.

| Answers | Advice |
|---|---|
| 5 or more in one area, 10 or more in all, or any sign of lost skills | Please see a clinician |
| Anything less, but not nothing | Talk to a clinician |
| Nothing, and all answered | No concerns in these answers |
| Nothing, but some skipped | No result |

The limits are careful guesses, not a result of a study. **The advice comes from the answers alone.** Camera rounds and recordings are kept beside it for the professional, who also sees what the models noticed. A new set of answers with more concerns than the one before says so. There is no combined score.

## Architecture

One Node process serves the app's API, `/api/v2`, which stores data in Supabase Postgres (Mumbai) and sounds in private storage. Sign-in is Supabase Auth, with an authenticator app as second step for professionals. The server acts as a restricted database role, and Postgres checks every query against row rules. Video goes directly between the two devices.

React 19, Vite 7, Tailwind 4, Express 5, Drizzle, Zod, Node 22.18 or newer. Details and diagrams: [architecture.md](architecture.md).

## Data

35 tables in the schema `app`: people, consents, areas, answers, games, typed stories, speech, model notes, plan, visits, community and an audit log. Each is explained in [data-model.md](data-model.md).

- Names are kept apart from everything else, and only the birth month is stored.
- Sounds are deleted after 180 days. A deleted record is gone after 14 days.
- The research export (format 3) leaves out names, dates, typed words and sounds, and keeps each family in either training or testing for good.

## Security and privacy

- A professional needs two-step sign-in, the family's open link, a current clinic role and consent to care, all at once.
- The family sees who opened the record.
- The page may load only its own code and talk only to our server and the sign-in service. The body tracker for Move Along runs in the page, so no camera picture leaves the device.
- Model notes are written only by the server's own job and read only by professionals linked to the child. Notes from speech need the family's consent to voice, notes from movement their consent to the camera.
- Unsent rounds and half-filled forms are encrypted on the device.
- Backups are encrypted and checked by restoring them.
- Automatic tests call every route as every kind of person and try the same against the database directly.

**Weak spots known today:** no outsider has tested the security; the old VAPID and TURN keys were once public and must be replaced; registration numbers of professionals are not checked. See the [risk file](safety/risks.md) and the [breach plan](safety/breach-plan.md).

## Machine learning

A tournament for each skill: several model families get the same data and split, and one winner serves that skill, if it also works on a study it has never seen. Attention was run first and no model passed. Touch was second, and its winner is not exact enough to use. Dyslexia reading was third, for research only. Story was fourth: its winner was level with the simple models on new children. Speech sounds were fifth: the winner held up on new speakers and new children. Movement was sixth: its winner names the activity, not how well it was done. The speech test on children in therapy, with PERCEPT-R, is still to run.

A second round asked sharper questions, with a target of 90% macro accuracy (the average of the share of each class named correctly). Speech, movement and touch reached it on their locked tests. Dyslexia from language games and ADHD from EEG did not. No winner has yet held up on a second study: attention fell to 46% and speech to 53%. Speech was then trained again with speakers of that second study.

A third round looked for what the platform lacked: a dyslexia model for tablets (75% on new children, under the 80% minimum) and eye tracking with an ordinary camera (76% on new people, under the minimum, in the app as advice only).

A fourth round added GazeCapture (1,468 people on phones and tablets) to the eye tracking. The model of round three stays the winner, so nothing changed in the app.

**Since 27 December 2026 seven heads run in the app,** as hints for a child's professionals and never for the family. A head counts for the one-line summary when its model was right for at least 75% of people it had not learned from, by its lowest result. Speech (76% in cross-validation on 12 adults of a second study, 87% on 125 new speakers of the first), movement (85% in cross-validation, 93% on only 8 new children, without the turns that ask for clapping) and touch with drags (90% and more) count. Touch from taps alone (71%) is advice only. Story (76%, too close to the line), dyslexia (68% in cross-validation on tablets, 75% on new children) and attention (46%) are advice only. So is looking: 76%, but very wrong for one adult without any sign of it. Looking uses the webcam on a computer to say how long a child looked at the game. Each note says what the model learned from and where it is weak. How each head gets its input is in [ml/architecture.md](ml/architecture.md#how-the-heads-run-in-the-platform).

| Speech dataset | Speakers | Recordings | Hours |
|---|---|---|---|
| PERCEPT-R | 281 | 105,232 | 32.47 |
| speechocean762 | 250 | 5,000 | 5.6 |
| UltraSuite | 86 | 14,456 | 37.28 |
| **Total** | **617** | **124,688** | **75.3** |

Only public datasets are used, because there is no clinic partner. The paper would ask whether a child speech scorer still works on children and recordings it was not trained on, and whether it knows when not to answer. Everything else is in [ml/architecture.md](ml/architecture.md).

## Numbers

### Models

**The heads are in the app as hints for professionals. None is ready to judge a child,** and the numbers below are why.

Attention tournament, 25 December 2026: can reaction times and mistakes tell children with an ADHD label from children without one? Five models were compared, and logistic regression won because close scores go to the simpler model.

| Logistic regression | Study it learned from | New study (locked test) |
|---|---|---|
| Children | 79, of whom 35 with ADHD | 61, of whom 26 with ADHD |
| AUROC, where 0.50 is guessing (95% interval) | 0.75 (0.63–0.85) | 0.53 (0.38–0.68) |
| Accuracy | 71% | 61%. Always saying "no ADHD" gives 57% |
| Sensitivity (children with ADHD found) | 51% | 38% |
| Specificity (children without ADHD cleared) | 86% | 77% |

The other four scored 0.50 to 0.53 on the new study. Never quote the 0.75 without the 0.53. The full account is in the [attention report](ml/attention/report.md).

Touch tournament, 25 December 2026: can taps and drags tell whether a child is 3, 4, or 5 to 6 years old? Random forest won narrowly, by the rule that prefers the simpler model.

| Random forest | Development | Locked test (new children, same study) |
|---|---|---|
| Children | 66 | 23 |
| AUROC, where 0.50 is guessing (95% interval) | 0.73 (0.65–0.80) | 0.71 (0.56–0.83) |
| Accuracy, where guessing is about 33% | 55% | 52% |

It separates the youngest from the oldest, but not 4-year-olds (0.49). The more useful result is the table of typical values by age: on a phone, the middle distance of a tap from its target falls from 32 pixels at age 3 to 18 at age 5–6. The full account is in the [touch report](ml/touch/report.md).

Dyslexia reading tournament, 25 December 2026, research only: can eye movements during reading tell children with dyslexia from children without it? The data are 70 Czech children aged 9–10 (ETDD70, by Dostalova and others). Logistic regression won.

| | Development | Locked test (new children, same study) |
|---|---|---|
| Children | 52, of whom 26 with dyslexia | 18, of whom 9 with dyslexia |
| Logistic regression, AUROC (95% interval) | 0.94 (0.88–0.99) | 0.78 (0.52–0.95) |
| Reading time only, AUROC (95% interval) | 0.95 (0.87–1.00) | 0.89 (0.70–1.00) |
| Logistic regression, accuracy, where guessing is 50% | 88% | 67% |

Timing the reading did as well as tracking the eyes. Never quote the 0.94 without the 0.78. The full account is in the [dyslexia report](ml/dyslexia/report.md).

Story tournament, 25 December 2026: can a model score how well a child's told story is built, as closely as a second trained person would? The data are typed stories of US children aged 5 to 9 (Automated Narrative Analysis, by Gillam, Jones and Fox). Fine-tuned BERT won. The score is the weighted kappa, which measures agreement with the first rater: 0 is luck, 1 is perfect.

| Weighted kappa (95% interval) | Development, 330 children | Locked test, 83 new children, same study | The 50 locked stories an expert also scored |
|---|---|---|---|
| BERT | 0.59 (0.55–0.62) | 0.49 (0.38–0.58) | 0.45 (0.31–0.58) |
| Logistic regression | 0.52 (0.48–0.56) | 0.48 (0.38–0.56) | 0.46 (0.34–0.57) |
| The expert, a second human | | | 0.59 (0.47–0.68) |

Never quote the development 0.59 without the 0.49. The 0.92 published in 2019 for BERT on this data was not reproduced, and the reason is not known. The full account is in the [story report](ml/story/report.md).

Speech sounds tournament, 26 December 2026: when someone reads known words, can a model tell which sounds were said wrongly? The data are 250 Mandarin speakers reading English (speechocean762, by Zhang and others). The recogniser match won: a public speech recogniser followed by logistic regression.

| Recogniser match | Development | Locked test, new speakers | The children among them |
|---|---|---|---|
| Speakers | 125 | 125 | 64 |
| AUROC, where 0.50 is guessing (95% interval) | 0.92 (0.91–0.94) | 0.92 (0.90–0.93) | 0.91 (0.89–0.93) |
| Wrong sounds found | 49% | 45% | 38% |
| Flags that are right | 50% | 37% | 24% |

Never quote the 0.91 without the 24%. These are second-language readers, not children in speech therapy, and trained listeners were far better. The full account is in the [speech report](ml/speech/report.md).

Movement tournament, 26 December 2026: can upper-body movement tell whether a child is taking turns, imitating or sharing attention? The data are autistic children aged 2 to 6 in therapy (DREAM, by Billing and others). The temporal CNN won by the tie rule.

| | Development | Locked test (new children, same study) |
|---|---|---|
| Children | 42 | 14 |
| Temporal CNN, AUROC (95% interval) | 0.82 (0.80–0.85) | 0.84 (0.79–0.88) |
| Logistic regression, AUROC (95% interval) | 0.81 (0.78–0.83) | 0.84 (0.80–0.89) |
| Temporal CNN, balanced accuracy, where guessing is 33% | 67% | 69% |

It names the activity, not how well it was done. The data is non-commercial and share alike (CC BY-NC-SA 4.0), and so is everything made from it. The full account is in the [movement report](ml/movement/report.md).

Round two, 26 December 2026, by macro accuracy, where guessing between two classes gives 50%:

| Question | Winner | Development | Locked test | What to remember |
|---|---|---|---|---|
| [Which sounds were said wrongly?](ml/round-2/speech-in-context/report.md) | Sequence network (GRU) | 91% | 91%, and 88% on children | Round one: 85% and 83%. Only 26% of flags are right. The locked speakers were used twice |
| [Which of 11 moves is it?](ml/round-2/movement-named-moves/report.md) | Logistic regression | 85% | 91% | Only 8 locked children. Non-commercial data. A small transformer reached 96% |
| [Child of 3 to 6, or adult?](ml/round-2/touch-child-or-adult/report.md) | Logistic regression | 95% | 31 of 31 people | Quote the 95%. Says who plays, not how able a child is |
| [Dyslexia, from language games?](ml/round-2/dyslexia-games/report.md) | Logistic regression | 79% | 80% | 57% on tablets. 70% from the game answers alone. Spanish only |
| [ADHD, from EEG?](ml/round-2/attention-eeg/report.md) | EEGNet | 78% | 70% | 30 locked children. For the paper only |

Every model, figure and table is in [ml/results.md](ml/results.md).

### Software, measured on 28 December 2026

| What | Result |
|---|---|
| Server tests (94 unit, 50 database, 56 API) | 200 of 200 passed |
| Scenarios: 52 made-up children, nine kinds of person, and worst cases through every feature | 1,850 of 1,850 as expected. The longer run of 27 December, with rows from public studies, real voices and the old demo: 2,161 of 2,161. See the [platform test](testing/README.md) |
| Browser tests, on desktop and phone, with automatic accessibility checks (WCAG 2.2 AA) | 72 of 72 passed, on a Windows laptop with Edge. All tests also pass on GitHub (commit `ebc215e`) |
| API routes, each called as every kind of person | 69 |
| Tables, each with access rules | 35 |
| Test restore of the development database | 169 rows came back the same. There were no recordings to restore |

These numbers say the software does what it was built to do. They say nothing about whether it helps children, or whether a model is right about them: most of the scenarios are made up.

## Decisions

| Decision | Why |
|---|---|
| Postgres on Supabase instead of SQLite | Row rules in the database, sign-in and private files in one free service with a region in India |
| Access rules in the database, not only in the code | A forgotten check in a route cannot open a record |
| One app, old demo removed | Two apps confused people, and the older one had weaker protection |
| Visitors get the real app on a database in memory | They see what families see, under the same access rules, and no real record can be touched |
| Families may add and end their own goals, not a professional's | Families without a therapist can use the plan, and a therapist's plan stays theirs |
| The 40/30/30 score of the old demo removed | It mixed camera and answers with weights nobody had tested |
| The camera and the recordings never change the advice of the screening check | No model has been tested on children in this app, and mixing them in would be the old untested score again |
| Own statements instead of a published questionnaire | The published ones may not be reworded, given other answers or put in an app without permission |
| Areas added as packs on one child profile | A child can have several difficulties at once |
| New areas locked until a specialist approves | Wrong advice could harm |
| No scores and no comparison between children | The games are untested, and a number would be read as a diagnosis |
| Games rebuilt from saved events | The replay and the numbers cannot disagree |
| Chance levels in 10% of Play rounds | Otherwise nobody could learn which level would have suited better |
| Which games were shown is saved | A skipped game looks different from one never seen |
| Public datasets only | There is no clinic or hospital partner |
| One model per skill, no "disorder score" | No public data supports such a score |
| No ADHD score, risk or label in the app | The attention models failed on a new study, and EEG reached only 70% on new children |
| Only models that were right for at least 75% of new people count for the summary | Pranay's decision of 27 December 2026, first 80% and the same evening 75%. The tournaments' own minimum of 80%, fixed before training, did not change. The others may add a remark to other heads and to the summary and never raise it alone. The numbers are in `server/models/accuracy.ts` |
| Model notes go to professionals, not families | A hint from a weak model needs someone who can check it |
| The trained files stay out of the repository | Several come from data that may not be passed on, and a file is checked against its own worked examples when the server starts |
| Play-data models are trained on the cloud, by schedule, and held back unless they pass a check | No training on a personal computer, and a model no better than the hand-written rule should not replace it |
| No "touch age" in the app | The touch models guess the age group right only about half the time |
| No dyslexia score or label in the app | One winner needs an eye tracker. The others learned from Spanish-speaking children and are right about three times in four |
| No language disorder score or label in the app | The story data has no diagnosis, and the model agreed with the rater less than a second human did |
| No model tells a child that a sound was wrong | Only 24% of the first speech model's flags on children were right, and 20% of the second's |
| The movement model is for research and demo only | Its data is treated as non-commercial, and it names the move, not how well it was done |
| The child-or-adult touch model may only flag a round | It knows who is probably playing, not what a child can do |
| Voices stay out of research exports | A voice can identify a child, so families would be asked again |

## What is left

**Before a real family joins** (full list in [running.md](safety/running.md#before-the-first-real-family)):

- Have a clinician review the statements and limits of the screening check, or replace them with a tested tool, which needs a licence.
- Reviews by a clinician, a speech therapist, an occupational therapist, a lawyer and a Hindi expert.
- Paid hosting in India with backups, email sending, and a relay server for video.
- The old VAPID and TURN keys, which were once public, switched off where they were made, and the website of the old demo taken down.
- A penetration test by outsiders, then a small pilot.

**For research:** an ethics committee's approval, and a study of how steady the game numbers are.

**For machine learning:** check with a real camera whether Move Along names the moves a person really makes (so far only the steps of the screening check were gone through with one), and try the speech service with real children's recordings, real play data before any play-data model can be trained, a review of the results of all rounds, then a free PhonBank login through a faculty adviser for PERCEPT-R, which has children in speech therapy. The first check there is that no person sits on two sides of the split.

## Words to use

| Say | Not |
|---|---|
| Screening check, untested | Tested screening tool, diagnosis |
| Answers raise a concern | High risk, positive |
| What happened in the round | Score |
| Practice feedback | Diagnosis, detection |
| Professional, clinician, therapist | Doctor, unless they are one |

## Change log

| Date | What changed |
|---|---|
| 29 December 2026 | Ready to be hosted on AWS: a setup script, the web server's settings, the steps, and a deploy from GitHub after the tests pass, which stays off until it is connected. The server is made for demos: it is started by hand, stops itself when nobody uses it, and costs about a dollar a month while stopped ([deploy/aws](../deploy/aws/README.md)). Tried from start to finish on an Ubuntu 24.04 machine with a stand-in for Supabase, not yet on AWS. One fault fixed: behind a web server all visitors shared one request limit, so only 20 people an hour could look around |
| 29 December 2026 | The checks made for the two papers added with their plans, code and results ([paper-checks](ml/paper-checks/README.md)): the dyslexia games moved between computers and tablets, and the EEG models with labels swapped between children. With swapped labels and the same children in training and test, a random forest still reaches 98% macro accuracy, and 49% when the children are kept apart, where 50% is guessing. Nothing changed in the app |
| 28 December 2026 | The browser tests failed on GitHub because "Start" also matched another button whose name contains that word. They now ask for the exact name. Only three test files changed, nothing in the app |
| 28 December 2026 | Pranay went through the whole screening check with a real webcam. That shows the steps work with a real camera. It does not show how often the models are right |
| 28 December 2026 | A label corrected in the tables of round five: the second attention study had 61 children, not 45. No result changed |
| 28 December 2026 | Three old interview guides about the first demo removed from the archive |
| 28 December 2026 | A recording that is too short now gets a plain message instead of a general error |
| 28 December 2026 | The speech service installs and starts with one command and needs about 0.9 GB of memory instead of 1.65 GB, with the same accuracy on new speakers (87.35% before and now; 79.11% and 78.98% on the second study, [report](ml/speech-memory/report.md)). On processors without 16-bit sums of their own it is about 20 times faster than before. A page and a command try every model without an account ([model check](../tests/model-check/README.md)). The documents brought up to date |
| 28 December 2026 | Screening check in three parts: 25 statements for each of three ages with five answers from Agree to Disagree, games with the camera after a check that the child is in the picture, and 8 pictures named aloud in English or Hindi. It takes the place of the ten yes or no questions; old results can still be read ([screening.md](screening.md)). **Migration 0014 is new, so run `npm run db:migrate`.** |
| 28 December 2026 | Packages with known security faults updated, among them Vite, Express's parts, React Router and Nodemailer (8 to 11). `npm audit` finds none in what the server and website use. Four moderate ones stay in the migration tool `drizzle-kit`, which only runs on a developer's computer |
| 28 December 2026 | One app: the old demo is gone and `/` opens the app. New in the app: looking around without an account, ideas for home ordered by the newest answers, the child's day in pictures, a look at the last 7 days, the number of answers that raise a concern over time, a patient list that puts the most pressing first, and goals that a family adds for itself. **Migration 0013 is new, so run `npm run db:migrate`.** Left out on purpose: the camera attention score, comparing children with one another, the shared clinician code, uploading families from a file, push messages and likes |
| 27 December 2026 | Platform test: every feature, condition, role and model tried with tables of cases ([report](testing/README.md), `npm run test:scenarios`). Eleven bugs fixed. The most serious: a professional could be booked twice for the same time. **Migration 0012 is new, so run `npm run db:migrate`.** Broken requests get a plain answer, a phone held sideways is read as a phone, very long rounds are saved as stopped early, typed practice words are read only by a voice on the device, long names wrap, and the old demo sends no email without its own mail server |
| 27 December 2026 | Faults fixed in the old demo: a family could write into another family's record, posts waiting for a check could be read by anyone, the reminders page and three timed jobs failed, and visits could be booked in the past. 15 new tests cover them and run with `npm test` |
| 27 December 2026 | Only models at 75% or more on new people count for the summary, from one table in the code: story moved to advice only, and so did touch from taps alone. Speech fell to 53% on another study, was trained again with 12 of its speakers, and counts with 76%. Tests on other studies are in `docs/ml/external-validation/`. Movement was trained again with varied copies of its clips, and Move Along (now version 2) adds a turn to a round with a clap, because the model cannot tell clapping, and story got word counts beside its measures (`docs/ml/round-5/`). All models side by side: `docs/ml/README.md`. The play-data models were compared with other methods and improved: a child's own habits as inputs, a small tournament between kinds of model, an ability model for the level, better rules for lopsided numbers. Eye tracking round four added: no change in the app. Development computers now use Node 24, like the checks on GitHub |
| 27 December 2026 | Wording corrected in the ML reports, their scripts and the results page, after checking published papers: EEG attention, named moves, dyslexia games. No score changed |
| 27 December 2026 | Camera eye tracking is in the app as a seventh head, looking, advice only: Star Catcher, Letter Detective and Look Where? can follow the eyes on a computer after nine dots. Checked on the cloud with 4,011 real face pictures: the app matches the training code. New consent text for the camera (version 4). The touch head uses the model for taps and drags together when both games were played in one sitting. `npm run pose:files` refused Google's real files because of two empty bytes at their start; it now accepts them |
| 27 December 2026 | Fixes after a run with the real models: voice recordings skip the browser's sound clean-up; attention marks only the least steady tenth; Trace Trail (now version 2) opens its Measure round with two straight lines for the touch model; no reading note on a phone; the therapist's review card shows which sounds to listen to first |
| 27 December 2026 | The check of the play-data models on made-up children is saved in `docs/ml/own-data-check/`, and the results page lists round three and which model each head uses. Browser tests are silent: they no longer read the games aloud on the machine they run on |
| 27 December 2026 | All six heads run in the app as hints for professionals, with attention and dyslexia advisory only. Two new games (Letter Detective, Move Along), typed stories, the Model notes page, a speech scoring service. Round three added (dyslexia on tablets, camera eye tracking). The models that learn from the platform's own play, their checks and a scheduled cloud run are written and tested on made-up children |
| 26 December 2026 | Second round of five tournaments added with reports, figures and tables: speech in context, named moves, child or adult, dyslexia games, EEG. None is used in the app |
| 26 December 2026 | Speech sounds and movement tournaments run and their reports, figures and tables added. Neither is used in the app |
| 26 December 2026 | Story tournament (run on 25 December) added with its report, figures and tables. Not used in the app |
| 25 December 2026 | Dyslexia reading tournament run and its report, figures and tables added. Research only |
| 25 December 2026 | Touch tournament run and its report, figures and tables added. Not exact enough to use |
| 25 December 2026 | Attention tournament run and its report, figures and tables added. No model passed |
| 25 December 2026 | Old demo moved into its own folders, old documents archived, unused files removed, these documents written. Two faults fixed in the demo: opening `/appointments` directly showed the sign-in page, and quick visitors got empty pages |
| 25 December 2026 | Chance levels and games shown are saved (`548b6a3`) |
| 25 December 2026 | Video visits, reminders, sign-off, timeline, ID checks, backups, research export, safety documents (`e4bd459`) |
| 25 December 2026 | New design, one question at a time, strict page rules, encrypted drafts (`309a928`) |
| 24–25 December 2026 | New database and API, 14 games, speech therapy, plans, visits, community, Calm Mode, record deletion |
| March 2026 | Old demo, version 2 |
| January 2026 | First prototype |
