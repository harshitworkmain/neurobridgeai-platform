# Speech service

Scores the sounds of a known word or sentence: for each expected sound, the chance that an expert would mark it as said wrongly. A therapist uses it to choose what to listen to first. It is never a mark for the child.

The model is round two's winner (a GRU that reads all the sounds of the sentence). On 125 new speakers it reached 90.9% macro accuracy; on the children among them 88%, and 91% with the cut-off chosen on children, which is the one this service reports.

The platform's server is Node and this model needs Python and a speech recogniser of more than a gigabyte, so it runs here, on its own, and the platform sends it one recording at a time.

## Run it

```
pip install -r requirements.txt        # and install the program ffmpeg
python server.py                       # http://127.0.0.1:8000
```

Then, in the platform's `.env`: `SPEECH_MODEL_URL=http://127.0.0.1:8000`.

On another machine, give both sides the same secret and listen on every address: `HOST=0.0.0.0 SPEECH_MODEL_KEY=... python server.py`, with `SPEECH_MODEL_KEY` set in the platform's `.env` too. The service refuses to listen on an open address without a key. Put HTTPS in front of it: recordings of children travel on this line.

`gru.safetensors`, the trained numbers (0.7 MB), is not in the repository. Copy it from the project library, `ml-results/portable/speech-service/gru.safetensors`, into this folder.

## What it needs

- Python 3.10 or later, the packages in `requirements.txt`, and ffmpeg. No graphics card.
- The public recogniser `facebook/wav2vec2-lv-60-espeak-cv-ft` from Hugging Face (about 1.2 GB, downloaded on first start; about 2.5 GB of memory).
- About 2 seconds of computing for each second of sound, on one processor core. Recordings are scored one at a time, and only the first 30 seconds of each are listened to.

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

- `server.py`: the door. `test_server.py` tries it without the model: `python -m unittest test_server.py`.
- `infer.py`: alignment, measures and the network. `gru.json`: scaling numbers, cut-offs, scores, padding rule.
- `test_infer.py`, `expected.json`: three recordings of the locked test with the tournament's chances. The recordings themselves are in the project library (`ml-results/portable/speech-service/test/`); put them in `test/` here and `python test_infer.py` must end with "passed".

## Checked on the cloud, 26 December 2026

With ffmpeg 6.1 and the real model, on the three test recordings turned into what browsers record (webm, ogg and mp4): every request answered in about a second. The chances moved by at most 0.02 from the tournament's, with the middle difference under 0.001, and one flag of 45 changed. Start times moved by up to 0.08 seconds. An unknown word and half a second of silence were both refused.

`cut` is always the cut-off chosen on children (0.0024). For adults the general one in `gru.json` (0.0108) fits better.

## Limits

- Trained on Mandarin speakers of English reading sentences aloud (speechocean762, CC BY 4.0), half of them children. It has not been tested on children with a speech sound disorder, on Indian English, or on any other language.
- About 1 in 4 flags is right.
- For a therapist's attention only. Never show a child that a sound was "wrong".
