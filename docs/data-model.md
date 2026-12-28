# Data model

The signed-in app keeps its data in Postgres, in the schema `app`. The tables are defined in `server/database/schema.ts` and the access rules in `server/database/migrations/`. A test fails when a table is missing from this page.

## How the tables connect

```mermaid
erDiagram
  accounts ||--o{ guardians : is
  children ||--|{ guardians : has
  children ||--|| child_identities : "name kept apart"
  children ||--o{ consents : has
  children ||--o{ care_links : "opened by family"
  clinics ||--o{ clinic_members : employs
  accounts ||--o{ clinic_members : is
  care_links }o--|| clinics : through
  children ||--o{ assessments : has
  assessments ||--o{ assessment_results : scored
  assessment_results ||--o{ result_reviews : "signed off"
  children ||--o{ game_sessions : plays
  game_sessions ||--o{ game_events : holds
  children ||--o{ speech_targets : practises
  speech_targets ||--o{ speech_recordings : holds
  speech_recordings ||--o{ speech_marks : marked
  children ||--o{ goals : has
  goals ||--o{ activities : has
  activities ||--o{ activity_logs : done
  children ||--o{ appointments : has
  appointments ||--o{ visit_notes : has
```

## Tables

### People

| Table | Holds |
|---|---|
| `accounts` | One row per login: display name, language, whether a second step is required, whether reminders are wanted, a code to share. The email and password stay with the sign-in service |
| `clinics` | Clinic names |
| `clinic_members` | Who works where, as clinician, therapist or clinic admin, with a registration number (not checked) |
| `children` | Birth month and home languages. No name |
| `child_identities` | The child's first name, kept apart so research never touches it |
| `guardians` | Which accounts are a child's family |
| `care_links` | Which professional a guardian let in, and when it ended |
| `guardian_checks` | That a clinic saw a guardian's ID, and which kind. Never a number or a copy |

### Consent and areas

| Table | Holds |
|---|---|
| `consent_documents` | Each version of each text, in English and Hindi. All are drafts |
| `consents` | Every yes and every withdrawal, as new rows. The latest counts |
| `condition_packs` | The areas. Autism and speech are `active`; attention, learning and movement are `draft` |
| `child_packs` | Which areas a child follows |
| `diagnoses` | Recorded by professionals only, with ICD-11 codes |

### Questions

| Table | Holds |
|---|---|
| `assessments` | The answers, which version of the statements was used, and which camera rounds and recordings belong to the same check (`parts`, migration 0014) |
| `assessment_results` | The advice from one version of the scorer. Never overwritten |
| `result_reviews` | A professional's agree, disagree or cannot tell |

### Games

| Table | Holds |
|---|---|
| `game_sessions` | One round: game, version, mode, level, why that level, its probability, the model that proposed it if one did, seed, how it ended, whether someone helped, the device |
| `game_events` | Every touch and change in the round, with milliseconds |
| `game_menus` | Which games were shown, in what order, and which was chosen |
| `story_texts` | What a child said in a story, typed word for word by a guardian under a Story Time round or by a professional. Changing the text adds a new row |

### Model notes

| Table | Holds |
|---|---|
| `model_notes` | What one model noticed in one round, recording or story: the model, its file's fingerprint, and the answer or why there is none. Written only by the server's own job. Read only by professionals linked to the child, with consent to voice for speech and to the camera for movement |

### Speech

| Table | Holds |
|---|---|
| `speech_histories` | Hearing test and the family's concerns |
| `speech_targets` | Practice lists made by a therapist, and one list of pictures for each language that a family may open itself for the screening check (`screening`) |
| `speech_recordings` | Facts about each recording: item, length, helped or not, delete date. The sound is in private storage |
| `speech_marks` | The therapist's mark: right, close, not yet, cannot tell |

### Plan and visits

| Table | Holds |
|---|---|
| `goals` | Therapy goals and how they ended. A family may add and end its own, not a professional's (migration 0013) |
| `activities` | Things to do at home, with times a week. A family adds them only under its own goals |
| `activity_logs` | When the family did them and how it felt |
| `appointments` | Visits at a clinic, at home, by phone or by video. A trigger (migration 0012) refuses a second visit for the same professional at the same time. Overlapping visits from before it stay as they are |
| `visit_notes` | Notes, for professionals only or shared with the family |
| `visit_reminders` | Which reminder went out, so none goes twice |

### Community and audit

| Table | Holds |
|---|---|
| `moderators` | Chosen by the platform owner |
| `community_posts` | Questions and answers, hidden until approved |
| `community_flags` | Reports from members |
| `audit_log` | Who read or changed what, and when. Can only be added to |

## Consents

| Purpose | Allows |
|---|---|
| `care` | Storing the child's details and answers, and letting chosen professionals see them |
| `voice` | Recording the child's voice for the therapist |
| `camera` | Camera measurements: body points in Move Along, and where the child looks in three games. Looks need version 4 of the text or later |
| `research` | Coded results in a research export. Voices are never included |

## How long things are kept

- **Voice recordings:** 180 days, or until a parent deletes one.
- **A child's record:** until a guardian asks for deletion. It closes at once and is removed after 14 days unless a guardian stops it. The audit log stays, without a name.
- **Backups:** copies older than 30 days must be deleted by the owner.

## Research export

`npm run research:export` writes format 3. It covers only children whose family agrees at that moment to both care and research.

| File | One line per |
|---|---|
| `children.jsonl` | Child: code, family code, train or test side, languages, areas, hearing, diagnosis codes |
| `answers.jsonl` | Set of answers with its result and reviews |
| `rounds.jsonl` | Game round with every event, and the minutes since the child's round before in place of a time |
| `menus.jsonl` | Visit to the games page |
| `speech.jsonl` | Mark on a recording. No sound |
| `practice.jsonl` | Home practice |
| `manifest.json` | The version, the approval number, and a checksum for each file |

`npm run research:features` turns an export into one row of numbers for each round, which is what the models that learn from play are trained on: see [ml/own-data.md](ml/own-data.md).

About 20% of families are in the test side for good, and brothers and sisters are always on the same side. [Running Neurobridge](safety/running.md#research-exports) explains the rules.

## Changing a table

1. Change `schema.ts`, run `npm run db:generate`, and add the access rules to the new migration by hand.
2. If it has a `child_id`, add it to the deletion job in `cleanup.ts` and to the lists in the tests.
3. Add it to this page, then run `npm test`.
