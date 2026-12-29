# Speech service

Scores the sounds of a known word or sentence: for each expected sound, the chance that an expert would mark it as said wrongly. A therapist uses it to choose what to listen to first. It is never a mark for the child.

The model is round two's winner (a GRU that reads all the sounds of the sentence). On 27 December 2026 it was trained again with 12 adults of a second study, because the first version was right for only 53% there. At the cut-off this service reports, its macro accuracy is 87% on 125 new speakers of the first study (82% on the children among them) and 79% on 12 new speakers of the second. In cross-validation it was 89% and 76%. [All tests](../../docs/ml/external-validation/report.md).

The platform's server is Node and this model needs Python and a large speech recogniser, so it runs here, on its own, and the platform sends it one recording at a time.

## Run it

From the main folder of the project:

```
python ml/speech_service/start.py      # http://127.0.0.1:8000
```

The first time, this installs the packages, ffmpeg and the recogniser (about 1.5 GB to download) in the folder `local-only/Neurobridge speech`, which git ignores. From the download it makes one file of 0.65 GB and then deletes the download. After that it starts in seconds and without the internet. Stop it with Ctrl+C. To remove everything, delete that folder.

To install the parts yourself instead: `pip install -r requirements.txt`, install ffmpeg, then `python server.py`.

Then, in the platform's `.env`: `SPEECH_MODEL_URL=http://127.0.0.1:8000`, and start the platform's server again.

On another machine, give both sides the same secret and listen on every address: `HOST=0.0.0.0 SPEECH_MODEL_KEY=... python server.py`, with `SPEECH_MODEL_KEY` set in the platform's `.env` too. The service refuses to listen on an open address without a key. Put HTTPS in front of it: recordings of children travel on this line.

`gru.safetensors`, the trained numbers (0.7 MB), is not in the repository. Copy it from the project library, `ml-results/portable/speech-service/retrained/gru.safetensors`, into this folder.

## What it needs

- Python 3.10 or later, the packages in `requirements.txt`, and ffmpeg. No graphics card.
- The public recogniser `facebook/wav2vec2-lv-60-espeak-cv-ft` from Hugging Face (Apache 2.0, a download of 1.26 GB on the first start). `prepare.py` turns it into `recogniser.safetensors`, 0.65 GB of 16-bit numbers.
- About 2 seconds of computing for each second of sound on one processor core of the cloud machine. On a laptop (Intel i5-1240P, Windows, 28 December 2026) a recording of 2 to 4 seconds took about 1 second. Recordings are scored one at a time, and only the first 30 seconds of each are listened to.

## Memory

Measured on a Windows laptop (Intel i5-1240P) on 28 December 2026, with the three test recordings and longer ones made from them:

| | Before | Now |
|---|---|---|
| In use after a recording | 1.65 GB | 0.90 to 0.95 GB |
| Highest, with 29 seconds of speech | 2.28 GB | 1.03 GB |
| After 10 minutes without a recording | 1.65 GB | 0.25 GB |

The recogniser's numbers are read where they lie in the file, and let go after a rest. The next recording brings them back in about a second.

The speech model was trained and tested with 16-bit sums in the recogniser. A processor without such sums of its own imitates them, many times slower, so there the service does 32-bit sums from the same file. On every recording behind the reported numbers (69,578 sounds) this changed almost nothing: 87.35% before and now on 125 new speakers of the first study (the children among them 82.24% and 82.26%), 79.11% and 78.98% on 12 new speakers of the second. 1.14% of the flags changed. The cross-validation result, 76%, was not run again. The answers also move a little with the number of processor threads: one last digit in one table changed 0.2% of the flags and no accuracy figure. How all this was measured: [the report](../../docs/ml/speech-memory/report.md).

| Setting | Meaning | Default |
|---|---|---|
| `SPEECH_SUMS` | `16` or `32` | `16` on a processor with 16-bit sums of its own, otherwise `32` |
| `SPEECH_REST_AFTER` | Seconds without a recording before the recogniser's numbers are let go. `0`: never | `600` |
| `SPEECH_RECOGNISER_FOLDER` | Where the recogniser's file is made and read | Beside `infer.py`. `start.py` puts it in `local-only/Neurobridge speech` |

## The door

| | |
|---|---|
| `POST /score` | `{"audio": base64, "mimeType": "audio/webm", "audio/ogg" or "audio/mp4", "text": "we call it bear"}` |
| 200 | `{"model", "modelId", "cut", "words": [{"word", "sounds": [{"sound", "start", "end", "chance"}]}]}` |
| 422 | The recording cannot be scored: a word that is not in the dictionary, a recording shorter than 0.15 seconds for each expected sound, or one too quiet to hear anything in |
| 401 | The key is missing or wrong |
| `GET /health` | `{"ready": true}` |

Nothing is kept. A recording is held in memory while it is scored, and no request is written to a log. An `audio/mp4` recording passes through a temporary file that is deleted at once.

## Words to sounds

The CMU dictionary, first pronunciation, stress marks removed, 39 sounds. A word that is not in it cannot be scored, because every expected sound is needed to find the others in the recording. To add a word or overrule the dictionary, write it in `pronunciations.json`: `{"neurobridge": ["N", "UH", "R", "OW", "B", "R", "IH", "JH"]}`.

## Files

- `start.py`: sets everything up the first time, then starts `server.py`.
- `server.py`: the door. `test_server.py` tries it without the model: `python -m unittest test_server.py`.
- `prepare.py`: makes `recogniser.safetensors` from the download, once.
- `infer.py`: the recogniser, alignment, measures and the network. `gru.json`: scaling numbers, cut-offs, scores, padding rule.
- `test_infer.py`, `expected.json`: three recordings of the locked test with the tournament's chances. The recordings themselves are in the project library (`ml-results/portable/speech-service/test/`); put them in `test/` here and `python test_infer.py` must end with "passed".

## Checked on the cloud, 26 December 2026

With ffmpeg 6.1 and the real model, on the three test recordings turned into what browsers record (webm, ogg and mp4): every request answered in about a second. The chances moved by at most 0.02 from the tournament's, with the middle difference under 0.001, and one flag of 45 changed. Start times moved by up to 0.08 seconds. An unknown word and half a second of silence were both refused.

That check used the first version of the model. `cut` is now the general cut-off (0.0673) for everybody. The one chosen on children (0.0121) finds more of their wrong sounds (88% instead of 68%), but only 1 flag in 7 is right instead of 1 in 4, and on the 12 new speakers of the second study it is right for only 67% (66 to 68), because it flags two of every three sounds. That was worked out after the other results were known.

## Limits

- Trained on Mandarin speakers of English reading sentences aloud (speechocean762, CC BY 4.0), half of them children, and on 12 adults with first languages Arabic, Hindi, Korean, Mandarin, Spanish and Vietnamese (L2-ARCTIC, CC BY-NC 4.0). **So the trained numbers are for non-commercial use only.**
- No study is left to test this version from outside. It has not been tested on children with a speech sound disorder, on Indian English, or on any other language.
- About 1 in 4 flags is right on children, and 1 in 3 on adults.
- **It misses real errors, so no flag does not mean the speech is fine.** It finds 68% of the wrong sounds of children. In the three test recordings it flags none of the 5 sounds the experts marked.
- For a therapist's attention only. Never show a child that a sound was "wrong".
