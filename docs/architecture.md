# Architecture

How the parts of Neurobridge fit together. For every table see [data-model.md](data-model.md), for the models see [ml/architecture.md](ml/architecture.md).

## The whole system

```mermaid
flowchart LR
  subgraph Browser
    P[Signed-in app<br/>src/portal, at /app]
    D[Old demo<br/>src/demo, at /]
  end
  subgraph Server[One Node process: server/index.js]
    A[Signed-in API<br/>/api/v2]
    J[Jobs<br/>deletions, reminders]
    O[Demo API<br/>/api/v1 and older paths]
  end
  subgraph Supabase
    U[Sign-in service]
    G[(Postgres<br/>schema app)]
    F[(Private files<br/>bucket recordings)]
  end
  P -- email, password, second step --> U
  P -- signed token --> A
  A -- as role app_server --> G
  A --> F
  J --> G
  J --> F
  J --> M[Email server]
  P <-. video and sound, encrypted, device to device .-> P2[The other person's browser]
  D --> O --> S[(SQLite)]
```

The browser never talks to the database. It signs in with Supabase, then sends the signed token to our server, which checks it with Supabase's public keys.

## Two apps in one repository

| | Signed-in app | Old demo |
|---|---|---|
| Address | `/app` | `/` |
| Page file | `app.html` | `index.html` |
| Website code | `src/portal/` (TypeScript) | `src/demo/` (JavaScript) |
| Server code | `server/api/`, `server/database/` | `server/demo/` |
| API | `/api/v2`, 67 routes, [openapi.json](openapi.json) | `/api/v1` and older paths |
| Data | Supabase Postgres | SQLite file `server/neurobridge.db` |
| Protection | Personal accounts, second step, database rules, strict page policy | Shared demo user. Made-up details only |

They share three things: the ten practice questions (`server/screening/`), the base stylesheet (`src/index.css`) and the server address (`src/config/api.js`). The demo must be switched off or moved before real families join.

## Folders

```text
app.html, index.html        The two web pages
src/portal/                 Signed-in app: pages/, games/, texts in en.ts and hi.ts
src/demo/                   Old demo
server/index.js             Starts everything
server/api/                 Routes, sign-in check, video introductions, API description
server/database/            Tables, migrations, backups, deletion, owner's commands
server/research/            Research export, repeat-test numbers, rows for training
server/models/              Reads the trained model files and writes model notes
models/                     Where the trained files go. Not in the repository
ml/speech_service/          Small Python service that scores speech recordings
ml/own_data/                Training code for the models that learn from play here
server/screening/           The ten practice questions and their scoring
server/jobs.ts, email.ts, files.ts   Background work, email, private file storage
server/demo/                Old demo's server
tests/unit, database, api   Tests without a browser
tests/portal, tests/demo    Browser tests for each app
tests/scenarios/            Tables of cases sent through the whole platform. Results in docs/testing/
docs/                       These documents; docs/archive/ holds the old ones
```

## One request, step by step

1. The app calls, for example, `GET /api/v2/children/:childId/speech` with the token.
2. `server/api/auth.ts` checks the signature, sender, audience and expiry. Anonymous sign-ins are refused.
3. `server/api/index.ts` checks the body against the route's Zod schema. Unknown fields are refused.
4. `asCaller` in `server/database/session.ts` opens a transaction, states who is asking and whether they passed the second step, and switches to the restricted role `app_server`.
5. Postgres applies the row rules to every query. A record the person may not see answers 404, exactly like one that does not exist.
6. Reading a child's record writes a line to the audit log. Changes are written there by database triggers.

If a route forgets a check, the database still refuses.

## Who can see a child

- **A guardian** sees and changes the child's record, decides on consents and chooses professionals.
- **A professional** needs all four at once: two-step sign-in, an open link from a guardian, a current clinic role, and the family's current consent to care. Ending any of them closes the record at once.
- **A clinic admin** manages staff and gains no access to children from that role.
- **A moderator** sees community posts, not records.
- **The platform owner** holds the database keys, so uses commands on their own computer, not the app.

The server role can never delete rows in the tables, and can change only named columns. Deleting a record is a job with a 14-day wait.

## Security on the page and the device

- `/app` has a Content Security Policy written at build time: only its own files, and connections only to our server and the sign-in service. It allows WebAssembly, which the body tracker of Move Along needs, and nothing else that runs code from text.
- Half-filled forms and unsent game rounds are encrypted on the device (AES-GCM, with a key the page cannot read out). Forms disappear when the tab closes or the person signs out.
- Nothing about health goes in the address bar; addresses hold only random ids. Referrers are switched off.
- Requests are limited: 600 a minute for each internet address on `/api/v2`, 300 on the demo.

## Games

Each game in `src/portal/games/` is a pure function of a seed, a level and a list of events. `engine.ts` replays the events to rebuild the round exactly, so the therapist's replay and the numbers come from the same code.

- **Play** adapts the level: 85% right or more goes up, under 50% goes down. In 10% of eligible rounds chance picks a nearby level, and its probability is saved for later study.
- **Measure** always uses the same level, so rounds can be compared.
- A round waits encrypted on the device until the server has it. Sending twice adds nothing, because the browser makes the id.

## Models

Seven trained models ("heads") read what the app saved and write notes for the child's professionals. Their files hold only numbers and live in the folder `models/`, outside the repository. `server/models/portable.ts` reads them at start and recomputes the worked examples in each file, and refuses a file whose examples come out differently. `server/models/score.ts` runs a moment after a round, recording or story is saved and again every ten minutes. Speech is the exception: its model needs Python, so the server sends the recording to the small service in `ml/speech_service/` (`SPEECH_MODEL_URL`).

A model counts for the one-line summary only if it was right for at least 75% of people it had not learned from, and its lowest result counts. The accuracies are one table, `server/models/accuracy.ts`, and moving a model means changing its number there. Today speech, movement and touch count. Story, attention, looking and dyslexia are advisory, and so is touch when it has only taps to go on: `summarise` in `server/models/heads.ts` lets them add a remark and never more. Families get no model notes.

Move Along follows the body in the browser (MediaPipe Pose, files fetched once with `npm run pose:files`) and saves 13 points ten times a second, never a picture.

Star Catcher, Letter Detective and Look Where? can follow the eyes on a computer, when the family agreed to it and a grown-up ticks the box. `src/portal/gaze.ts` finds the face (MediaPipe), cuts out both eyes and asks our small network (ONNX Runtime) for a point on the screen, up to 15 times a second. Nine dots before the round correct that point for this child and this screen (`src/portal/gaze.logic.ts`). One place a second is saved as a `look` event. The server turns the looks into the note of the head "looking". The sums mirror the training code in `docs/ml/round-3/gaze-webcam/code`, and a unit test runs the network's worked examples when its file is there. A better model only has to offer the same `read`.

Models that learn from the platform's own play do not exist yet. When their files do, `GET /models` hands their numbers to the app, which uses them with the games' own rules (`src/portal/games/own.ts`): to propose a level, to suggest a break, and to compare a round with earlier ones and with children of the same age. Training is a scheduled run on GitHub, see [ml/own-data.md](ml/own-data.md).

## Speech

A therapist makes a practice list. The browser records one word, sentence or story at a time and warns when it is too quiet, too loud or noisy. The sound goes to private storage and the facts about it to Postgres. A therapist listens and marks it. A daily job deletes sounds after 180 days. The speech model may point the therapist to sounds worth hearing again (see [Models](#models)). It never marks a recording.

## Video visits

The devices connect directly with WebRTC. The server passes only the introductions (`server/api/calls.ts`), keeps them in memory and records nothing. So all calls must reach **one** server process. Strict networks need a relay, which is not set up yet.

## Background jobs

| Job | How often |
|---|---|
| Delete sounds past 180 days | Daily and at start |
| Delete records 14 days after a guardian asked | Daily and at start |
| Send visit reminders to people who switched them on | Every 15 minutes, only when email is set up |
| Write model notes for what is new | A moment after each save, and every 10 minutes |
| Train the models that learn from play (GitHub, not the server) | Mondays, once its settings exist |

## Technology

| Part | Used |
|---|---|
| Website | React 19, Vite 7, Tailwind CSS 4, TanStack Query, react-i18next |
| Server | Node 22.18 or newer, Express 5, Zod 4, Drizzle |
| Data and sign-in | Supabase: Postgres 17 in Mumbai, Auth with authenticator-app second step, private storage |
| Tests | Node's test runner, PGlite (Postgres in memory), Playwright, axe |
| Old demo only | SQLite, Socket.IO, Phaser 3, MediaPipe, TensorFlow.js toxicity filter |

## Known limits

- One server process, because calls and request limits are kept in memory.
- Video calls ask Google's address lookup server (STUN) for each device's internet address, unless `STUN_URLS` names another one or a relay is set. Google then sees that address, but nothing of the call.
- On a device without a voice of its own, the browser may send a game's fixed words to its maker's server to be spoken. Words a professional typed are never sent.
- The reading model depends on how fast a child plays, and the usual speed in our game is not known yet. Nothing noted does not mean no difficulty.
- The old demo says at registration when an email already has an account, so a stranger can find out who has one.
- Free hosting has no backups and can fall asleep.
- Anyone holding the database owner's address gets past the row rules, so it must stay on the server.
- See the [risk file](safety/risks.md) for the rest.
