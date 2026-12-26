# Speech sounds, second round: models that hear the whole sentence. Plan

26 December 2026. Written before the second-round models were trained.

## Why a second round

The first speech tournament reached an AUROC of 0.92 on new speakers. With a cut-off chosen for macro accuracy (the average of the share of wrong sounds found and the share of right sounds cleared), that is 85% on all new speakers and 83% on new children. Pranay set a target of 90%, with 80% as the minimum. No larger public set of children's speech with right/wrong marks for every sound can be downloaded without a signed agreement, so the second round keeps the data and improves the models.

## Question (unchanged)

Was this sound said wrongly? One answer for each expected sound of a known word or sentence.

## Data (unchanged)

speechocean762: 5,000 English sentences by 250 Mandarin speakers, 94,445 sounds scored by five experts; 3,403 are wrong. Development: 125 speakers. Locked test: the other 125 speakers.

## What is new

1. **Context.** In round one every sound was judged alone. Now a model also sees the sounds before and after it, the rest of the word and the rest of the sentence. Mistakes come in groups, so this should help.
2. **What was heard instead.** For each sound, the public recogniser's belief in each of the 39 English sounds and in silence (80 numbers), not only its belief in the expected sound (9 numbers).
3. **The recogniser's inner description** of each sound (1,024 numbers), next to WavLM's from round one.
4. **Sequence models** that read the sentence sound by sound: a GRU network and a transformer.

## Models, simplest first

1. Round-one winner, unchanged (each sound alone), as the reference.
2. Logistic regression with context.
3. Extra trees with context.
4. Gradient boosting with context.
5. Sequence network (GRU) over the sentence.
6. Sentence transformer.
7. Sentence transformer that also gets the inner descriptions from the recogniser and WavLM.
8. Blend: the average of gradient boosting and the transformer in 7.

Floor: the name of the sound only.

## Scoring

- Main score: macro accuracy. Also AUROC, macro F1, log loss, precision, recall, confusion matrix, calibration, for all speakers and for children under 16.
- Development: 5-fold cross-validation split by speaker, 3 repeats. The cut-off always comes from speakers the model is not being scored on.
- Winner: the simplest model whose gap to the best macro accuracy has a 95% interval (speakers resampled) that includes 0.
- Locked speakers: every model fitted once on all development speakers, cut-off from the development predictions.
- Checks: by age and sex; a model that sees only the word (what the app's single-word recordings allow); shuffled answers.

## Declared in advance

- **The locked speakers are used a second time.** Round one scored its models on them once. No second-round model or setting is chosen from them, but a second look is weaker evidence than a first.
- A quick look on the development speakers (gradient boosting with context, 5 folds) gave an AUROC of 0.96 against 0.93 without context. That look is why this round exists.
- The speakers are Mandarin speakers reading English, not children with a speech sound disorder.
- The experts gave their marks while hearing the whole sentence. Context may partly teach the model the experts' habits, not only the child's speech.
- The large speech models are still not fine-tuned (no graphics card).
