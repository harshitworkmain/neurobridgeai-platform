# The screening check

What the check asks, where it comes from, how the advice is made, and what nobody has tested yet. Written on 28 December 2026.

> **Untested.** Nobody has checked this against children with a known diagnosis. It cannot show or rule out any condition. A clinician must review every statement and every limit, and a Hindi expert every Hindi line, before a real family uses it.

## The three parts

| Part | What the family does | What is kept | Needs |
|---|---|---|---|
| Your answers | 25 statements, about 5 minutes | The answers | Consent to store details |
| Games with the camera | The child copies big moves. On a computer there is also a star game that follows the eyes | 13 points of the body and places on the screen. Never a picture | Consent to the camera |
| Say the pictures | The child names 8 pictures, in English or Hindi | The recordings, deleted after 180 days | Consent to recordings |

The parts can be done in any order, and the last two can be left out. A camera check first makes sure that the child is in the picture.

**The advice comes from the answers alone.** The rounds and recordings are kept beside the answers for the child's professional. They never raise or lower the advice, because no model here has been tested on children in this app.

What the models noticed goes to the linked professional and not to the family. The speech model reads English words only. A professional can listen to Hindi recordings, but no model does.

## The statements

There is one set for each age: 2 to 3, 4 to 5, and 6 to 12 years. Outside these ages the app says that the check is not for this child.

| Area | Statements | What it is close to |
|---|---|---|
| Being with others | 6 | Signs of autism |
| Talking and understanding | 5 | Speech and language |
| Attention and self-control | 5 | Signs of ADHD |
| Thinking and learning | 4 | Milestones, and signs of dyslexia from school age |
| Moving | 4 | Developmental coordination disorder |
| Lost skills | 1 | Losing words or skills, which always needs a clinician |

The app names the areas and never a condition. Some statements describe a skill and others a difficulty, so that agreeing with everything does not look like a clear result.

The answers are Agree, Slightly agree, Neutral, Slightly disagree and Disagree. Any statement can be skipped.

The text is in [`server/screening/statements.ts`](../server/screening/statements.ts).

## The rules

A full answer on the side that raises a concern counts 2, a slight one counts 1, and Neutral counts nothing.

| Answers | Advice |
|---|---|
| 5 or more in one area, 10 or more in all, or any agreement with "has lost words or skills" | Please see a clinician |
| Anything less, but not nothing | Talk to a clinician |
| Nothing, and every statement answered | No concerns in these answers |
| Nothing, but some skipped | No result |

The limits 5 and 10 are careful guesses, not the result of a study. The rules are in [`server/screening/rules.ts`](../server/screening/rules.ts). Each result keeps the version of its statements and rules, and the app compares only results of the same set.

The ten yes or no questions used before can still be read in old results.

## Where the statements come from

They are our own sentences about signs that these organisations publish for parents. No sentence is copied, and none of the organisations has seen or approved the check.

| Area | Source |
|---|---|
| Being with others | [CDC: signs of autism](https://www.cdc.gov/autism/signs-symptoms/index.html) |
| Skills by age | CDC milestones at [2](https://www.cdc.gov/act-early/milestones/2-years.html), [3](https://www.cdc.gov/act-early/milestones/3-years.html), [4](https://www.cdc.gov/act-early/milestones/4-years.html) and [5 years](https://www.cdc.gov/act-early/milestones/5-years.html) |
| Attention and self-control | [CDC: signs of ADHD](https://www.cdc.gov/adhd/signs-symptoms/index.html) |
| Talking and understanding | [ASHA: early identification](https://www.asha.org/public/early-identification-of-speech-language-and-hearing-disorders/) |
| Reading and learning | [Reading Rockets: signs of dyslexia](https://www.readingrockets.org/topics/dyslexia/articles/common-signs-dyslexia) |
| Moving | [NHS: developmental coordination disorder](https://www.nhs.uk/conditions/developmental-coordination-disorder-dyspraxia/symptoms/) |

## Why no published questionnaire is used

Tested questionnaires exist, but their terms do not fit a public repository with its own wording and answers.

| Questionnaire | What its owners say |
|---|---|
| M-CHAT-R/F (autism, 16 to 30 months) | [Copyrighted](https://www.mchatscreen.com/wp-content/uploads/2025/06/M-CHAT-R_F_March_2025.v2.pdf). Items and their order may not change, and an electronic version needs permission |
| AQ and AQ-10 (autism) | [For non-commercial research](https://www.autismresearchcentre.com/tests/), and no changes without permission |
| DCDQ (coordination) | [Only whole and unchanged](https://dcdq.ca) |
| SNAP-IV and Vanderbilt (ADHD) | We could not confirm terms that allow free use in an app |

Asking for permission to use one of them unchanged is the way to a tested check.

## What is left

- Review by a clinician, a speech therapist, an occupational therapist and a Hindi expert.
- Reading the statements with parents, to see whether they understand them as meant.
- A study with an ethics approval that sets the limits and says how often the advice is right.
