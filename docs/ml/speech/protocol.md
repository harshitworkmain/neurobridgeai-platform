# Speech sounds tournament: protocol

Written on 26 December 2026, before any model was trained. The label counts, by age group and by sound, had been looked at for all speakers.

**Question.** When a child says a known word, can a model tell which sounds were said wrongly?

**Data.** speechocean762 (free for research and commercial use): 5,000 English sentences read aloud by 250 Mandarin speakers aged 6 to 43. Five experts scored each of the 94,445 sounds as right (2), heavy accent (1) or wrong (0). A sound counts as **wrong** when their average is under 0.5. That gives 3,403 wrong sounds (3.6%). 122 speakers are children under 16, with 514 wrong sounds.

**Locked test.** The dataset's own test half: 125 speakers, none of them in training, scored once after the winner is chosen. 64 are children, with 401 wrong sounds.

**Development data.** The dataset's own training half: the other 125 speakers. 58 of them are children, with only 113 wrong sounds, so the models mostly learn mistakes from adults.

**Finding the sounds.** The words are known, so a public speech recogniser (wav2vec2, trained on sound symbols) marks where each sound starts and ends. This step never sees the expert scores.

**Contenders.**

1. Logistic regression on audio measures of each sound (tone colour, loudness, length)
2. Recogniser match: logistic regression on how well the recogniser hears the expected sound
3. Gradient boosting on the audio measures
4. Small CNN on a sound picture (spectrogram) of 0.32 seconds
5. wav2vec2 base, 6. WavLM base+, 7. Whisper base: ready-made speech models used as they are (frozen). A small network reads their output together with the name of the expected sound

Fine-tuning models 5 to 7 end to end would need a graphics card, so it is left for the improvement round.

**Choosing the winner.** 5-fold cross-validation split by speaker, 3 repeats. Models 1 to 3 are tuned inside each training part; the networks use one fixed setting. Main score: AUROC over all sounds (0.5 is chance, 1.0 is perfect), with intervals from resampling speakers. If a simpler model cannot be told apart from the best one (the 95% interval of the difference includes 0), the simpler model wins. Order of simplicity: 1 to 7 as listed.

**Cut-off.** Wrong sounds are rare, so 0.5 is a poor cut-off. Each model's cut-off is the one with the best F1 for wrong sounds on training speakers, never on the speakers being scored.

**Baseline.** The name of the expected sound alone, because some sounds are simply harder.

**Also reported.** Children and adults separately; the score within the same sound; agreement with each expert compared with how the experts agree among themselves; correlation with the average expert score (the usual measure in published work); confusion matrices, macro F1, log loss, calibration, "not sure" trade-off; a shuffled-label test.

**Known limits before starting.** These are second-language readers, not children with a speech sound disorder. A good score here does not show that the model works in speech therapy.
