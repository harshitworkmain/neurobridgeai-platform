# Risk file

Draft of 25 December 2026, written by the developers. A clinician and a quality expert must review it before real families join. If Neurobridge is ever offered for screening or diagnosis it is likely a medical device in India, and then needs a full file under ISO 14971.

**Meant for:** helping families and their therapists plan, practise and keep records together. **Not meant for:** deciding whether a child has a condition, choosing a medicine, or emergencies.

How bad: 1 annoying, 2 delays care, 3 harms a child or family. How likely, after what is built: low, medium, high.

| What can go wrong | Bad | What is built against it | Likely now | Still to do |
|---|---|---|---|---|
| A parent takes "No concerns" as an all-clear, and care comes late | 3 | Unanswered statements never reassure, and any sign of lost skills says to see a clinician. Every result says it is not a diagnosis and to see a doctor when worried | medium | Have a clinician review the statements and limits, or use a tested tool (needs a licence). Test the wording with parents |
| "Please see a clinician" frightens a family for nothing | 2 | Calm wording, the answers behind the result are shown, a professional can sign off or disagree | medium | Real limits from a study |
| A game's number is read as a test result | 3 | A note beside every number. No scores, no comparison with other children | medium | Repeat-test study (`npm run research:repeat`) |
| A hearing loss is treated as a speech delay | 3 | The speech page asks for a hearing test first | low | Review by a speech therapist |
| Someone uses the app in an emergency | 3 | 112 is shown at the start of the questions and of a video visit, and the community page also names Tele-MANAS | low | |
| A stranger sees a child's record | 3 | The database itself checks every query. Professionals need a second step. Families choose and end access, and see who opened the record | low | Penetration test by outsiders |
| Someone pretends to be the parent | 3 | A clinic can check an ID in person; the record shows whether it did | medium | A lawyer decides whether the check must come before anything is stored |
| Someone pretends to be a therapist | 3 | Only a clinic's admin adds staff. The registration number is shown as unchecked | medium | Check numbers with the council before a clinic joins |
| One parent uses the record against the other | 3 | Either guardian can stop a deletion; every change is listed | medium | Rules for families in conflict, from a lawyer |
| Data is lost | 2 | Encrypted backups that are checked by restoring them | medium | Paid hosting with daily backups |
| Research data gives a child away | 3 | Separate consent, no names, dates, typed words or sounds. The approval number is required | low | Ethics approval, and a limit for rare combinations |
| A child plays too long or gets upset | 2 | A break after 8 rounds a day unless a grown-up allows more, Calm Mode, stop button | low | Watch real children in the pilot |
| Flashing or loud games hurt a sensitive child | 2 | Calm Mode; lively games are moved away | low | Review by an occupational therapist |
| A bad therapy goal or activity is copied from a draft area | 3 | Attention, learning and movement stay locked until a specialist approves them | low | Their review |
| A harmful community post | 2 | Nothing is shown until a moderator approves it. Nobody sees names | low | Trained moderators, and a time limit for answering |
| A video visit fails halfway | 1 | It reconnects by itself, and the page says to phone instead | medium | A relay server |
| Wrong Hindi changes a meaning | 2 | Marked as a draft | medium | Review by a clinician who speaks Hindi |

## Security review of 25 December 2026

Done by the developers, so it does not replace one by outsiders. Each line is checked by the automatic tests.

- Every route was called without a sign-in, with forged, expired and foreign tokens, and as each kind of person who should not get in. All were refused.
- The same was tried against the database directly, past the server. All was refused.
- The web page may load only its own code and talk only to two addresses. Unfinished answers on a device are encrypted.
- Video: only the family and the professional of that visit can join, only around its time, and cancelling it ends the introductions.
- A changed or foreign backup file does not open.

Known weak spots: anybody can look around with made-up people, which uses the server's memory but no real data (`GUESTS=off` switches it off); limits against too many requests are counted for each server alone; the sign-in service is a single point that everything depends on.
