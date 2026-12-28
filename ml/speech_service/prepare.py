"""Makes recogniser.safetensors, the file the speech service reads its recogniser from. Run once: python prepare.py [folder]
(the service runs it by itself when the file is missing). The file goes to the folder given, or SPEECH_RECOGNISER_FOLDER, or beside this script.

The public recogniser facebook/wav2vec2-lv-60-espeak-cv-ft (Apache 2.0) is downloaded from Hugging Face as 1.26 GB of 32-bit numbers.
The service has always done its sums with 16-bit numbers (bfloat16), because the model was trained on such sums, and so it used to hold both
forms in memory. This script writes the 16-bit form once, 0.65 GB, and the service then reads only that. The numbers are the same ones the
service worked with before, so every answer stays exactly the same.

After this the downloaded copy is not needed any more: python prepare.py --forget-download removes it from the Hugging Face cache."""
import hashlib
import json
import os
import sys
from pathlib import Path

import torch

HERE = Path(__file__).resolve().parent
RECOGNISER, REVISION = 'facebook/wav2vec2-lv-60-espeak-cv-ft', 'ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4'
SIZES = dict(conv_kernel=[10, 3, 3, 3, 3, 2, 2], conv_stride=[5, 2, 2, 2, 2, 2, 2], layers=24, heads=16, pos_kernel=128, pos_groups=16)


def name_of(old):
    """The names in the downloaded file, shortened."""
    for a, b in (('wav2vec2.', ''), ('feature_extractor.conv_layers.', 'conv.'), ('feature_projection.', 'projection.'), ('encoder.pos_conv_embed.conv.', 'position.'),
                 ('encoder.layers.', 'layer.'), ('encoder.layer_norm.', 'layer_norm.')):
        old = old.replace(a, b)
    return old


def main():
    from huggingface_hub import hf_hub_download, scan_cache_dir
    if '--forget-download' in sys.argv:
        for repo in scan_cache_dir().repos:
            if repo.repo_id == RECOGNISER:
                scan_cache_dir().delete_revisions(*[r.commit_hash for r in repo.revisions]).execute()
                print('Removed the downloaded recogniser from the Hugging Face cache.')
        return
    print('Fetching the recogniser (1.26 GB on the first run)...', flush=True)
    config = json.load(open(hf_hub_download(RECOGNISER, 'config.json', revision=REVISION), encoding='utf8'))
    assert config['feat_extract_norm'] == 'layer' and config['do_stable_layer_norm'] and config['num_hidden_layers'] == SIZES['layers'] and config['conv_kernel'] == SIZES['conv_kernel'], 'not the recogniser this service was written for'
    vocab = json.load(open(hf_hub_download(RECOGNISER, 'vocab.json', revision=REVISION), encoding='utf8'))
    state = torch.load(hf_hub_download(RECOGNISER, 'pytorch_model.bin', revision=REVISION), map_location='cpu', weights_only=True, mmap=True)
    plan = []  # (name in the new file, name in the download, 16 bits?)
    for old in state:
        name = name_of(old)
        if name.startswith(('quantizer', 'project_', 'masked_spec_embed')) or name.startswith('position.') and not name.endswith('bias'):
            continue  # parts used only to train the recogniser; the position layer's table is added below
        # Layers that multiply (the long tables) did their sums in 16 bits; the small normalising layers stayed in 32 bits
        plan.append((name, old, '.layer_norm.' not in name and not name.startswith('layer_norm.') and 'final_layer_norm' not in name))
    # The position layer keeps its table as a length and a direction. They stay in 32 bits, and the service multiplies them out when it starts,
    # as the transformers package did: the last digit of that product depends on how many processor threads do it, and the answers follow it.
    table = 'wav2vec2.encoder.pos_conv_embed.conv.'  # newer files call the two parts original0 and original1
    for short, a, b in (('position.weight_g', 'weight_g', 'parametrizations.weight.original0'), ('position.weight_v', 'weight_v', 'parametrizations.weight.original1')):
        plan.append((short, table + a if table + a in state else table + b, False))
    # Written in the safetensors layout, one table at a time, so that this step never holds more than one table of its own
    listed, at = {}, 0
    for name, old, sixteen in plan:
        size = state[old].numel() * (2 if sixteen else 4)
        listed[name] = {'dtype': 'BF16' if sixteen else 'F32', 'shape': list(state[old].shape), 'data_offsets': [at, at + size]}; at += size
    head = json.dumps(listed, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 8)
    folder = Path(next((a for a in sys.argv[1:] if not a.startswith('--')), os.environ.get('SPEECH_RECOGNISER_FOLDER') or HERE)); folder.mkdir(parents=True, exist_ok=True)
    path, mark = folder / 'recogniser.safetensors', hashlib.sha256()
    with open(str(path) + '.part', 'wb') as file:
        for piece in [len(head).to_bytes(8, 'little'), head] + [None] * len(plan):
            if piece is None:
                name, old, sixteen = plan.pop(0)
                value = state[old].to(torch.bfloat16).contiguous().view(torch.int16) if sixteen else state[old].to(torch.float32).contiguous()
                piece = value.numpy().tobytes()
            file.write(piece); mark.update(piece)
    os.replace(str(path) + '.part', path); mark = mark.hexdigest()
    json.dump({'from': RECOGNISER, 'revision': REVISION, 'licence': 'Apache 2.0', 'sha256': mark, 'vocab': vocab, **SIZES}, open(folder / 'recogniser.json', 'w', encoding='utf8'), ensure_ascii=False)
    print(f'Wrote {path.name} ({path.stat().st_size / 1e9:.2f} GB) and recogniser.json. sha256 {mark[:16]}...')


if __name__ == '__main__':
    main()
