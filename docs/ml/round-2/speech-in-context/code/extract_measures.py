"""Second round: richer measures from the public recogniser for every sound.

For each sound it saves what the recogniser heard instead (its average and strongest belief in each of the 39 English sounds and in silence)
and the recogniser's inner description of that stretch of audio (last layer and the average of all layers)."""
import glob
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import soundfile as sf
import torch
from transformers import Wav2Vec2ForCTC

from extract import RECOGNISER, SOUNDS, SYMBOLS, align


def main(root, out, shard, shards):
    torch.set_num_threads(1)
    d = pd.read_pickle(out / 'sounds.pkl')
    d = d[d.recording.isin(np.array_split(d.recording.unique(), shards)[shard])]
    vocab = json.load(open(glob.glob(f'/tmp/hf/models--{RECOGNISER.replace("/", "--")}/snapshots/*/vocab.json')[0]))
    ids, blank = {s: [vocab[v] for v in names.split() if v in vocab] for s, names in SYMBOLS.items()}, vocab['<pad>']
    rec = Wav2Vec2ForCTC.from_pretrained(RECOGNISER).eval()
    heard, last, layers, index, done = [], [], [], [], 0
    with torch.no_grad():
        for u, g in d.groupby('recording', sort=False):
            x = torch.tensor(sf.read(root / g.file.iloc[0], dtype='float32')[0]); z = (x - x.mean()) / (x.std() + 1e-7)
            with torch.autocast('cpu', torch.bfloat16):
                o = rec(z[None], output_hidden_states=True)
            logp = torch.log_softmax(o.logits[0].float(), 1)
            merged = torch.stack([logp[:, blank]] + [torch.logsumexp(logp[:, ids[s]], 1) for s in SOUNDS], 1)
            spans, _ = align(merged, [1 + SOUNDS.index(s) for s in g.sound], 0)
            # the first round's times must come back, or the two rounds would describe different stretches of audio
            assert np.allclose([a * .02 for a, _ in spans], g.start) and np.allclose([b * .02 for _, b in spans], g.end)
            top, mean = o.hidden_states[-1][0].float(), torch.stack(o.hidden_states[1:]).float().mean(0)[0]
            for a, b in spans:
                heard.append(torch.cat([merged[a:b].mean(0), merged[a:b].max(0).values]).numpy())
                last.append(top[a:b].mean(0).numpy()); layers.append(mean[a:b].mean(0).numpy())
            index += list(g.index); done += 1
            if done % 250 == 0:
                print(done, flush=True)
    np.save(out / f'heard_{shard}.npy', np.array(heard, dtype=np.float32)); np.save(out / f'last_{shard}.npy', np.array(last, dtype=np.float16))
    np.save(out / f'layers_{shard}.npy', np.array(layers, dtype=np.float16)); np.save(out / f'index_{shard}.npy', np.array(index))
    print('done', flush=True)


def join(out, shards):
    order = np.argsort(np.concatenate([np.load(out / f'index_{i}.npy') for i in range(shards)]))
    assert len(order) == len(pd.read_pickle(out / 'sounds.pkl'))
    for k in ('heard', 'last', 'layers'):
        np.save(out / f'{k}.npy', np.concatenate([np.load(out / f'{k}_{i}.npy') for i in range(shards)])[order])


if __name__ == '__main__':
    root, out, shards = Path(sys.argv[1]), Path(sys.argv[2]), 4
    join(out, shards) if sys.argv[3] == 'join' else main(root, out, int(sys.argv[3]), shards)
