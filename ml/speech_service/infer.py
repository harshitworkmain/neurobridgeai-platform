"""NeuroBridge speech service: which sounds of a known word or sentence were probably said wrongly?

    from infer import scores
    result = scores(wav_16k_mono, ['we', 'call', 'it', 'bear'])

wav_16k_mono: a float array, one channel, 16,000 samples per second. words: what the speaker was asked to say, in order.
Returns one entry per word: {'word', 'sounds': [{'sound', 'start', 'end', 'chance_wrong', 'flag', 'flag_child'}]} with times in seconds.
flag uses CUT (all speakers), flag_child uses CUT_CHILD (chosen on children). For a therapist's attention only; not a diagnosis.

The model is round two's winner (a GRU that reads all sounds of the sentence), trained on speechocean762 and L2-ARCTIC. The public recogniser
facebook/wav2vec2-lv-60-espeak-cv-ft is read from recogniser.safetensors, which prepare.py makes once (it downloads 1.26 GB and writes 0.65 GB).

Memory: the recogniser's numbers stay in their file and the system brings them in as they are used, so they are not the program's own memory,
and after REST_AFTER seconds without a recording they are let go again. See README.md, "Memory"."""
import json
import mmap
import os
import re
import subprocess
import sys
import threading
import time
import warnings
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
import torchaudio
from safetensors.torch import load_file
from torch import nn

HERE = Path(__file__).resolve().parent
STEP_SECONDS = .02  # the recogniser gives one frame every 20 ms
PIECE = 250  # frames (5 seconds) that go through the recogniser's first layers at once
# How the recogniser does its sums. '16': in 16-bit numbers (bfloat16), as when the model was trained and tested. '32': in 32-bit numbers, from the same
# 16-bit file. A processor without 16-bit sums of its own (AVX-512 BF16 or AMX) imitates them, 2 to 20 times slower, so the default follows the processor.
# SPEECH_SUMS overrules it.
SUMS = os.environ.get('SPEECH_SUMS') or ('16' if any(getattr(torch.cpu, has, lambda: False)() for has in ('_is_avx512_bf16_supported', '_is_amx_tile_supported')) else '32')
REST_AFTER = float(os.environ.get('SPEECH_REST_AFTER', '600'))  # seconds without a recording before the recogniser's numbers are let go; 0 keeps them
SYMBOLS = {  # the recogniser's symbols that count as each English sound
    'AA': 'ɑː ɑ ɑːɹ ɒ', 'AE': 'æ a', 'AH': 'ʌ ə ɐ əl', 'AO': 'ɔː ɔ ɔːɹ oːɹ ɑː', 'AW': 'aʊ', 'AY': 'aɪ', 'B': 'b', 'CH': 'tʃ', 'D': 'd ɾ', 'DH': 'ð', 'EH': 'ɛ ɛɹ e', 'ER': 'ɚ ɜː ɜ ɹ',
    'EY': 'eɪ e eː', 'F': 'f', 'G': 'ɡ', 'HH': 'h', 'IH': 'ɪ ᵻ ɪɹ i', 'IY': 'iː i', 'JH': 'dʒ', 'K': 'k', 'L': 'l əl ɫ', 'M': 'm', 'N': 'n', 'NG': 'ŋ', 'OW': 'oʊ əʊ o oː', 'OY': 'ɔɪ', 'P': 'p',
    'R': 'ɹ r ɚ ɑːɹ ɔːɹ ɛɹ ɪɹ ʊɹ', 'S': 's', 'SH': 'ʃ', 'T': 't ɾ ʔ', 'TH': 'θ', 'UH': 'ʊ ʊɹ', 'UW': 'uː u ʉ', 'V': 'v', 'W': 'w', 'Y': 'j', 'Z': 'z', 'ZH': 'ʒ'}
SOUNDS = sorted(SYMBOLS)
SETTINGS = json.load(open(HERE / 'gru.json', encoding='utf8'))
CUT, CUT_CHILD = SETTINGS['cut'], SETTINGS['cut_child']


class UnknownWord(ValueError):
    """A word is not in the CMU dictionary and no pronunciation was given for it."""


class Tagger(nn.Module):
    """Reads all the sounds of one sentence in order and gives every sound a chance of being wrong."""

    def __init__(self, small=92, width=96):
        super().__init__()
        self.name, self.small = nn.Embedding(40, 24), nn.Linear(small, width - 24)
        self.body = nn.GRU(width, width // 2, 2, batch_first=True, bidirectional=True, dropout=.2)
        self.out = nn.Sequential(nn.LayerNorm(width), nn.Dropout(.2), nn.Linear(width, 1))

    def forward(self, s, x):
        return self.out(self.body(torch.cat([self.name(s), self.small(x)], 2))[0])[..., 0]


def align(logp, targets, blank=0):
    """Start and end frame of every sound: the path of best fit, with borders halfway between neighbours."""
    path, _ = torchaudio.functional.forced_align(logp[None], torch.tensor([targets]), blank=blank)
    spans, last, path = [], None, path[0].tolist()
    k = -1
    for t, s in enumerate(path):
        if s != blank and s != last:
            k += 1; spans.append([t, t + 1])
        elif s != blank:
            spans[k][1] = t + 1
        last = s
    assert len(spans) == len(targets)
    edge = lambda a, b: int(np.ceil((a[1] + b[0]) / 2))
    starts = [max(0, spans[0][0] - 3)] + [edge(a, b) for a, b in zip(spans, spans[1:])]
    ends = starts[1:] + [min(len(path), spans[-1][1] + 3)]
    return [(s, max(e, s + 1)) for s, e in zip(starts, ends)]


def recogniser_scores(logp, spans, sound_ids, blank):
    """Nine measures per sound of how well the recogniser's frames fit the expected sound."""
    other = logp.clone(); other[:, blank] = -1e9
    rows = []
    for (a, b), ids in zip(spans, sound_ids):
        seg = other[a:b]
        speech = torch.logsumexp(seg, 1)
        target = torch.logsumexp(seg[:, ids], 1)
        rest = seg.clone(); rest[:, ids] = -1e9
        rival = rest.max(1).values
        p = torch.softmax(seg, 1).mean(0)
        rows.append([target.max(), (target - speech).max(), (target - speech).mean(), (target - rival).max(), rival.max(), logp[a:b, blank].mean(), p[ids].sum(), -(p * torch.log(p + 1e-9)).sum(), np.log(b - a)])
    return np.array(rows, dtype=np.float32)


class Recogniser:
    """The public recogniser (wav2vec 2.0, 24 layers), written out in full so that the service needs no other package for it.
    It does the same sums in the same order as the transformers package, and test_infer.py checks that the answers have not moved."""
    KINDS = {'BF16': torch.bfloat16, 'F32': torch.float32}

    def __init__(self, folder=HERE):
        self.about = json.load(open(Path(folder) / 'recogniser.json', encoding='utf8'))
        with open(Path(folder) / 'recogniser.safetensors', 'rb') as file:
            try:
                held = mmap.mmap(file.fileno(), 0, access=mmap.ACCESS_READ)  # the numbers are used where they lie in the file, and never written
            except (OSError, ValueError):  # a system that cannot do that reads the file into the program's own memory: same answers, more memory
                held = bytearray(file.read())
        size = int.from_bytes(held[:8], 'little'); listed = json.loads(held[8:8 + size])
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')  # torch warns that these numbers cannot be written to, which is meant
            self.w = {name: torch.frombuffer(held, dtype=self.KINDS[d['dtype']], count=int(np.prod(d['shape'])), offset=8 + size + d['data_offsets'][0]).view(d['shape'])
                      for name, d in listed.items() if name != '__metadata__'}
        # The position layer's table is kept as a length and a direction and multiplied out here, in 32 bits, as the transformers package does it
        self.w['position.weight'] = torch._weight_norm(self.w.pop('position.weight_v'), self.w.pop('position.weight_g'), 2).to(torch.bfloat16 if SUMS == '16' else torch.float32)

    def __call__(self, wav):
        """wav: (1, samples), mean 0 and spread 1. Returns (frames, symbols), one frame every 20 ms."""
        w, about = self.w, self.about
        norm = lambda x, name: F.layer_norm(x, x.shape[-1:], w[name + '.weight'], w[name + '.bias'], 1e-5)
        wide = (lambda t: t) if SUMS == '16' else (lambda t: t.float())  # for 32-bit sums a table is widened while it is used, and that copy is dropped again
        line = lambda x, name: F.linear(x, wide(w[name + '.weight']), wide(w[name + '.bias']))
        # The first seven layers turn 16,000 numbers a second into 50 frames a second. They take the most working memory, and a frame depends
        # only on the 400 numbers under it, so a long recording goes through them in pieces of PIECE frames: the same frames, less memory at once.
        frames, pieces = (wav.shape[1] - 400) // 320 + 1, []
        for a in range(0, frames, PIECE):
            h = wav[:, None, 320 * a:320 * (min(a + PIECE, frames) - 1) + 400]
            for i, stride in enumerate(about['conv_stride']):
                h = F.conv1d(h, wide(w[f'conv.{i}.conv.weight']), wide(w[f'conv.{i}.conv.bias']), stride=stride)
                h = F.gelu(norm(h.transpose(-2, -1), f'conv.{i}.layer_norm').transpose(-2, -1))
            pieces.append(h)
        h = torch.cat(pieces, 2)
        h = line(norm(h.transpose(1, 2), 'projection.layer_norm'), 'projection.projection')
        place = F.conv1d(h.transpose(1, 2), w['position.weight'], wide(w['position.bias']), padding=about['pos_kernel'] // 2, groups=about['pos_groups'])[:, :, :-1]
        h = h + F.gelu(place).transpose(1, 2)
        heads = about['heads']
        for k in range(about['layers']):
            x = norm(h, f'layer.{k}.layer_norm')
            q, key, v = (line(x, f'layer.{k}.attention.{part}_proj').view(1, frames, heads, -1).transpose(1, 2) for part in 'qkv')
            x = F.scaled_dot_product_attention(q, key, v).transpose(1, 2).contiguous().reshape(1, frames, -1).contiguous()
            h = h + line(x, f'layer.{k}.attention.out_proj')
            h = h + line(F.gelu(line(norm(h, f'layer.{k}.final_layer_norm'), f'layer.{k}.feed_forward.intermediate_dense')), f'layer.{k}.feed_forward.output_dense')
        return line(norm(h, 'layer_norm'), 'lm_head')[0]


class Scorer:
    def __init__(self, folder=HERE, rest_after=REST_AFTER, recogniser_folder=None):
        """folder holds gru.safetensors. recogniser_folder holds recogniser.safetensors and recogniser.json, which are made on this machine:
        the argument, or SPEECH_RECOGNISER_FOLDER, or the same folder."""
        self.folder, self.rest_after, self.recogniser, self.used, self.door, self.watch = Path(folder), rest_after, None, time.time(), threading.Lock(), None
        self.recogniser_folder = Path(recogniser_folder or os.environ.get('SPEECH_RECOGNISER_FOLDER') or folder)
        if not (self.recogniser_folder / 'recogniser.safetensors').exists():  # in a process of its own, so that the memory it takes is given back at once
            subprocess.run([sys.executable, str(HERE / 'prepare.py'), str(self.recogniser_folder)], check=True)
        vocab = json.load(open(self.recogniser_folder / 'recogniser.json', encoding='utf8'))['vocab']
        self.ids, self.blank = {s: [vocab[v] for v in names.split() if v in vocab] for s, names in SYMBOLS.items()}, vocab['<pad>']
        weights = load_file(str(Path(folder) / 'gru.safetensors')); self.nets = []
        for k in range(SETTINGS['members']):
            net = Tagger(); net.load_state_dict({n.split('.', 1)[1]: v for n, v in weights.items() if n.startswith(f'{k}.')}); self.nets.append(net.eval())
        self.mean, self.sd = np.array(SETTINGS['mean'], dtype=np.float32), np.array(SETTINGS['sd'], dtype=np.float32)
        self._dictionary, self._known = None, {}

    def sounds_of(self, word):
        """The word's sounds from the CMU dictionary (its first pronunciation, stress marks removed), or None when the word is not in it.
        The dictionary stays as the 3.6 MB of text it is: every word is looked up in that text and remembered."""
        key = re.sub(r"[^a-z']", '', word.lower())
        if key not in self._known:
            if self._dictionary is None:
                import cmudict
                with cmudict.dict_stream() as stream:
                    self._dictionary = b'\n' + stream.read()
            at = self._dictionary.find(b'\n' + key.encode() + b' ') if key else -1  # the word at the start of a line; its other pronunciations are written word(2)
            found = self._dictionary[at + len(key) + 2:self._dictionary.find(b'\n', at + 1)].split(b'#')[0].decode().split() if at >= 0 else None
            if len(self._known) > 20000:
                self._known.clear()
            self._known[key] = [re.sub(r'\d', '', p) for p in found] if found else None
        return self._known[key] and list(self._known[key])

    def listen(self, wav):
        """The recogniser's answer for one recording. Brings the recogniser in when it was resting."""
        with self.door:
            if self.recogniser is None:
                self.recogniser = Recogniser(self.recogniser_folder)
            with torch.autocast('cpu', torch.bfloat16, enabled=SUMS == '16'):  # 16-bit sums as in training; with 32-bit sums the chances move in the third decimal
                logits = self.recogniser(wav)
            self.used = time.time()
            if self.rest_after > 0:
                if self.watch:
                    self.watch.cancel()
                self.watch = threading.Timer(self.rest_after + 1, self.rest); self.watch.daemon = True; self.watch.start()
        return logits

    def rest(self, now=False):
        """Lets the recogniser's numbers go when no recording has come for a while. They come back with the next recording."""
        with self.door:
            if self.recogniser is not None and (now or time.time() - self.used >= self.rest_after):
                self.recogniser = None

    @torch.no_grad()  # set here and not once at start-up, because that setting does not carry over to other threads (a web server answers in threads)
    def score_sounds(self, wav_16k_mono, words):
        """words: a list of (word, [sounds]) with sounds from SOUNDS."""
        sounds = [s for _, w in words for s in w]
        if not sounds or any(s not in SOUNDS for s in sounds):
            raise ValueError(f'sounds must come from {SOUNDS}')
        x = torch.as_tensor(np.array(wav_16k_mono, dtype=np.float32)); z = (x - x.mean()) / (x.std() + 1e-7)
        logits = self.listen(z[None])
        logp = torch.log_softmax(logits.float(), 1)
        if len(logp) < 2 * len(sounds):
            raise ValueError(f'the recording is too short ({len(x) / 16000:.1f} s) for {len(sounds)} sounds')
        merged = torch.stack([logp[:, self.blank]] + [torch.logsumexp(logp[:, self.ids[s]], 1) for s in SOUNDS], 1)
        spans = align(merged, [1 + SOUNDS.index(s) for s in sounds])
        fit = recogniser_scores(logp, spans, [self.ids[s] for s in sounds], self.blank)
        heard = np.stack([torch.cat([merged[a:b].mean(0), merged[a:b].max(0).values]).numpy() for a, b in spans])
        place = np.array([j for _, w in words for j in range(len(w))]); size = np.array([len(w) for _, w in words for _ in w])
        start, end = np.array([a for a, _ in spans]) * STEP_SECONDS, np.array([b for _, b in spans]) * STEP_SECONDS
        small = np.c_[fit, heard, place / size, place == 0, np.log(end - start + .01)].astype(np.float32)
        # The tournament scored sentences in batches padded to the longest one (33 to 46 sounds), and the network reads the padding too.
        # Padding every sentence to 40 sounds repeats the tournament's chances and its locked-test score; without it some last sounds of a sentence change.
        n = max(len(sounds), SETTINGS['pad_to']); X, S = torch.zeros(1, n, small.shape[1]), torch.zeros(1, n, dtype=torch.long)
        X[0, :len(sounds)], S[0, :len(sounds)] = torch.tensor((small - self.mean) / self.sd), torch.tensor([SOUNDS.index(s) for s in sounds])
        chance = np.mean([torch.sigmoid(net(S, X)).numpy()[0, :len(sounds)] for net in self.nets], 0)
        out, k = [], 0
        for word, w in words:
            out.append({'word': word, 'sounds': [{'sound': s, 'start': round(float(start[k + j]), 2), 'end': round(float(end[k + j]), 2), 'chance_wrong': float(chance[k + j]),
                                                  'flag': bool(chance[k + j] >= CUT), 'flag_child': bool(chance[k + j] >= CUT_CHILD)} for j, s in enumerate(w)]})
            k += len(w)
        return out

    def scores(self, wav_16k_mono, words, pronunciations=None):
        """words: list of words. pronunciations: optional {word: [sounds]} for words the CMU dictionary does not have (or to overrule it).
        A word that is in neither raises UnknownWord, because every expected sound is needed to find the others in the recording."""
        given = {k.lower(): v for k, v in (pronunciations or {}).items()}; listed = [(w, given.get(w.lower()) or self.sounds_of(w)) for w in words]
        missing = [w for w, s in listed if not s]
        if missing:
            raise UnknownWord(f'no pronunciation for {missing}; pass pronunciations={{word: [sounds]}} with sounds from {SOUNDS}')
        return self.score_sounds(wav_16k_mono, listed)


_scorer = None


def scores(wav_16k_mono, words, pronunciations=None):
    global _scorer
    _scorer = _scorer or Scorer()
    return _scorer.scores(wav_16k_mono, words, pronunciations)
