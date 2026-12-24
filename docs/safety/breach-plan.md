# If data leaks or someone breaks in

Draft. A lawyer must check it before real families join.

**A breach is** any time a child's or a family's data was seen, changed, lost or locked by someone who should not have been able to. A lost laptop with an export counts. When unsure, start this plan.

| Role | Name | Phone |
|---|---|---|
| Leads and decides | | |
| Stops it (server, database) | | |
| Tells families and clinics | | |
| Lawyer | | |

## First hour: stop it, keep the evidence

1. Write down the time you found out. The legal clocks start now.
2. Close the hole. Leaked key: make a new one in Supabase and on the server. Stolen sign-in: set `disabled_at` on the account and end its sessions in Supabase. Unknown: switch the server off.
3. Do not delete anything. Save the logs of the server and Supabase, and make a backup with `npm run backup`.

## Within 6 hours: CERT-In

India's cyber security agency must hear of listed incidents, data leaks among them, within 6 hours of noticing ([directions of 28 April 2022](https://www.cert-in.org.in/)). Use the form and address on their site. Send what you know; the rest can follow.

## Without delay: the families and the Data Protection Board

Rule 7 of the Digital Personal Data Protection Rules, 2025 applies from May 2027. Follow it from the first family.

- **Each family affected:** what happened, when, what it can mean for them, what you did, what they can do, and whom to call. Use plain words, in their language. Do not put details about the child in the message.
- **The Board, at once:** what happened, when, where, and how big it is.
- **The Board, within 72 hours:** the full facts, the cause, what was done, and what was told to families.

## Finding out who is affected

`app.audit_log` lists every opening and every change of a child's record made through the app, with the person and the time. Replace the values:

```sql
select distinct child_id from app.audit_log where actor_id = 'ACCOUNT' and at between 'START' and 'END';
select g.account_id from app.guardians g where g.child_id in (...) and g.ended_at is null;
```

It does not show someone who had the database password or the secret key. If one of those leaked, treat every family as affected.

## Afterwards

Within two weeks, write down the cause, what would have prevented it, and who changes what by when. Add it to [risks.md](risks.md). Practise this plan once a year with a made-up case.
