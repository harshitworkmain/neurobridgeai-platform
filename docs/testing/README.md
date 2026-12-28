# Platform test of 27 December 2026

Every feature of Neurobridge was fed with tables of cases, and what came out was compared with what the written rules say should come out. This page says what was tried, with which data, what was wrong and is fixed, and what nobody has tested yet.

> **What a pass means.** Most of these children are made up. A pass shows that a feature does what it was built to do. **It does not show that a model is right about real children**, and nothing here is a clinical test. How often each model is right on real people it had not learned from is in [Machine learning](../ml/README.md).

Contents: [Result](#result) · [The data](#the-data) · [The 52 children](#the-52-children) · [Each condition](#each-condition) · [Each feature](#each-feature) · [Each kind of person](#each-kind-of-person) · [Each model](#each-model) · [Bugs found and fixed](#bugs-found-and-fixed) · [Not tested](#not-tested) · [Run it again](#run-it-again)

> This report is about the run of 27 December 2026. On 28 December the older demo was removed and its missing parts moved into the app. The shorter run after that, without public rows, real voices and the demo, gave 1,840 of 1,840, with 197 server tests and 66 browser tests passed. The files in `results/` are from 27 December.
>
> Later that day the [screening check](../screening.md) took the place of the ten questions, and the tables in `tests/scenarios/data` now fit it. That run gave 1,850 of 1,850, with 200 server tests and 72 browser tests passed. The rules were checked again: every way to answer or skip one area, in all three sets, and 90,000 made-up sets of answers across all areas. The browser tests go through all three parts with a made-up body, made-up eyes and the browser's test microphone. **No real child, camera or voice has gone through the check.**

## Result

| Suite | As expected |
|---|---|
| Scenarios: tables of cases sent through the whole platform | 2,161 of 2,161 |
| Server tests (93 unit, 50 database, 48 API, 17 older demo) | 208 of 208 |
| Browser tests of the signed-in app, each on a computer and a phone, with automatic accessibility checks | 62 of 62 |
| Browser tests of the older demo | 25 of 25 |

The first full run was not clean: 2,107 of 2,152 scenario checks. Some of the misses were mistakes in the test program itself. The others were real bugs, listed [below](#bugs-found-and-fixed). The table shows the last run, from the beginning, on the corrected version.

![Checks by area, all as expected](figures/1_checks_by_area.png)

## The data

| Table | Rows | Kind |
|---|---|---|
| [children.csv](../../tests/scenarios/data/children.csv): age, condition, screen, answers, how the child plays, a told story | 52 | Made up |
| [access.csv](../../tests/scenarios/data/access.csv): nine kinds of person on every route about a child | 414 | Made up |
| [visits.csv](../../tests/scenarios/data/visits.csv): good, impossible and clashing visits | 20 | Made up |
| [practice.csv](../../tests/scenarios/data/practice.csv): home practice on ordinary and odd days | 11 | Made up |
| [odd-rounds.csv](../../tests/scenarios/data/odd-rounds.csv): the worst rounds we could think of, for each model | 26 | Made up, worst case |
| [stories.csv](../../tests/scenarios/data/stories.csv): 5,000 characters, one word 1,000 times, other alphabets | 25 | Made up, worst case |
| [advice.csv](../../tests/scenarios/data/advice.csv): which model counts for the summary | 12 | Rule |
| Children's typed stories (Automated Narrative Analysis, USA) | 413 | **Real** |
| Reading games: only people the reading models never learned from (Rello and others, Spain) | 1,008 | **Real** |
| Reaction times of children with and without ADHD, from the second study (OpenNeuro ds005899) | 124 | **Real** |
| Finger marks of children and adults (Vatavu and others) | 473 | **Real** |
| Recordings: three speakers, each in three sound formats (speechocean762) | 9 | **Real** |

The real rows stay out of this repository, because their licences do not let everyone pass them on. `tests/scenarios/public.py` makes the tables from the downloads. Part of the stories and finger marks belong to people the models learned from, so **no accuracy may be read from this run**.

The rules were also checked for every possible input where that can be done: all 59,049 ways to answer or skip the ten questions, and the activity suggestions for all 1,024 complete sets of answers.

## The 52 children

Each child got a family account, consents, the ten questions, up to 16 games in Measure mode played touch by touch, a story, a plan, a summary and a hospital file. The player counts its own right and wrong touches, so the numbers in the app can be compared with what was really done.

![What the app said about each made-up child](figures/2_children_by_model.png)

How to read it:

- **Touch** is the chance that an adult is playing, and orange means "touches like a child". **Attention** is the chance of being among the less steady. **Reading** is the chance that a check is worthwhile. **Story** counts story parts, **Movement** the moves the camera model recognised.
- Grey is right too: the app gives no answer when it should not, and says why. The reading model speaks only for ages 7 to 17, never on a phone, and no model reads a round in which somebody helped.
- **The made-up children with ADHD play unevenly because we made them so.** Orange there shows that the note reaches the page. It is no evidence that the model finds ADHD: on the 124 real people it marked 4 of 54 with ADHD and 8 of 70 without, which is no better than guessing. That is why attention is advice only.
- The made-up children read letters at the pace of the real children in the study, because the first ones were three times as fast and the reading model then found nothing to note. How fast real children play Letter Detective is not known yet, and it changes what the model says. So "nothing noted" must never be read as "no difficulty".
- The movement column uses a stick figure that moves roughly. Its matches say nothing about real bodies.

Full table: [results/children.csv](results/children.csv). Every single check: [results/checks.csv](results/checks.csv).

## Each condition

| Condition | Made-up children | What was checked beyond the ordinary path |
|---|---|---|
| No concern | C01–C05, C44, C49, C50, C52 | One raised answer still says "talk to a clinician". Names in other alphabets, code as a name, a name of 40 letters |
| Autism | C06–C09, C45–C47 | Three raised answers always say "see a clinician", also with questions left open; half a questionnaire never reassures |
| Speech sounds | C10–C12 | Practice lists, recordings, marks, a story in Hindi gets "language" instead of an answer |
| Language | C13, C14 | Stories too short to judge, stories with no part found |
| ADHD | C15–C18, C51 | Uneven and hasty play |
| Dyslexia | C19–C22, C38–C41, C43, C48 | Just under and over seven, just under and over eighteen, phone and laptop |
| Movement, cerebral palsy | C23–C25, C31, C42 | Shaky lines, touches far from the target, a phone held sideways |
| Global delay, Down syndrome | C26, C27, C30, C37 | Slow play, a helper beside the child, a newborn |
| Two conditions at once | C28, C29 | Uneven play together with raised answers or weak reading |
| Hearing loss, stammer, selective mutism | C32–C34 | Short stories, and no story at all |
| The extremes | C35, C36 | Every answer wrong, every answer right and fast |

## Each feature

| Feature | What was tried | Checks |
|---|---|---|
| Practice questions | Every answer pattern; sent twice; without consent | 4 rules and one set for each child |
| Therapy suggestions (older demo) | Every set of answers: which area comes first, how many tasks, how many minutes | 4 rules, 104 plans |
| Games | 16 games on all levels, replay equals the round, the counts equal the player's own, the next level | 2 rules and one set for each child |
| Therapy plan and home practice | 0 to 22 times a week, two on one day, a week ago, tomorrow, a year ago, ended goals | 30 |
| Calendar, visits, video room | 5 to 240 minutes, midnight, 29 February, the past, double booking, cancelling, room opens on time, one reminder only | 33 |
| Speech practice | Lists, recordings, marks, deleting, sound formats, no consent | 16 |
| Computer vision: movement and looking | Body missing, one point, points jumping, camera lost, a child looking away, one look too few | In "worst cases", 51 |
| Community | Hidden until approved, reported, removed | 7 |
| Broken input | 1,393 broken requests to 29 routes: missing, too long, wrong kind, impossible numbers, database code, invisible characters | 31 |
| Daily jobs | Recordings deleted after 180 days, records after 14 days, backup and restore, no name in the research file | 6 |
| Older demo | Screening, plan, games, PDF, upload of families, clinician's list | 317 |

On top of this, every page was opened in English and Hindi, at phone and computer width, as a parent and as a therapist, and looked at. The older demo's pages were opened at both widths.

The rule against double booking was also tried on a real Postgres 16: two visits that already overlapped stayed exactly as they were; a migration made to fail changed nothing; five times 40 bookings were sent at the same moment and each time one succeeded; and a backup with overlapping visits came back the same in a second database.

## Each kind of person

All 44 routes about a child, each tried by nine kinds of person: 396 of 396 as expected.

| Person | Result |
|---|---|
| Guardian, linked professional | Can do what their role allows and nothing else |
| Another family, professional without a link, clinic admin, moderator | Refused everywhere |
| Linked professional who skipped the second step | Refused everywhere |
| Signed in without an account, nobody signed in | Refused everywhere |

Twenty more checks look for ways around: another family's visit, recording or round under one's own child; consent taken back; access ended. Outsiders also get **the same answer about a real child and an invented one** on every route, so an answer never reveals that a child exists.

## Each model

| Model | Counts for the summary | Data that went through it here | What was checked |
|---|---|---|---|
| Speech | Yes | 9 real recordings | Every expected sound gets a chance, in the three formats browsers record |
| Movement | Yes, except claps | Stick figures | An answer or a reason in every worst case |
| Touch | With drags yes, from taps alone no | 473 real rows, made-up children | Right model for phone and tablet, mouse refused |
| Story | No, advice | 413 real stories, 25 worst cases | An answer for each, "language" for others |
| Reading (dyslexia) | No, advice | 1,008 real reading tests | Right model for tablet and computer, age limits |
| Attention | No, advice | 124 real rounds | Marks only the least steady |
| Looking (camera) | No, advice | Made-up looks | At least 20 looks or no answer |

All 2,027 real rows got an answer or a reason. Accuracy, with its limits, is in the [model overview](../ml/README.md).

## Bugs found and fixed

Most serious first. All but the last have a test of their own.

| Was wrong | Now |
|---|---|
| Two families could book the same professional for the same time | Refused in plain words. Database migration 0012 |
| Text with one invisible character (number zero) gave a server error | Refused with a message |
| Broken or very large requests were answered with a page that could show where the code is on the server | A short answer |
| Practice words typed by a therapist could be read aloud by a browser voice that runs on its maker's server | Only a voice on the device reads them |
| A phone held sideways was read by the touch model for tablets | Measured by the shorter side |
| A round of more than 3,000 touches or an hour was refused for good and stayed on the device | It ends as "Stopped early" and is saved |
| The server accepted birth dates from 1890 | From 2000 up to today |
| A child's name longer than a phone is wide pushed three pages sideways | It wraps |
| Older demo: the weekly email never worked | Works for signed-in people, only with a mail server of its own |
| Older demo: the upload of families split names with a comma | Names stay whole |
| Older demo: a family without a result got a bare error on the report page | It says what to do first |

Earlier the same day, before the full run, 15 faults in the older demo were found and fixed. The most serious: one family could write into another family's record.

One mistake was our own: the first version of the double-booking rule told a stranger whether a therapist was busy. The access tests and a second reader both caught it before it left the test machine.

## Not tested

- **Real children, families or therapists.** Nobody has used the app in therapy.
- **Accuracy.** See the note at the top.
- **The camera with a person in front of it.** Movement was tried once with a filmed adult and eye tracking with photographs of adults, both [earlier](../ml/README.md). This run used made-up body points.
- **Children's recordings from speech therapy.** The nine voices are of people reading aloud.
- **Real phones and tablets, Safari and Firefox.** The tests use Chromium at phone and computer size.
- **Sending real emails and push messages,** and video calls between two different networks.
- **The hosted Supabase service itself,** and many people at once. The tests use a pretend sign-in service.
- **The older demo's camera page and word filter.** They load files from the internet that the test machine may not reach. Without the filter the demo uses its word list.
- **Security by outsiders,** and the Hindi by a clinician.

Lint listed 31 style faults that day, all in the older demo. None are left.

## Run it again

```bash
npm run test:scenarios                    # everything, about two minutes
npm run test:scenarios -- calendar plan   # only these parts
node tests/scenarios/make.ts              # writes the tables again after a change in make.ts
python tests/scenarios/figures.py         # draws the two figures again, needs matplotlib
```

It uses databases in memory, never the real one. Without the trained files in `models/` it uses small made-up models, and `results/summary.json` says so. To try single models by hand, with a webcam or your own words, see the [model check](../../tests/model-check/README.md). For the real voices start the [speech service](../../ml/speech_service/README.md) and set `SPEECH_MODEL_URL`; for the real rows set `PUBLIC_DATA` to the folder that `public.py` made.

To add a case, add a line in `tests/scenarios/make.ts` with the result you expect **before** you run it.
