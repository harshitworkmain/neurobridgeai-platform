# Check the models without an account

Run these from the main folder of the project. They need Node 24, the installed packages and the files in `models/`. They need no account, database or `.env`, and they save nothing.

| Command | What it does |
| --- | --- |
| `node tests/model-check/start.ts --once` | Gives the models samples, prints the answers and stops. It ends with an error code if an answer differs from what was expected. |
| `node tests/model-check/start.ts` | Does the same, then serves a page at http://127.0.0.1:5190 to try the models with your own webcam, hands and words. Stop it with Ctrl+C. |

The page never opens the camera or microphone until you press the button for it. The camera picture stays in the browser.

## What the samples show

The movement samples are body points of real children from the study, stored in the model file. All other samples are made up. They show that the files load and that the models react in the right direction. They do not show how often a model is right about real children. Those results are in [the ML documents](../../docs/ml/).

## Limits

- **Touch** learned from fingers on glass, so it gives no answer for a mouse. The page can count a mouse as a finger, only to show the model running.
- **Attention** compares a round with other children. Here these are 40 made-up rounds, so the answer is only an example.
- **Looking** has only its sums checked by the samples. The eye model itself runs on the page, with a camera.
- **Speech** needs its own program ([how to start it](../../ml/speech_service/README.md)). The page finds it at http://127.0.0.1:8000, or at the address in `SPEECH_MODEL_URL`.
