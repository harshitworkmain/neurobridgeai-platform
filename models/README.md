# Model files

The server reads every `.json` file in this folder and the folders inside it when it starts (`MODELS_DIR` in `.env` names another folder). The files are trained on the cloud and are not in the repository: copy only the first five folders below from the project library, `ml-results/portable/`. Copying all of `portable/` would overwrite this page and bring files the server refuses.

```
models/touch/        phone-taps.json  phone-drags.json  phone-taps-and-drags.json  and the same three for tablet
models/attention/    one-load.json  two-loads.json
models/dyslexia/     desktop-games-only.json  desktop-games-and-age.json  tablet-games-only.json  tablet-games-and-age.json
models/story/        act.json  char.json  con.json  enp.json  ie.json  plan.json  sett.json, and story-words.json from story/retrained/
models/movement/     mp13-logistic.json, from movement/retrained/
models/gaze/         eyes_cnn.onnx, from ml-results/round-3/gaze-webcam/model/
```

Do not copy `dyslexia/desktop-all-answers.json`: it leans on a language answer of the Spanish study, and the server would never pick it.

A file holds only numbers, so opening one cannot run code. Each brings a few worked examples, and the server refuses a file whose examples do not come out the same on this machine, and says so when it starts. A head with no file here writes no notes, and its page says that this server has no model for it.

The eye model in `gaze/` is the one file that is not JSON. It runs in the family's browser, not in the server: run `npm run pose:files` after copying it, which puts it in `public/gaze/`. To replace it by a better one with the same inputs and output, swap the file, raise the number in `GAZE_MODEL` (`src/portal/gaze.ts`) and run the command again. Its weights are for research and demo only, because the MPIIFaceGaze data is non-commercial.

The files in `touch/retrained/` are not used. They need how long the finger stays down on a still target, and in Bubble Pop the bubble moves and is gone at the first touch.

Two files are spares that the app has no use for today. `attention/two-loads.json` needs an easy and a hard part in one round, and Star Catcher has one difficulty. The two `games-only` files of dyslexia are for a child without a known age, and the app always asks for one.

The speech model is not here. It runs in its own service: see [ml/speech_service](../ml/speech_service/README.md).

What each file is, how it is read and what it is worth is in [docs/ml/architecture.md](../docs/ml/architecture.md).
