import json, sys
from pathlib import Path
import numpy as np, soundfile as sf, torch, torch.nn.functional as F
torch.set_num_threads(int(sys.argv[1]))
sys.path.insert(0, '/tmp/w/mem/v1'); import infer
folder = Path('/tmp/w/mem/v0'); r = infer.Recogniser('/tmp/w/mem/v1'); w, about = r.w, r.about
from transformers import Wav2Vec2ForCTC
hf = Wav2Vec2ForCTC.from_pretrained('facebook/wav2vec2-lv-60-espeak-cv-ft').eval()
case = json.load(open(folder / 'expected.json'))[0]
wav, _ = sf.read(folder / 'test' / case['file'], dtype='float32'); x = torch.as_tensor(wav); z = (x - x.mean()) / (x.std() + 1e-7)
same = lambda name, p, q: print(f'{name:28s}', bool(torch.equal(p.float(), q.float())), float((p.float() - q.float()).abs().max()), p.dtype, q.dtype, p.is_contiguous(), q.is_contiguous())
norm = lambda x, name: F.layer_norm(x, x.shape[-1:], w[name + '.weight'], w[name + '.bias'], 1e-5)
line = lambda x, name: F.linear(x, w[name + '.weight'], w[name + '.bias'])
with torch.no_grad(), torch.autocast('cpu', torch.bfloat16):
    m = hf.wav2vec2
    h = z[None][:, None]; g = z[None][:, None]
    for i, stride in enumerate(about['conv_stride']):
        h = F.conv1d(h, w[f'conv.{i}.conv.weight'], w[f'conv.{i}.conv.bias'], stride=stride)
        h = F.gelu(norm(h.transpose(-2, -1), f'conv.{i}.layer_norm').transpose(-2, -1))
        g = m.feature_extractor.conv_layers[i](g); same(f'first layers {i}', h, g)
    h1 = norm(h.transpose(1, 2), 'projection.layer_norm'); g1 = m.feature_projection.layer_norm(g.transpose(1, 2)); same('projection norm', h1, g1)
    h = line(h1, 'projection.projection'); g = m.feature_projection.projection(g1); same('projection', h, g)
    place = F.conv1d(h.transpose(1, 2), w['position.weight'], w['position.bias'], padding=64, groups=16)[:, :, :-1]
    gp = m.encoder.pos_conv_embed.conv(g.transpose(1, 2))[:, :, :-1]; same('position conv', place, gp)
    same('position table', w['position.weight'], m.encoder.pos_conv_embed.conv.weight.to(torch.bfloat16))
    gp2 = F.conv1d(g.transpose(1, 2), m.encoder.pos_conv_embed.conv.weight, m.encoder.pos_conv_embed.conv.bias, padding=64, groups=16)[:, :, :-1]; same('position conv, package table', place, gp2)
    gp3 = F.conv1d(g.transpose(1, 2), m.encoder.pos_conv_embed.conv.weight.to(torch.bfloat16), m.encoder.pos_conv_embed.conv.bias.to(torch.bfloat16), padding=64, groups=16)[:, :, :-1]; same('same, cast by hand', place, gp3)
    h = h + F.gelu(place).transpose(1, 2); g = g + m.encoder.pos_conv_embed(g); same('after position', h, g)
    frames, heads = h.shape[1], 16
    for k in range(3):
        L = m.encoder.layers[k]
        x = norm(h, f'layer.{k}.layer_norm'); gx = L.layer_norm(g); same(f'layer {k} norm', x, gx)
        q, key, v = (line(x, f'layer.{k}.attention.{part}_proj').view(1, frames, heads, -1).transpose(1, 2) for part in 'qkv')
        same(f'layer {k} q', q, L.attention.q_proj(gx).view(1, frames, heads, -1).transpose(1, 2))
        x = F.scaled_dot_product_attention(q, key, v).transpose(1, 2).contiguous().reshape(1, frames, -1).contiguous()
        ga, _ = L.attention(gx); xa = line(x, f'layer.{k}.attention.out_proj'); same(f'layer {k} attention', xa, ga)
        h = h + xa; g = g + ga
        f1 = line(F.gelu(line(norm(h, f'layer.{k}.final_layer_norm'), f'layer.{k}.feed_forward.intermediate_dense')), f'layer.{k}.feed_forward.output_dense'); f2 = L.feed_forward(L.final_layer_norm(g)); same(f'layer {k} feed forward', f1, f2)
        h = h + f1; g = g + f2
