"""NeuroBridge speech service: which sounds of a known word or sentence were probably said wrongly?

    from infer import scores
    result = scores(wav_16k_mono, ['we', 'call', 'it', 'bear'])

wav_16k_mono: a float array, one channel, 16,000 samples per second. words: what the speaker was asked to say, in order.
Returns one entry per word: {'word', 'sounds': [{'sound', 'start', 'end', 'chance_wrong', 'flag', 'flag_child'}]} with times in seconds.
flag uses CUT (all speakers), flag_child uses CUT_CHILD (chosen on children). For a therapist's attention only; not a diagnosis.

The model is round two's winner (a GRU that reads all sounds of the sentence), trained on speechocean762. The public recogniser
facebook/wav2vec2-lv-60-espeak-cv-ft is downloaded from Hugging Face on first use (about 1.2 GB)."""
import json
import re
from pathlib import Path

import numpy as np
import torch
import torchaudio
from safetensors.torch import load_file
from torch import nn

HERE = Path(__file__).resolve().parent
RECOGNISER, STEP_SECONDS = 'facebook/wav2vec2-lv-60-espeak-cv-ft', .02  # the recogniser gives one frame every 20 ms
SYMBOLS = {  # the recogniser's symbols that count as each English sound
    'AA': 'ɑː ɑ ɑːɹ ɒ', 'AE': 'æ a', 'AH': 'ʌ ə ɐ əl', 'AO': 'ɔː ɔ ɔːɹ oːɹ ɑː', 'AW': 'aʊ', 'AY': 'aɪ', 'B': 'b', 'CH': 'tʃ', 'D': 'd ɾ', 'DH': 'ð', 'EH': 'ɛ ɛɹ e', 'ER': 'ɚ ɜː ɜ ɹ',
    'EY': 'eɪ e eː', 'F': 'f', 'G': 'ɡ', 'HH': 'h', 'IH': 'ɪ ᵻ ɪɹ i', 'IY': 'iː i', 'JH': 'dʒ', 'K': 'k', 'L': 'l əl ɫ', 'M': 'm', 'N': 'n', 'NG': 'ŋ', 'OW': 'oʊ əʊ o oː', 'OY': 'ɔɪ', 'P': 'p',
    'R': 'ɹ r ɚ ɑːɹ ɔːɹ ɛɹ ɪɹ ʊɹ', 'S': 's', 'SH': 'ʃ', 'T': 't ɾ ʔ', 'TH': 'θ', 'UH': 'ʊ ʊɹ', 'UW': 'uː u ʉ', 'V': 'v', 'W': 'w', 'Y': 'j', 'Z': 'z', 'ZH': 'ʒ'}
SOUNDS = sorted(SYMBOLS)
SETTINGS = json.load(open(HERE / 'gru.json', encoding='utf8'))
CUT, CUT_CHILD = SETTINGS['cut'], SETTINGS['cut_child']
HALF = any(getattr(torch.cpu, name, lambda: False)() for name in ('_is_avx512_bf16_supported', '_is_amx_tile_supported'))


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


class Scorer:
    def __init__(self, folder=HERE, recogniser=RECOGNISER):
        from huggingface_hub import hf_hub_download
        from transformers import Wav2Vec2ForCTC
        vocab = json.load(open(hf_hub_download(recogniser, 'vocab.json'), encoding='utf8'))
        self.ids, self.blank = {s: [vocab[v] for v in names.split() if v in vocab] for s, names in SYMBOLS.items()}, vocab['<pad>']
        self.recogniser = Wav2Vec2ForCTC.from_pretrained(recogniser).eval()
        weights = load_file(str(Path(folder) / 'gru.safetensors')); self.nets = []
        for k in range(SETTINGS['members']):
            net = Tagger(); net.load_state_dict({n.split('.', 1)[1]: v for n, v in weights.items() if n.startswith(f'{k}.')}); self.nets.append(net.eval())
        self.mean, self.sd = np.array(SETTINGS['mean'], dtype=np.float32), np.array(SETTINGS['sd'], dtype=np.float32)
        self._dictionary = None

    def sounds_of(self, word):
        """The word's sounds from the CMU dictionary (its first pronunciation, stress marks removed), or None when the word is not in it."""
        if self._dictionary is None:
            import cmudict
            self._dictionary = cmudict.dict()
        found = self._dictionary.get(re.sub(r"[^a-z']", '', word.lower()))
        return [re.sub(r'\d', '', p) for p in found[0]] if found else None

    @torch.no_grad()  # set here and not once at start-up, because that setting does not carry over to other threads (a web server answers in threads)
    def score_sounds(self, wav_16k_mono, words):
        """words: a list of (word, [sounds]) with sounds from SOUNDS."""
        sounds = [s for _, w in words for s in w]
        if not sounds or any(s not in SOUNDS for s in sounds):
            raise ValueError(f'sounds must come from {SOUNDS}')
        x = torch.as_tensor(np.asarray(wav_16k_mono, dtype=np.float32)); z = (x - x.mean()) / (x.std() + 1e-7)
        # Half precision as in training, but only where the processor can do it. Others imitate it, which took 20 times longer on a laptop.
        # Without it the chances move in the third decimal.
        with torch.autocast('cpu', torch.bfloat16, enabled=HALF):
            logits = self.recogniser(z[None]).logits[0]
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
