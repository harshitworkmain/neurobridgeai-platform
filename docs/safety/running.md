# Running Neurobridge

For the platform owner. Commands need Node 22.18 or newer and the settings in `.env` (see `.env.example`).

## Before the first real family

All of these must be true. Until then, use made-up details only.

- [ ] Paid hosting in India for the database and the server, with daily backups. The free tiers have no backups and can pause.
- [ ] A lawyer has approved the consent texts, and an ethics committee has approved any research.
- [ ] A registered clinician has approved the questions, the therapy texts and the Hindi.
- [ ] A backup was restored on this hosting, and the date is written in the table below.
- [ ] Someone outside the project has tried to break in (a penetration test), and the findings are closed.
- [ ] The names and phone numbers in [breach-plan.md](breach-plan.md) are filled in.
- [ ] A relay server for video calls works from a phone on mobile data.
- [ ] The keys that were once public in the old repository (VAPID and TURN) have been replaced.

## Backups

1. Make a key once with `openssl rand -hex 32` and set it as `BACKUP_KEY`. Keep a copy in a password manager, away from the backups. Without it, a backup cannot be opened by anyone.
2. `npm run backup -- backups/2027-01-04.nbbackup` saves all tables and voice recordings in one encrypted file.
3. `npm run backup:check -- backups/2027-01-04.nbbackup` restores the file into an empty database in memory and compares every row. Do this for every backup.
4. Copy the file to another place in India. Delete copies older than 30 days, because a deleted child's record lives on in them until then.

To restore: create an empty database, run `npm run db:migrate`, then `npm run backup:restore -- FILE`. It refuses to touch a database that already has accounts. The code must be from the time of the backup.

**What is not in this backup:** the sign-in list (emails, passwords, second steps). Supabase holds it. If the whole Supabase project is lost, only Supabase's own daily backup (a paid feature) brings it back. After a restore, run deletions again: a record deleted after the backup returns with it. The `delete` rows in the audit log of the newer database show which ones.

| Date | Backup of | Restored where | Rows and recordings | By |
|---|---|---|---|---|
| | | | | |

## Is it up?

`GET /api/v2/health` answers `{"ok":true}`, or status 503 when the database cannot be reached. Point a monitoring service at it every 5 minutes and let it phone someone. The answer holds nothing private. Errors in the server's log name the route and the kind of failure, never the details of a child.

## Email reminders

Set `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` and `EMAIL_FROM`. The server then checks every 15 minutes and sends one email in the day before a visit, only to people who switched it on. Emails hold a time and nothing about a child. If the server sleeps, as on a free tier, reminders come late or not at all.

## Video visits

The two devices talk to each other directly, encrypted, and nothing is recorded. On strict networks they need a relay: run [coturn](https://github.com/coturn/coturn) with `use-auth-secret` and `static-auth-secret`, then set `TURN_URLS` and `TURN_SECRET`. Each call gets its own password, which ends after 6 hours. Without a relay, a Google server tells each device its own address, so Google sees the two internet addresses.

The introductions are kept in memory, so all calls must reach the same server process. To run several, first move `server/api/calls.ts` to a shared store.

## Research exports

`npm run research:export -- exports/v1 "ethics approval number"` writes the results of children whose family agrees to research at that moment.

- **Left out:** names, everything people typed, dates (there are ages in months and days since joining), and all sounds. The consent text promises to ask again before using voices.
- **Fixed:** a folder is never written twice, and `manifest.json` holds a version and a checksum for each file.
- **Fair testing:** each child is in either `train` or `test`, for good, and brothers and sisters are always together.
- **Levels:** in a tenth of the Play rounds chance picks a level near the one the rule wanted. `levelProbability` says how likely the used level was. Rounds from before 25 December 2026 have it empty.
- **Games shown:** `menus.jsonl` holds which games each visit to the games page showed, in what order, and the choice. Use only rows with `byFamily` to study what children choose.
- **Still personal data:** a rare mix of age, language and diagnosis can give a child away. Keep exports as safe as the records.
- Families see the export in their list of who opened the record.

`npm run research:repeat -- exports/v1` shows how steady each number from the games is when the same child plays again within 30 days. Look at it before any number is used to follow a child.
