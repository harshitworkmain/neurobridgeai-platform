"""Find each sound in the recordings, then describe it: audio measures, recogniser scores, sound pictures and frozen speech-model features."""
import glob
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import soundfile as sf
import torch
import torchaudio
from transformers import Wav2Vec2ForCTC, Wav2Vec2Model, WavLMModel, WhisperFeatureExtractor, WhisperModel

RECOGNISER, WAV2VEC, WAVLM, WHISPER = 'facebook/wav2vec2-lv-60-espeak-cv-ft', 'facebook/wav2vec2-base', 'microsoft/wavlm-base-plus', 'openai/whisper-base'
RATE, STEP = 16000, 320  # the recogniser gives one frame every 20 ms
SYMBOLS = {  # the recogniser's symbols that count as each English sound
    'AA': 'ɑː ɑ ɑːɹ ɒ', 'AE': 'æ a', 'AH': 'ʌ ə ɐ əl', 'AO': 'ɔː ɔ ɔːɹ oːɹ ɑː', 'AW': 'aʊ', 'AY': 'aɪ', 'B': 'b', 'CH': 'tʃ', 'D': 'd ɾ', 'DH': 'ð', 'EH': 'ɛ ɛɹ e', 'ER': 'ɚ ɜː ɜ ɹ',
    'EY': 'eɪ e eː', 'F': 'f', 'G': 'ɡ', 'HH': 'h', 'IH': 'ɪ ᵻ ɪɹ i', 'IY': 'iː i', 'JH': 'dʒ', 'K': 'k', 'L': 'l əl ɫ', 'M': 'm', 'N': 'n', 'NG': 'ŋ', 'OW': 'oʊ əʊ o oː', 'OY': 'ɔɪ', 'P': 'p',
    'R': 'ɹ r ɚ ɑːɹ ɔːɹ ɛɹ ɪɹ ʊɹ', 'S': 's', 'SH': 'ʃ', 'T': 't ɾ ʔ', 'TH': 'θ', 'UH': 'ʊ ʊɹ', 'UW': 'uː u ʉ', 'V': 'v', 'W': 'w', 'Y': 'j', 'Z': 'z', 'ZH': 'ʒ'}
SOUNDS = sorted(SYMBOLS)


def read_labels(root):
    """One row per sound. A sound is wrong when the average of the five experts is under 0.5 (0 wrong, 1 heavy accent, 2 right)."""
    scores, rows = json.load(open(root / 'resource/scores.json')), []
    pairs = lambda f: dict(line.split() for line in open(f))
    for part in ('train', 'test'):
        age, who, sex, wav = (pairs(root / part / f) for f in ('spk2age', 'utt2spk', 'spk2gender', 'wav.scp'))
        for u, s in who.items():
            for k, w in enumerate(scores[u]['words']):
                for j, (p, a) in enumerate(zip(w['phones'], w['phones-accuracy'])):
                    rows.append((part, s, int(age[s]), sex[s], u, wav[u], k, w['text'], j, len(w['phones']), p.rstrip('012'), a))
    d = pd.DataFrame(rows, columns='part speaker age sex recording file word_number word place sounds_in_word sound score'.split())
    return d.assign(wrong=(d.score < .5).astype(int), child=(d.age < 16).astype(int))


def align(logp, targets, blank):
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
    return [(s, max(e, s + 1)) for s, e in zip(starts, ends)], spans


def audio_measures(x, spans, mfcc, mel):
    c, m = mfcc(x)[..., :].numpy(), torch.log(mel(x) + 1e-6).numpy()  # one column every 10 ms
    c, m = c - c.mean(1, keepdims=True), m - m.mean()
    d = np.gradient(c, axis=1)
    rows, pictures = [], []
    pad = np.pad(m, ((0, 0), (32, 32)), mode='edge')
    typical = np.median([b - a for a, b in spans])
    for a, b in spans:
        i, j = 2 * a, min(2 * b, c.shape[1]); i = min(i, j - 1); third = max(1, (j - i) // 3)
        s = slice(i, j)
        rows.append(np.concatenate([c[:, s].mean(1), c[:, s].std(1), d[:, s].mean(1), c[:, i:i + third].mean(1) - c[:, j - third:j].mean(1), [np.log(b - a), np.log((b - a) / typical), m[:, s].mean(), m[:, s].max(), m[:13, s].mean() - m[27:, s].mean()]]))
        mid = (i + j) // 2 + 32
        pictures.append(pad[:, mid - 16:mid + 16])
    return rows, pictures


def recogniser_scores(logp, spans, sound_ids, blank):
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


def whisper_frames(model, f):
    """The encoder on the real length only, not padded to 30 seconds."""
    e = model.encoder
    h = torch.nn.functional.gelu(e.conv2(torch.nn.functional.gelu(e.conv1(f)))).permute(0, 2, 1)
    h = h + e.embed_positions.weight[:h.shape[1]]
    states = [h]
    for layer in e.layers:
        h = layer(h, None); h = h[0] if isinstance(h, tuple) else h; states.append(h)
    return torch.stack(states[1:]).mean(0)[0]


def main(root, out, shard, shards):
    torch.set_num_threads(1)
    d = read_labels(root)
    d = d[d.recording.isin(np.array_split(d.recording.unique(), shards)[shard])].reset_index(drop=True)
    tables = {k: [] for k in ('audio', 'pictures', 'recogniser', 'wav2vec2', 'wavlm', 'whisper')}
    vocab = json.load(open(glob.glob(f'/tmp/hf/models--{RECOGNISER.replace("/", "--")}/snapshots/*/vocab.json')[0]))
    ids = {s: [vocab[v] for v in names.split() if v in vocab] for s, names in SYMBOLS.items()}
    blank = vocab['<pad>']
    rec, w2v, wlm, wsp = Wav2Vec2ForCTC.from_pretrained(RECOGNISER).eval(), Wav2Vec2Model.from_pretrained(WAV2VEC).eval(), WavLMModel.from_pretrained(WAVLM).eval(), WhisperModel.from_pretrained(WHISPER, dtype=torch.float32).eval()
    tool = WhisperFeatureExtractor.from_pretrained(WHISPER)
    mfcc = torchaudio.transforms.MFCC(RATE, 13, melkwargs={'n_fft': 400, 'hop_length': 160, 'n_mels': 40})
    mel = torchaudio.transforms.MelSpectrogram(RATE, n_fft=400, hop_length=160, n_mels=40)
    times, where = [], list(d.recording.unique())
    done = 0
    with torch.no_grad():
        for u, g in d.groupby('recording', sort=False):
            assert u == where[done]
            x = torch.tensor(sf.read(root / g.file.iloc[0], dtype='float32')[0]); z = (x - x.mean()) / (x.std() + 1e-7)
            sounds = g.sound.tolist()
            f = tool(x.numpy(), sampling_rate=RATE, return_tensors='pt', padding='longest', truncation=False).input_features
            with torch.autocast('cpu', torch.bfloat16):
                logits = rec(z[None]).logits[0]
                states = {'wav2vec2': torch.stack(w2v(z[None], output_hidden_states=True).hidden_states[1:]).float().mean(0)[0], 'wavlm': torch.stack(wlm(z[None], output_hidden_states=True).hidden_states[1:]).float().mean(0)[0],
                          'whisper': whisper_frames(wsp, f).float()}
            logp = torch.log_softmax(logits.float(), 1)
            merged = torch.stack([logp[:, blank]] + [torch.logsumexp(logp[:, ids[s]], 1) for s in SOUNDS], 1)
            spans, _ = align(merged, [1 + SOUNDS.index(s) for s in sounds], 0)
            rows, pictures = audio_measures(x, spans, mfcc, mel)
            tables['audio'] += rows; tables['pictures'] += pictures
            tables['recogniser'].append(recogniser_scores(logp, spans, [ids[s] for s in sounds], blank))
            for k, h in states.items():
                tables[k].append(np.stack([h[min(a, len(h) - 1):max(b, min(a, len(h) - 1) + 1)].mean(0).numpy() for a, b in spans]).astype(np.float16))
            times += [(a * STEP / RATE, b * STEP / RATE) for a, b in spans]
            done += 1
            if done % 250 == 0:
                print(done, flush=True)
    d['start'], d['end'] = zip(*times)
    d.to_pickle(out / f'sounds_{shard}.pkl')
    for k, v in tables.items():
        v = np.stack(v) if k in ('audio', 'pictures') else np.concatenate(v)
        assert len(v) == len(d)
        np.save(out / f'{k}_{shard}.npy', v.astype(np.float16 if k in ('pictures', 'wav2vec2', 'wavlm', 'whisper') else np.float32))
    print('done', flush=True)


def join(out, shards):
    pd.concat([pd.read_pickle(out / f'sounds_{i}.pkl') for i in range(shards)], ignore_index=True).to_pickle(out / 'sounds.pkl')
    for k in ('audio', 'pictures', 'recogniser', 'wav2vec2', 'wavlm', 'whisper'):
        np.save(out / f'{k}.npy', np.concatenate([np.load(out / f'{k}_{i}.npy') for i in range(shards)]))


if __name__ == '__main__':
    root, out, shards = Path(sys.argv[1]), Path(sys.argv[2]), 4
    join(out, shards) if sys.argv[3] == 'join' else main(root, out, int(sys.argv[3]), shards)
