"""Runs the same recordings through two or more versions of the speech service and saves every sound's chance from each.

    python compare_versions.py <sample> <out folder> <k> <n> name=folder[@sums] [name=folder[@sums] ...]

sample: 'training-side' (speechocean762 training speakers and the 12 L2-ARCTIC speakers the model was trained with) or
        'test-side' (the 125 locked speechocean762 speakers and the 12 L2-ARCTIC speakers kept out of training; two and thirty recordings
        of each speaker) or 'test-side-all' (every recording of theirs behind the reported figures). An optional
        ':every=3' takes every third recording of the sample. k and n: this process does recordings k, k+n, k+2n, ...
Each folder holds one version of the service (infer.py and its files). One processor thread per process, so that several can run side by side.
Reads the two datasets from DATA (speechocean762 as downloaded, L2-ARCTIC as the three parquet files of the Hugging Face copy)."""
import difflib, importlib.util, io, json, re, sys, time
from pathlib import Path

import numpy as np, pandas as pd, pyarrow.parquet as pq, soundfile as sf, torch

torch.set_num_threads(1)
DATA = Path('/tmp/ds')
sample, out, k, n = sys.argv[1], Path(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
sample, every = (sample.split(':every=') + ['1'])[:2]; every = int(every)
versions = {}
for spec in sys.argv[5:]:
    name, folder = spec.split('='); folder, sums = (folder.split('@') + [None])[:2]
    module = importlib.util.spec_from_file_location(f'infer_{name}', Path(folder) / 'infer.py'); mod = importlib.util.module_from_spec(module); sys.path.insert(0, folder); module.loader.exec_module(mod); sys.path.pop(0)
    if sums:
        mod.SUMS = sums
    versions[name] = mod.Scorer(folder)
first = next(iter(versions.values())); SOUNDS = sorted(first.ids)


def speechocean(part, places):
    """(source, speaker, child, recording, wav, words, wrong) for the recordings at these places of every speaker's sorted list."""
    root = DATA / 'so/r'; scores = json.load(open(root / 'resource/scores.json'))
    pairs = lambda f: dict(line.split() for line in open(f))
    age, who, wav = (pairs(root / part / f) for f in ('spk2age', 'utt2spk', 'wav.scp'))
    by = {}
    for u in sorted(who):
        by.setdefault(who[u], []).append(u)
    for s in sorted(by):
        for i in places:
            if i < len(by[s]):
                u = by[s][i]; words = [(w['text'].lower(), [p.rstrip('012') for p in w['phones']]) for w in scores[u]['words']]
                wrong = [int(a < .5) for w in scores[u]['words'] for a in w['phones-accuracy']]
                yield 'speechocean762', s, int(int(age[s]) < 16), u, (lambda u=u: sf.read(root / wav[u], dtype='float32')), words, wrong


def words_of(transcript, canon):
    """Splits the corpus's own sound sequence into the words of the sentence, by lining it up with the dictionary's sounds (as in the outside test)."""
    words = [w for w in re.sub(r"[^a-zA-Z' ]", ' ', transcript).split() if w]; ref, owner = [], []
    for i, w in enumerate(words):
        for s in (first.sounds_of(w) or []):
            ref.append(s); owner.append(i)
    if not ref:
        return None
    where = [None] * len(canon)
    for a, b, size in difflib.SequenceMatcher(None, canon, ref, autojunk=False).get_matching_blocks():
        for j in range(size):
            where[a + j] = owner[b + j]
    known = [i for i, w in enumerate(where) if w is not None]
    if not known:
        return None
    for i in range(len(where)):
        if where[i] is None:
            where[i] = where[min(known, key=lambda j: abs(j - i))]
    where = np.maximum.accumulate(where); groups = []
    for i, s in enumerate(canon):
        if groups and groups[-1][0] == where[i]: groups[-1][1].append(s)
        else: groups.append((where[i], [s]))
    return [(words[w], sounds) for w, sounds in groups]


def l2arctic(splits, places):
    """As above for L2-ARCTIC; places count each speaker's sentences in the order of the files, from 1."""
    seen = {}
    for split in splits:
        f = pq.ParquetFile(DATA / f'l2/{split}.parquet')
        for batch in f.iter_batches(batch_size=16, columns=['audio', 'speaker_id', 'utterance_id', 'transcript', 'manual_events']):
            for r in batch.to_pylist():
                seen[r['speaker_id']] = seen.get(r['speaker_id'], 0) + 1
                if seen[r['speaker_id']] not in places:
                    continue
                ev = [e for e in r['manual_events'] if e['canonical_phoneme'] and e['error_type'] in ('correct', 'substitution', 'deletion')]
                canon = [e['canonical_phoneme'] for e in ev]
                if not canon or any(s not in SOUNDS for s in canon):
                    continue
                words = words_of(r['transcript'], canon)
                if words:
                    yield 'L2-ARCTIC', r['speaker_id'], 0, f"{r['speaker_id']}_{r['utterance_id']}", (lambda b=r['audio']['bytes']: sf.read(io.BytesIO(b), dtype='float32')), words, [int(e['error_type'] != 'correct') for e in ev]


if sample == 'training-side':
    todo = list(speechocean('train', (3, 11))) + list(l2arctic(('train',), set(range(5, 151, 10))))
elif sample == 'test-side':  # the L2-ARCTIC places are among the first 60 marked sentences of every speaker, the ones the outside test used
    todo = list(speechocean('test', (3, 11))) + list(l2arctic(('validation', 'test'), set(range(2, 61, 2))))
else:  # 'test-side-all': every recording behind the reported figures (2,500 of speechocean762's locked speakers, the first 60 of each L2-ARCTIC test speaker)
    todo = list(speechocean('test', range(40))) + list(l2arctic(('validation', 'test'), set(range(1, 61))))
todo = todo[::every][k::n]
print(sample, len(todo), 'recordings for this process', flush=True)
rows = []
for at, (source, speaker, child, recording, read, words, wrong) in enumerate(todo):
    wav, rate = read(); wav = wav if wav.ndim == 1 else wav.mean(1)
    if rate != 16000 or any(s not in SOUNDS for _, w in words for s in w):
        continue
    got, took = {}, {}
    try:
        for name, scorer in versions.items():
            t = time.time(); res = scorer.score_sounds(wav, words); took[name] = time.time() - t
            got[name] = [(s['chance_wrong'], s['start'], s['end']) for w in res for s in w['sounds']]
    except ValueError as err:
        print('skipped', recording, err, flush=True); continue
    sounds = [s for _, w in words for s in w]
    for j, s in enumerate(sounds):
        rows.append(dict(source=source, speaker=speaker, child=child, recording=recording, seconds=round(len(wav) / 16000, 2), place=j, sound=s, wrong=wrong[j],
                         **{f'chance_{v}': got[v][j][0] for v in versions}, **{f'start_{v}': got[v][j][1] for v in versions}, **{f'took_{v}': round(took[v], 2) for v in versions}))
    if at % 10 == 0:
        print(at, recording, {v: round(t, 1) for v, t in took.items()}, flush=True)
out.mkdir(parents=True, exist_ok=True)
pd.DataFrame(rows).to_csv(out / f'sounds_{k}.csv', index=False, float_format='%.9g')
print('done', len(rows), 'sounds', flush=True)
