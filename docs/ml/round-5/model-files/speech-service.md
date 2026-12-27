# Speech model trained again with outside speakers (27 December 2026)

The same network and inputs as `../gru.safetensors`, trained on the speechocean762 development speakers plus 12 speakers of L2-ARCTIC (2 each with first language Arabic, Hindi, Korean, Mandarin, Spanish, Vietnamese; all 150 marked sentences each).

## To use it

Copy `gru.safetensors` and `gru.json` over the files of the same name in the speech service folder, and `expected.json` into its `test/` folder. No code changes. `python test_infer.py` then passes with a largest difference of 0.0008 in a chance (checked in the cloud on 27 December).

## What changes

| | Model before | This model |
|---|---|---|
| 125 new speechocean762 speakers | 90.9% | 87.4% (84 to 90) at the one cut-off; 88.6% with a cut-off for this source |
| Their children, at the one cut-off (what the app uses) | 88.2% | 82.2% (70 to 88) |
| Their children, with the children's cut-off | 90.6% | 89.0% (82 to 92) |
| L2-ARCTIC | 53.4% as an outside dataset (24 speakers) | 79.1% (77 to 81) on 12 speakers never used for training |
| Cut-off (`cut`) | 0.0108 | 0.0673 |
| Children's cut-off (`cut_child`) | 0.0024 | 0.0121 |

Macro accuracy; intervals from resampling speakers. On speakers held out of training (4 folds) this model reached 89.3% (speechocean762) and 76.0% (L2-ARCTIC) at the one cut-off.

Use `cut` for everybody. `cut_child` suits the children of speechocean762 only: on the 12 new L2-ARCTIC speakers it gives 67.3% (66 to 68), because it flags two of every three sounds (worked out after the results were known). With `cut`, none of the 5 expert-marked sounds in the three test recordings is flagged; `cut_child` flagged 2.

After this training L2-ARCTIC is a known source. Its 12 test speakers are new people, not an outside dataset. The outside result for speech stays 53.4%, for the model before.

## Licence

L2-ARCTIC is CC BY-NC 4.0, so this file is for non-commercial use. Cite Zhao and others, Interspeech 2018, and speechocean762 (Zhang and others, Interspeech 2021).

Full account: `../../../external-validation/report.md` and `protocol_speech_retraining.md` beside it.
