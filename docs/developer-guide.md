# Developer guide

## Set up

You need Node 22.18 or newer.

```bash
npm install
cp .env.example .env
```

Fill in `.env`. The signed-in app needs a Supabase project for sign-in (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). For the data, choose one:

- **On your computer:** set `LOCAL_DATABASE=.local-db`. Nothing reaches the internet database.
- **Supabase:** set `DATABASE_URL` and `SUPABASE_SECRET_KEY`, then run `npm run db:migrate`.

Start the server and the website in two terminals:

```bash
node server/index.js
npm run dev
```

Open <http://localhost:5173/app> for the signed-in app or <http://localhost:5173> for the old demo. Without the Supabase settings only the demo works.

## Commands

| Command | Does |
|---|---|
| `npm run typecheck` | Checks the TypeScript |
| `npm test` | Unit, database and API tests. Needs no database: Postgres runs in memory |
| `npm run test:browser` | The signed-in app in a real browser, on desktop and phone, with a pretend sign-in service |
| `npm run test:demo` | The old demo. Start the server and `npm run dev` first |
| `npm run build` | Builds the website into `dist/` |
| `npm run docs:api` | Rewrites `docs/openapi.json` |
| `npm run docs:pictures` | Takes the pictures in `docs/assets/` again, with invented people |
| `npm run db:generate`, `db:migrate` | Writes a migration after a table change, applies new ones |

Set `PLAYWRIGHT_CHANNEL=msedge` to use an installed Edge. The browser tests run four at a time, because more can fill a laptop's memory. GitHub runs all but the demo tests on every push to `main`.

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

## Hosting on Render

1. **Server:** start command `node server/index.js`. Set the variables from `.env.example`. Run one process only.
2. **Website:** build with `npm run build` and publish `dist`. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `VITE_API_URL` when building, because the page may talk only to those addresses.
3. **Rewrites, in this order:** `/app` and `/app/*` to `/app.html`, then `/*` to `/index.html` ([Render docs](https://render.com/docs/redirects-rewrites)).
4. **Headers for `/*`:** `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`.

Free hosting is only for trying things with made-up details. Read [Running Neurobridge](safety/running.md) before anything else.

## Rules

- Never commit `.env`, a database file, a backup, an export or a dataset.
- Use made-up details in tests, screenshots and local databases.
- After each large piece of work, update [MASTER_CONTEXT.md](MASTER_CONTEXT.md) and the pages it touched.
