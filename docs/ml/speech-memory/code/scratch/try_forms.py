"""Scratch: the recogniser in different number forms; memory, time and its output for the three test recordings.
usage: try_forms.py <form> <out.npz>"""
import json, sys, time
from pathlib import Path
import numpy as np, soundfile as sf, torch
from transformers import Wav2Vec2ForCTC

form, out = sys.argv[1], sys.argv[2]
def mem():
    s = dict(l.split(':', 1) for l in open('/proc/self/status') if ':' in l)
    return f"in use {int(s['VmRSS'].split()[0]) // 1024} MB (own {int(s['RssAnon'].split()[0]) // 1024}, files {int(s['RssFile'].split()[0]) // 1024}), highest {int(s['VmHWM'].split()[0]) // 1024}"
t = time.time()
m = Wav2Vec2ForCTC.from_pretrained('facebook/wav2vec2-lv-60-espeak-cv-ft').eval()
cast = True
if form == 'float32': cast = False
elif form == 'half-layers':  # only the large tables of the layers that the casting changes anyway
    for mod in m.modules():
        if isinstance(mod, torch.nn.Linear):
            mod.weight.data = mod.weight.data.to(torch.bfloat16); mod.bias.data = mod.bias.data.to(torch.bfloat16)
elif form == 'half-all': m = m.to(torch.bfloat16)
elif form == 'int8':
    m = torch.ao.quantization.quantize_dynamic(m, {torch.nn.Linear}, dtype=torch.qint8); cast = False
elif form == 'int8-cast':
    m = torch.ao.quantization.quantize_dynamic(m, {torch.nn.Linear}, dtype=torch.qint8)
print(form, 'loaded', round(time.time() - t, 1), 's', mem(), flush=True)
folder = Path('/tmp/w/mem/v0'); res = {}
for rep in range(2):
    for case in json.load(open(folder / 'expected.json')):
        wav, _ = sf.read(folder / 'test' / case['file'], dtype='float32')
        x = torch.as_tensor(wav); z = (x - x.mean()) / (x.std() + 1e-7)
        if form == 'half-all': z = z.to(torch.bfloat16)
        t = time.time()
        with torch.no_grad():
            if cast:
                with torch.autocast('cpu', torch.bfloat16): logits = m(z[None]).logits[0]
            else: logits = m(z[None]).logits[0]
        res[case['file']] = logits.float().numpy()
        print(' ', case['file'], round(len(wav) / 16000, 1), 's of speech in', round(time.time() - t, 1), 's', mem(), flush=True)
np.savez(out, **res)
