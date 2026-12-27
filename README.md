<div align="center">
  <img src="public/neurobridge.svg" alt="" width="72" />
  <h1>Neurobridge</h1>
  <p><strong>Therapy at home and in the clinic, joined up.</strong></p>
  <p>For families of children with autism, speech and similar difficulties, and the professionals they choose.</p>
</div>

> ⚠️ **Test version.** Use made-up details only, never a real child's. Neurobridge is not a diagnostic tool, and its questions and games have not been tested as one. In an emergency in India, call 112.

![Sign-in page: a parent and child flying a kite on a bridge](docs/assets/welcome.png)

## What it does

- **Sixteen short games** that adapt to the child. Every round can be watched again by the therapist.
- **Speech practice:** the therapist makes a list, the child records it, the therapist listens and marks it.
- **Therapy plan** with goals and small things to do at home.
- **Visits** in person, by phone or by video, with notes and email reminders.
- **The family decides:** each permission is separate, access can end at any moment, and the family sees who opened the record.
- **English and Hindi,** on phones and computers, with a Calm Mode.
- **A moderated community** where nobody sees names.

| Games | Speech practice |
|---|---|
| ![Games page](docs/assets/games.png) | ![Speech practice](docs/assets/speech.png) |

| Therapy plan | On a phone, in Hindi |
|---|---|
| ![Therapy plan](docs/assets/plan.png) | <img src="docs/assets/hindi-phone.png" alt="The app in Hindi on a phone" width="260" /> |

## Try it on your computer

You need Node 22.18 or newer.

```bash
git clone https://github.com/harshitworkmain/neurobridgeai-platform.git
cd neurobridgeai-platform
npm install
cp .env.example .env
```

Start the server and the website in two terminals:

```bash
node server/index.js
npm run dev
```

- <http://localhost:5173> opens the old public demo. It works without any settings.
- <http://localhost:5173/app> opens the signed-in app. It needs a Supabase project for sign-in; the [developer guide](docs/developer-guide.md) explains the settings.

## Documents

| Read | To learn |
|---|---|
| [Master context](docs/MASTER_CONTEXT.md) | Everything in one place: goal, status, numbers, decisions, what is left |
| [User guide](docs/user-guide.md) | How to use the app |
| [Architecture](docs/architecture.md) | How the parts fit together |
| [Data model](docs/data-model.md) | What is stored, and for how long |
| [Developer guide](docs/developer-guide.md) | Setting up, testing, extending, hosting |
| [Platform test](docs/testing/README.md) | Every feature, condition, role and model tried with tables of cases: results, bugs fixed, and what is not tested |
| [Machine learning](docs/ml/architecture.md) | Models, datasets and rules. Seven models give hints to professionals, never a diagnosis |
| [Machine learning results](docs/ml/results.md) | Every training result so far |
| [Safety](docs/safety/running.md) | Running it, [risks](docs/safety/risks.md) and the [plan for a data breach](docs/safety/breach-plan.md) |

## Built with

React 19, Vite, Tailwind CSS, Express 5, Postgres with row rules, Supabase, WebRTC and TypeScript. Tested with Node's test runner, Playwright and axe.

```text
src/portal/   signed-in app          server/api/, server/database/   its server and database
src/demo/     old public demo        server/demo/                    its server
tests/        all tests              tests/scenarios/                tables of cases for the whole platform
ml/           speech service and training code                       docs/   all documents
```

The [old demo](https://neurobridge-app.onrender.com) is hosted on a free plan, so its first page can take about a minute.

## Tested

On 27 December 2026 all 208 server tests, 62 browser tests of the app, 25 of the older demo and 2,161 scenario checks passed. The scenarios send 52 made-up children, nine kinds of person, worst-case input and rows from public studies through every feature. **This shows that the software works, not that a model is right about real children.** Read the [full report](docs/testing/README.md).

```bash
npm test                  # server tests
npm run test:browser      # the signed-in app in a browser
npm run test:scenarios    # the tables of cases
```

## Licence

Academic research project. All rights reserved, except the training results made from public datasets. Those keep the licence of their dataset, named in `DATA_LICENSE.txt` in each folder of [docs/ml](docs/ml/results.md) that needs one. The movement results of [round one](docs/ml/movement/DATA_LICENSE.txt) and [round two](docs/ml/round-2/movement-named-moves/DATA_LICENSE.txt) are non-commercial and share alike.
