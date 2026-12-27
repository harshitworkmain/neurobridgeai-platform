# The platform in the cloud with the real trained models (27 December 2026)

**Question:** does each of the six heads give an answer in the running app from real input?

**Answer:** yes, all six, in two full runs that agree with each other. Four things need a small code fix, listed below.

Code: `main` at c567470. Nothing was committed or pushed, and the Supabase project was not touched (the app ran on a test database in memory).

## What ran

| Part | What it was |
|---|---|
| App | The real website (built by Vite) and the real server code, started by a copy of the browser tests' server that loads the **real models** from `models/` and talks to the **real speech service**. Database: the tests' in-memory Postgres. Login: the tests' pretend login. |
| Models | `ml-results/portable/` copied into `models/`. The server accepted all 22 model files, and every worked example in them came out the same in the app's own code. |
| Speech service | `ml/speech_service/server.py` with the real recogniser and GRU. Its own tests pass (8 of 8; largest difference from the tournament's numbers 0.00024). |
| Browser | Chromium 159, phone-sized (Pixel 7), one family: a parent, a therapist and a clinic owner, and a child of 9½ years. |
| Camera | A real video of a woman doing squats (TensorFlow pose-detection test data, Apache 2.0 licence), given to the browser as its camera. A frame: `camera-video-frame.png`. |
| Microphone | A real recording from the locked test set: a child of 6 reads "three six four six". The experts marked one sound as wrong, the TH in "three". |

## What each head answered

| Head | Input | Answer in the app | Real input? |
|---|---|---|---|
| Speech sounds | The recording, on a therapist's practice list | Scored. Points at TH in "three" first, the sound the experts marked. It also points at 3 more sounds, see fix 1. | Real child's voice |
| Copying moves | Move Along with the squat video as camera | The tracker followed the body in every turn (63 or 64 pictures in 6.5 seconds). The model named **squat in 4 of 4 turns** (chance 53% to 69%). The game asked for clap, squat, open arms and arm swing, so the page rightly says 1 of 4 moves was seen as asked. | Real person, real video |
| Touch | Bubble Pop (22 taps), Trace Trail | Taps: answered (adult's hand 74%). Drawn lines: "too little to go on" from the Measure round, answered from a Play round (37%), see fix 3. | Scripted finger |
| Story telling | A retelling of 87 words typed under a Story Time round | All seven parts scored; six found, Character not found. That is right by the rubric: the story names nobody. | Text written for the test |
| Attention (advice only) | Star Catcher, plus ten more children playing three rounds each | Waits until 30 rounds of 10 children exist, then answers. See fix 2. | Scripted players |
| Reading (advice only) | Letter Detective, all 32 questions | Answered: chance 9%, nothing unusual. | Scripted answers |

The professional's Model notes page shows all six with their warnings: `run-2/model-notes.png`, and as text `run-2/model-notes-page.json`. Every note as saved in the database: `run-2/notes.json`.

**What this does and does not show.** The path from screen, camera and microphone to a note on the professional's page works for every head. Only speech and movement had real human input, one recording and one video. Touch, attention and reading were played by a script, so their answers prove the path and say nothing about accuracy. Movement was tried with one adult and one move, not with a child, another move or a phone held at an odd angle.

## Fixes for the platform thread

1. **Speech: ask for the microphone without the browser's clean-up.** `src/portal/pages/Speech.tsx` line 219 asks for `{ audio: true }`, so Chromium applies echo cancelling, noise suppression and automatic loudness. With that, the app pointed at 4 of the 14 sounds (TH, R, AO, R). With the clean-up switched off by the test, it pointed at 1: the TH the experts marked, as the tournament did. Suggested: `getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })`. Checked on one recording only. Numbers: `microphone-check/same-recording-scored-outside-the-browser.txt`.
2. **Attention: an average child is marked "less steady than most".** `attentionAnswer` in `server/models/heads.ts` takes each measure minus the platform's average, so an exactly average child gets every input at zero and a score of 44% (the model's constant). The model's cut-off is 39%. In the two runs 23 and 20 of 31 rounds were marked as above it, and the page then says "less steady than those of most children at the same level", which cannot be true of most children. Suggested: compare the round's score with the scores of the reference rounds (for example, mark only the top tenth), or drop that sentence. This head is advice only and never sets the overall line.
3. **Touch: the Measure round of Trace Trail never feeds the drag model.** The drag model reads only straight lines (line and slope), which are in level 1. A Measure round is level 3 (square, triangle, circle), so it always ends as "Too little to go on", and that line appears in the latest notes. Only a Play round at level 1 gave an answer. The drag model is the strong one (96 to 100% on new people; taps alone 71 to 77%). Suggested: put the two straight lines at the start of the Measure round, or score touch only from rounds that have them.
4. **Reading: a phone gets the tablet model.** `dyslexiaAnswer` picks the tablet model for any touch screen. The study behind it used tablets only. Suggested: say so on the page, or hold the answer back on a phone-sized screen (the touch head already tells phone from tablet at 600 units wide).

Smaller points:

- **Copying the models.** Copy only the five head folders (touch, attention, dyslexia, story, movement) into `models/`. Copying all of `portable/` overwrites `models/README.md` and brings three files the server refuses and `dyslexia/desktop-all-answers.json`, which the README says not to copy. No harm came of it.
- **`npm run pose:files`** could not save the tracker here ("What came back is not the model file"). *Corrected on 27 December, 11:35 UTC:* this write-up first blamed this cloud machine's proxy. That was wrong. The download itself worked; the script refused Google's real file because it starts with two empty bytes before "PK". The platform thread found and fixed that, and on the fixed code the command works here and saves the same file as the one fetched by hand (sha256 59929e1d…). So the old script would have failed on the laptop too.
- **Speech review card.** The therapist's "To review" card shows the recording without the model's "listen first to" sounds. They are on the Model notes page only. Showing them on the card is where they would help most.
- **Speech service on first start** downloads the recogniser (about 1.2 GB) from Hugging Face, so the laptop needs the internet once.

## The old demo's browser tests

Rerun after they were made silent: **25 of 25 pass** in 25 seconds (`old-demo/tests.log`). At start the old server tried to reach an email test service and a model download, which this cloud machine blocks, and it carried on without them (`old-demo/server-start.log`).

## Files

- `run-1/`, `run-2/`: the two full runs (16 minutes each): log, notes, screenshots. Run 2 adds the Play round of Trace Trail and clearer screenshots.
- `microphone-check/`: the recording scored six ways.
- `old-demo/`: the old demo's test log.
- `scratch-code/`: the test server, the two test files and the two configs written for this check. They are not part of the repository. To repeat: put them in `tests/portal/` and the repository's top folder, start the speech service, then run `npx playwright test -c playwright.real.config.ts` with `REAL_VIDEO` (a .y4m file), `REAL_AUDIO` (a .wav file) and `PLAYWRIGHT_BROWSER_PATH` set.
