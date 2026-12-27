# Round 5: retraining for people and data the models have not seen

Plan written on 27 December 2026 at 18:31 UTC, before any training of this round.

Asked by Pranay on 27 December (17:42 UTC), after the outside tests in `../external-validation/report.md` came out weaker than the earlier results: try to raise accuracy by retraining and by whatever else can be done, and check whether the weaker results are overfitting.

## Rules

1. The goals do not move. The target is 90% macro accuracy and the minimum is 80%, both set before round 1. The app's 75% line was chosen on 27 December after the results were known, so it is a setting of the app and not a goal of this round.
2. Every choice (measures, model family, settings, how strongly clips are varied) is made on the development people only, with cross-validation by person.
3. Every locked test set in this project has been scored before. Where one is scored again, the report says so and counts the uses. A locked set is scored once in this round, for the one model chosen for that head, and only when a new model was chosen.
4. Every attempt is reported, also the ones that fail. There is no second attempt after a test score has been seen.
5. A new model replaces the one in the app only under the rule written for its head below. Otherwise the app's model stays and the head is reported as "no gain".
6. New model files go to `portable/<head>/retrained/`. No existing file is overwritten.

## Part A: is it overfitting? (every model in the app)

Four numbers side by side for each model, in macro accuracy:

- training: the delivered model scored on the same people it was fitted on;
- cross-validation by person on the development people;
- new people from the same source (the locked test);
- an outside dataset, where one exists.

How the table will be read, fixed now:

- training minus cross-validation of more than 5 points: the model is fitted too closely to its training people. This is overfitting, and less flexible models or more people from the same source would help.
- cross-validation and locked test within each other's intervals: the estimate holds for new people from the same source.
- a small training-to-cross-validation gap together with a large drop on the outside dataset: a change of population, recording or task. More data from the same source cannot fix this; data from more sources can (as the speech retraining showed).

## Part B: what is tried, head by head

### Movement (in the app: logistic regression on 139 measures of 13 body points)

Now: 84.1% cross-validation, 91.0% on 8 locked children, 75% on outside squat clips.

- Contenders: the app's model as it is; the same model fitted with varied copies of every training clip. The small transformer with the same copies is run for the paper if time allows; it cannot run in the app.
- Variations, each drawn at random per copy: a turn about the upright axis, a lean, faster or slower, a shifted start, noise on the points with more of it in depth, points missing for a stretch, left and right swapped. Three strengths: none, mild, strong.
- Chosen on the 24 development children, by child: (1) the usual cross-validation on unvaried clips; (2) the same folds scored on strongly varied copies of the held-out children's clips. The strongest setting whose result on unvaried clips is not worse than the app's model (interval of the difference includes 0) is chosen. If none qualifies, the app's model stays.
- Tests for the chosen model: the 8 locked children (third use); the outside squat clips from UCF101 (second use); clapping clips from HMDB51 (fresh, never scored; among the app's 8 moves; clips where the tracker finds no body are counted and reported).

### Touch from taps alone (in the app: logistic regression on two measures of where taps land)

Now: 71% (tablet) and 77% (phone) cross-validation on 88 people; 87% and 72% on 31 locked people.

- Tried on the 88 development people: more measures of where the taps land that the bubble game could supply (typical miss, far misses, sideways and up-down bias, spread in each direction, slide of the finger if the game saved the lift-off); and other families on them (logistic regression with squared terms, random forest, gradient boosting).
- A new file is made only if the gain in cross-validation has an interval that excludes 0. Then the 31 locked people are scored (third use). Timing measures are left out, because the study's tap task and the app's game pace taps differently.
- If there is no gain, the head stops and the report says what the game would have to record.

### Story (in the app: one logistic regression per story part on counted measures)

Now: 75.4% cross-validation, 73.7% on 83 locked stories. The first tournament already tried seven families and none was reliably better.

- One attempt: combine the chances of the measures model with those of a word-counts model (both can run in the app's server) through a second logistic regression, with everything fitted inside the folds by child. For the paper only, the same with BERT added.
- A new file only if the gain in cross-validation has an interval that excludes 0; then the 83 locked stories are scored (third use). No outside dataset exists.

### Eye tracking on computers (in the app: small CNN, 87.4% cross-validation, 75.9% on 11 locked adults)

- The earlier lead (a wider CNN, 81.5% on the same 11 adults) can only be confirmed on webcam people who have never been scored. I look once for such a public dataset. Scoring the same 11 adults a fourth time would prove nothing, so it is not done.
- One new idea that can be chosen on the development people: personal calibration on the network's inner features (a ridge regression from its last hidden layer to the screen point, fitted on the 9 calibration dots) in place of shifting and scaling its answer. Done only if time is left after the three heads above; otherwise reported as not done.

### Speech: closed

Three attempts are reported in `../external-validation/report.md`. Retraining again against the same 12 speakers would be tuning on a test set. A fresh outside set exists (EpaDB, 50 Spanish speakers from Argentina) but could not be reached from here; it is named as the next step.

### Dyslexia and attention: not retrained

Dyslexia: both public datasets are already used, and one model for both devices brought no gain. Attention: the two public studies do not carry over to each other (AUROC 0.53 both ways) and there is no third study with the same game. No new idea, so no new attempt.

## Output

`round-5/report.md` with the Part A table, one section per head with every attempt, tables as csv, figures as png and pdf, and the code. For each new model: cross-validation, locked test and outside result with intervals, and the exact file it replaces.

## Added on 27 December 2026 at 18:56 UTC, before any eye-tracking run of this round

Part A showed that the eye-tracking network scores 98.6% on the 33 development people it was fitted on, against 87.4% in cross-validation and 75.9% on the 11 locked adults. No public set of unseen webcam people could be fetched tonight (WEyeDS, 54 people, is given out on request to an institutional email address). The personal-calibration idea of the plan is therefore run as follows:

- The network is not changed. For each person, a ridge regression from the network's last hidden layer (96 numbers) and its answer to the screen point is fitted on that person's 9 calibration dots, in place of the shift, stretch and slant of the answer alone. Four ridge strengths are compared.
- Chosen on the 33 development people in the same 5 folds by person as in round 3 (the network refitted per fold, so that no scored person was in its training). It replaces today's calibration only if its gain has an interval that excludes 0.
- Only then are the 11 locked adults scored, once, with the one chosen strength. This would be their fourth use, and the report says so. The method is chosen without them, which is what makes a fourth use still worth reading; the wider-CNN lead of round 4 is not rescored.
