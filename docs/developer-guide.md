# Developer guide

## Set up

You need Node 22.18 or newer.

```bash
npm install
cp .env.example .env
```

To look around with made-up people nothing more is needed. For accounts, fill in `.env`: a Supabase project for sign-in (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). For the data, choose one:

- **On your computer:** set `LOCAL_DATABASE=.local-db`. Nothing reaches the internet database.
- **Supabase:** set `DATABASE_URL` and `SUPABASE_SECRET_KEY`, then run `npm run db:migrate`. Run it again after every update: the server expects the newest migration, today 0014.

Start the server and the website in two terminals:

```bash
node server/index.js
npm run dev
```

The models are optional. Without their files the app works and the Model notes page says that the server has no model. To switch them on:

- Copy the trained files into `models/` as [models/README.md](../models/README.md) says. They are not in the repository.
- Run `npm run pose:files` once, so Move Along can follow the body and three other games can follow the eyes. It downloads Google's body and face models and copies our eye model into `public/`. Run it again after a new eye model.
- For speech, run `python ml/speech_service/start.py` in a window of its own. The first time it installs what it needs in `local-only/Neurobridge speech`, which git ignores. Then set `SPEECH_MODEL_URL=http://127.0.0.1:8000` in `.env` and start the server again. [More about it](../ml/speech_service/README.md).

To try the models without an account, run `node tests/model-check/start.ts`. It gives them samples, then opens a page at <http://127.0.0.1:5190> for your own webcam, hands, words and voice. See [its page](../tests/model-check/README.md).

Open <http://localhost:5173>. Without the Supabase settings only **Look around** works: a made-up parent and therapist, kept in the server's memory. It uses the same models, so it is also the quickest way to see them in the app.

## Commands

| Command | Does |
|---|---|
| `npm run typecheck` | Checks the TypeScript |
| `npm test` | Unit, database and API tests. Needs no database: Postgres runs in memory |
| `npm run test:browser` | The app in a real browser, on desktop and phone, with a pretend sign-in service |
| `npm run test:scenarios` | Tables of made-up children, roles, visits and worst cases through the whole platform, in memory. See [the platform test](testing/README.md) |
| `node tests/model-check/start.ts` | Tries the trained models without an account. With `--once` it prints the samples and stops |
| `python ml/speech_service/start.py` | Installs the speech service the first time, then starts it |
| `npm run build` | Builds the website into `dist/` |
| `npm run docs:api` | Rewrites `docs/openapi.json` |
| `npm run docs:pictures` | Takes the pictures in `docs/assets/` again, with invented people |
| `npm run db:generate`, `db:migrate` | Writes a migration after a table change, applies new ones. If one fails, the database stays as it was and the command says why |
| `npm run pose:files` | Fetches the body and eye trackers into `public/pose/` and `public/gaze/` |
| `npm run research:features` | Turns a research export into rows for training. See [ml/own_data](../ml/own_data/README.md) |

Set `PLAYWRIGHT_CHANNEL=msedge` to use an installed Edge. Set `PLAYWRIGHT_BROWSER_PATH` to the path of a Chromium program on a machine that brings its own. The browser has no window, gets a pretend camera and microphone, and makes no sound: `tests/support/quiet.ts` mutes it and puts a silent stand-in in place of the computer's read-aloud voice, which would otherwise speak every game's instructions out loud. Every browser test must take `test` from that file, not from `@playwright/test`. The browser tests run four at a time, because more can fill a laptop's memory. GitHub runs the type check, `npm test`, the build and the browser tests on every push to `main`.

## Add a route

1. Add it to `server/api/routes.ts` with `get` or `send`, and a strict Zod schema for the body. Name what it reads if it shows a child's record, so the audit log gets a line.
2. Let the database decide access. Add or change a row rule in a migration if needed.
3. Add a body to `bodies` in `tests/api/routes.test.ts`. The test calls every route as every kind of person.
4. Run `npm run docs:api`.

## Add a table

Follow [Changing a table](data-model.md#changing-a-table).

## Add or change a game

1. A game is one file in `src/portal/games/`, listed in `index.ts`. `engine.ts` describes its parts.
2. `apply` must never read the clock, use chance or change the old state. Otherwise a replay differs from what the child saw.
3. Raise `version` whenever a change could alter a result.
4. Add its name, instructions and numbers to `en.ts` and `hi.ts`, and to the list in [MASTER_CONTEXT.md](MASTER_CONTEXT.md).

## Texts

Every visible word lives in `en.ts` and `hi.ts`; the types make sure both have the same keys. Keep them short and calm, never promise a result, and never call a number a score. A change to a consent text is a **new version** in a migration, never an edit.

## Hosting on AWS

One small server with HTTPS, step by step: [deploy/aws](../deploy/aws/README.md). It also says how to let GitHub deploy after every push to `main` that passes the tests.

## Hosting on Render

1. **Server:** start command `node server/index.js`. Set the variables from `.env.example`. Run one process only. Set `GUESTS=off` if strangers should not look around.
2. **Website:** build with `npm run build` and publish `dist`. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `VITE_API_URL` when building, because the page may talk only to those addresses.
3. **Rewrite:** `/*` to `/index.html` ([Render docs](https://render.com/docs/redirects-rewrites)).
4. **Headers for `/*`:** `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`.

Free hosting is only for trying things with made-up details. Read [Running Neurobridge](safety/running.md) before anything else.

## Rules

- Never commit `.env`, a database file, a backup, an export, a dataset or a trained model file.
- Never train a model on a personal computer with real data. Training runs on the cloud.
- Use made-up details in tests, screenshots and local databases.
- After each large piece of work, update [MASTER_CONTEXT.md](MASTER_CONTEXT.md) and the pages it touched.
