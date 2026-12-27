"""Outside test of the speech model on L2-ARCTIC (24 adult speakers of six first languages; sounds marked by phoneticians).

The model (round-two winner, as the app's speech service runs it) is given each recording and the sounds the sentence should have,
and its chance of "wrong" for every sound is saved beside the annotators' mark (substitution or deletion = wrong).
Also saves the model's inputs for every sound, so that a later step can add some of these speakers to training.

usage: speech_l2arctic.py <folder with the parquet files> <speech-service folder> <out folder> [part k of n]"""
import difflib, io, re, sys
from pathlib import Path

import numpy as np, pandas as pd, pyarrow.parquet as pq, soundfile as sf, torch

src, service, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]); k, n = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (0, 1)
sys.path.insert(0, str(service))
import infer
from infer import SOUNDS, STEP_SECONDS, align, recogniser_scores

torch.set_num_threads(1); S = infer.Scorer(service)


def words_of(transcript, canon):
    """Splits the corpus's own sound sequence into the words of the sentence, by lining it up with the dictionary's sounds."""
    words = [w for w in re.sub(r"[^a-zA-Z' ]", ' ', transcript).split() if w]; ref, owner = [], []
    for i, w in enumerate(words):
        for s in (S.sounds_of(w) or []):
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
    for i in range(len(where)):  # a sound without a partner goes with its nearest neighbour that has one
        if where[i] is None:
            where[i] = where[min(known, key=lambda j: abs(j - i))]
    where = np.maximum.accumulate(where); groups = []
    for i, s in enumerate(canon):
        if groups and groups[-1][0] == where[i]: groups[-1][1].append(s)
        else: groups.append((where[i], [s]))
    return [(words[w], sounds) for w, sounds in groups]


@torch.no_grad()
def score(wav, words):
    """As Scorer.score_sounds in the speech service, and also returns the model's inputs."""
    sounds = [s for _, w in words for s in w]
    x = torch.as_tensor(np.asarray(wav, dtype=np.float32)); z = (x - x.mean()) / (x.std() + 1e-7)
    with torch.autocast('cpu', torch.bfloat16):
        logits = S.recogniser(z[None]).logits[0]
    logp = torch.log_softmax(logits.float(), 1)
    if len(logp) < 2 * len(sounds):
        return None
    merged = torch.stack([logp[:, S.blank]] + [torch.logsumexp(logp[:, S.ids[s]], 1) for s in SOUNDS], 1)
    spans = align(merged, [1 + SOUNDS.index(s) for s in sounds])
    fit = recogniser_scores(logp, spans, [S.ids[s] for s in sounds], S.blank)
    heard = np.stack([torch.cat([merged[a:b].mean(0), merged[a:b].max(0).values]).numpy() for a, b in spans])
    place = np.array([j for _, w in words for j in range(len(w))]); size = np.array([len(w) for _, w in words for _ in w])
    start, end = np.array([a for a, _ in spans]) * STEP_SECONDS, np.array([b for _, b in spans]) * STEP_SECONDS
    small = np.c_[fit, heard, place / size, place == 0, np.log(end - start + .01)].astype(np.float32)
    m = max(len(sounds), infer.SETTINGS['pad_to']); X, T = torch.zeros(1, m, small.shape[1]), torch.zeros(1, m, dtype=torch.long)
    X[0, :len(sounds)], T[0, :len(sounds)] = torch.tensor((small - S.mean) / S.sd), torch.tensor([SOUNDS.index(s) for s in sounds])
    chance = np.mean([torch.sigmoid(net(T, X)).numpy()[0, :len(sounds)] for net in S.nets], 0)
    return chance, small, start, end


rows, feats, skipped, seen, PER_SPEAKER = [], [], [], {}, 60
MORE = len(sys.argv) > 6 and sys.argv[6] == 'rest-of-the-training-speakers'  # second run: sentences 61 to 150 of the 12 speakers used for training
at = -1
for split in (('train',) if MORE else ('train', 'validation', 'test')):
    f = pq.ParquetFile(src / f'{split}.parquet')
    for batch in f.iter_batches(batch_size=16):
        for r in batch.to_pylist():
            seen[r['speaker_id']] = seen.get(r['speaker_id'], 0) + 1
            if (seen[r['speaker_id']] > PER_SPEAKER) != MORE:  # no graphics card: the first 60 marked sentences of every speaker, in the order of the files
                continue
            at += 1
            if at % n != k:
                continue
            ev = [e for e in r['manual_events'] if e['canonical_phoneme'] and e['error_type'] in ('correct', 'substitution', 'deletion')]
            canon = [e['canonical_phoneme'] for e in ev]; uid = f"{r['speaker_id']}_{r['utterance_id']}"
            if not canon or any(s not in SOUNDS for s in canon):
                skipped.append((uid, 'sound outside the 39')); continue
            words = words_of(r['transcript'], canon)
            wav, rate = sf.read(io.BytesIO(r['audio']['bytes']), dtype='float32')
            got = score(wav if wav.ndim == 1 else wav.mean(1), words) if words and rate == 16000 else None
            if got is None:
                skipped.append((uid, 'no words or too short')); continue
            chance, small, start, end = got
            for j, e in enumerate(ev):
                rows.append(dict(split=split, speaker=r['speaker_id'], first_language=r['native_language'], gender=r['gender'], utterance=uid, place=j, sound=e['canonical_phoneme'], mark=e['error_type'],
                                 heard=e['perceived_phoneme'], wrong=int(e['error_type'] != 'correct'), chance_wrong=float(chance[j]), start=float(start[j]), end=float(end[j]), marked_start=e['start'], marked_end=e['end'],
                                 sentence_sounds=len(ev)))
            feats.append(small)
            if len(feats) % 20 == 0:
                print(split, at, len(feats), len(rows), flush=True)
out.mkdir(parents=True, exist_ok=True)
pd.DataFrame(rows).to_csv(out / f'sounds_{k}.csv', index=False); np.save(out / f'inputs_{k}.npy', np.concatenate(feats)); pd.DataFrame(skipped, columns=['utterance', 'why']).to_csv(out / f'skipped_{k}.csv', index=False)
print('done', len(rows), 'sounds;', len(skipped), 'sentences skipped', flush=True)
