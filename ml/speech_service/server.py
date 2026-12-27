"""The door between the platform's server and the speech model.

    python server.py            listens on 127.0.0.1:8000
    PORT=9000 HOST=0.0.0.0 SPEECH_MODEL_KEY=... python server.py

POST /score  {"audio": base64, "mimeType": "audio/webm" | "audio/ogg" | "audio/mp4", "text": "we call it bear"}
  200  {"model", "modelId", "cut", "words": [{"word", "sounds": [{"sound", "start", "end", "chance"}]}]}
  422  {"error": why}   the recording was read but cannot be scored: an unknown word, too short, no sound
GET /health  {"ready": true}

`chance` is the chance that an expert would mark the sound as said wrongly, and `cut` is the one cut-off for everybody, the one its published accuracy was measured with.
The platform sets SPEECH_MODEL_URL to this address, and SPEECH_MODEL_KEY to the same secret as here.
Nothing is kept: a recording is held in memory while it is scored, and no request is written to a log."""
import base64
import hashlib
import hmac
import json
import os
import re
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
MOST_BYTES = 12 * 1024 * 1024  # a request larger than this is refused unread
MOST_SECONDS = 30              # of a recording that are listened to: a second of sound takes about two to score
LEAST_SECONDS = 0.15           # for each expected sound. Less than that is not somebody saying the words.
LEAST_LOUD = 0.01              # of the loudest a recording can be. Below that there is only hiss.
MOST_WORDS = 60
FORMATS = {'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4'}
MODEL = 'GRU over the sounds of the sentence'


class CannotScore(ValueError):
    """The request was understood, but this recording cannot be given a score."""


def words_of(text):
    """The words the child was asked to say, without marks."""
    return re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", text)[:MOST_WORDS]


def decode(sound, mime_type):
    """What the browser recorded, as 16,000 numbers a second on one channel. ffmpeg may read only what it is handed, never a file or an address."""
    mime_type = mime_type.split(';')[0].strip().lower()  # browsers send "audio/webm;codecs=opus"
    if mime_type not in FORMATS:
        raise CannotScore('this kind of recording is not read')
    import numpy as np
    # An mp4 recording keeps its index at the end, which a pipe cannot go back for, so it is written to a file that only ffmpeg reads
    if mime_type == 'audio/mp4':
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'sound.mp4'
            path.write_bytes(sound)
            done = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-protocol_whitelist', 'file', '-f', 'mp4', '-i', str(path), '-vn', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-t', str(MOST_SECONDS), 'pipe:1'],
                                  capture_output=True, timeout=120)
    else:
        done = subprocess.run(['ffmpeg', '-v', 'error', '-protocol_whitelist', 'pipe', '-f', FORMATS[mime_type], '-i', 'pipe:0', '-vn', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-t', str(MOST_SECONDS), 'pipe:1'],
                              input=sound, capture_output=True, timeout=120)
    wav = np.frombuffer(done.stdout, dtype=np.float32)
    if done.returncode or len(wav) < 1600 or not np.isfinite(wav).all():
        raise CannotScore('the recording could not be read')
    if float(np.abs(wav).max()) < LEAST_LOUD:
        raise CannotScore('the recording is too quiet to hear anything in')
    return wav


def long_enough(seconds, sounds):
    """Hiss of half a second would otherwise get a chance for every sound of the word, and all of them high."""
    return seconds >= LEAST_SECONDS * sounds


def model_id(folder=HERE):
    """Changes whenever the trained numbers change, so the platform can tell which model wrote a note."""
    mark = hashlib.sha256()
    for name in ('gru.safetensors', 'gru.json', 'pronunciations.json'):
        if (Path(folder) / name).exists():
            mark.update((Path(folder) / name).read_bytes())
    return mark.hexdigest()[:12]


def real_score():
    """Loads the model once. Returns score(sound, mime_type, text) -> (words, cut)."""
    import infer
    scorer, busy = infer.Scorer(), threading.Lock()
    said = HERE / 'pronunciations.json'
    pronunciations = json.loads(said.read_text(encoding='utf8')) if said.exists() else {}

    def score(sound, mime_type, text):
        words = words_of(text)
        if not words:
            raise CannotScore('there are no words to listen for')
        wav = decode(sound, mime_type)
        given = {k.lower(): v for k, v in pronunciations.items()}
        sounds = sum(len(given.get(w.lower()) or scorer.sounds_of(w) or []) for w in words)
        if not long_enough(len(wav) / 16000, sounds):
            raise CannotScore('the recording is too short for these words')
        try:
            with busy:  # the model uses every processor core, so one recording at a time
                result = scorer.scores(wav, words, pronunciations)
        except ValueError as err:  # an unknown word, or a recording too short for its sounds
            raise CannotScore(str(err)[:200]) from None
        return result, infer.CUT

    return score


def reply_for(result, cut, mark):
    return {'model': MODEL, 'modelId': mark, 'cut': cut, 'words': [
        {'word': w['word'][:60], 'sounds': [{'sound': s['sound'], 'start': s['start'], 'end': s['end'], 'chance': min(1.0, max(0.0, float(s['chance_wrong'])))} for s in w['sounds']]} for w in result]}


def make_handler(score, key='', mark='test'):
    class Handler(BaseHTTPRequestHandler):
        def send(self, status, body):
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            self.send(200, {'ready': True}) if self.path == '/health' else self.send(404, {'error': 'not found'})

        def do_POST(self):
            if self.path != '/score':
                return self.send(404, {'error': 'not found'})
            if key and not hmac.compare_digest(self.headers.get('Authorization', '').encode(), f'Bearer {key}'.encode()):
                return self.send(401, {'error': 'the key is missing or wrong'})
            try:
                size = int(self.headers.get('Content-Length', ''))
            except ValueError:
                return self.send(411, {'error': 'the length is missing'})
            if not 0 < size <= MOST_BYTES:
                return self.send(413, {'error': 'too large'})
            try:
                body = json.loads(self.rfile.read(size))
                audio, mime_type, text = body['audio'], body['mimeType'], body['text']
                if not all(isinstance(v, str) for v in (audio, mime_type, text)) or len(text) > 600:
                    raise ValueError
                sound = base64.b64decode(audio, validate=True)
            except (ValueError, KeyError, TypeError):
                return self.send(400, {'error': 'send {"audio": base64, "mimeType", "text"}'})
            try:
                result, cut = score(sound, mime_type, text)
            except CannotScore as err:
                return self.send(422, {'error': str(err)})
            except Exception as err:  # never the recording or the words, only the kind of fault
                print('Could not score a recording:', type(err).__name__, flush=True)
                return self.send(500, {'error': 'the model failed'})
            self.send(200, reply_for(result, cut, mark))

        def log_message(self, *_):  # no addresses and no requests in the log
            pass

    return Handler


def main():
    host, port, key = os.environ.get('HOST', '127.0.0.1'), int(os.environ.get('PORT', '8000')), os.environ.get('SPEECH_MODEL_KEY', '')
    if host not in ('127.0.0.1', 'localhost', '::1') and not key:
        raise SystemExit('Set SPEECH_MODEL_KEY before listening on an address other machines can reach.')
    print('Loading the speech model (the first start downloads the recogniser, about 1.2 GB)...', flush=True)
    server = ThreadingHTTPServer((host, port), make_handler(real_score(), key, model_id()))
    print(f'Speech service ready on http://{host}:{port}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
