# Movement model trained with varied copies (round 5, 27 December 2026)

`mp13-logistic.json` has the same format, the same 139 inputs and the same 11 classes as `../mp13-logistic.json`. To use it, copy it over that file. No code change.

It is the same logistic regression, fitted on the same 24 development children, with six varied copies of every clip next to the original (turned, leaned, depth stretched, a part of the clip, noise, joints set a little off, legs not seen, an arm held still, left and right swapped). Travel through the room has no depth, as the app supplies it.

| | Model before | This model |
|---|---|---|
| Cross-validation by child (24 children) | 84.2% (79 to 92) | 84.9% (80 to 92) |
| 8 locked children (third use) | 90.8% (86 to 96) | 92.9% (88 to 96) |
| The same clips turned, leaned and made noisy | 16.8% | 88.9% (83 to 93) |
| Outside: squat clips of adults, UCF101 (second use), named right among the app's 8 moves | 76% (59 to 91) | 89% (81 to 96) |
| Outside, fresh: clapping in film clips, HMDB51 | 11% (4 to 19) | 4% (0 to 11) |

Macro accuracy; intervals from resampling children or source videos. Clapping in short film close-ups is at chance (12.5%) for both models: outside its own study the model is confirmed for squats only.

The small transformer beside the old file was not trained again. Licence as before (MMASD, CC BY-NC-SA, research only). Full account: `../../../round-5/report.md`.
