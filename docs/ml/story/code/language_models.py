"""Frozen language models: sentence embeddings, and a small language model that scores each story from a written guide."""
import copy
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

from features import ELEMENTS

SENTENCE, SMALL_LM = 'sentence-transformers/all-mpnet-base-v2', 'Qwen/Qwen2.5-1.5B-Instruct'
GUIDE = """You score stories told by children about a picture of aliens landing in a park. Give each part of the story a score from 0 to 3.

Character: 0 = nobody is named, only words like he or they. 1 = general people such as the boy or the aliens. 2 = one character has a proper name. 3 = two or more characters have proper names.
Setting: 0 = no place or time. 1 = a general place or time, such as the park or one day. 2 = one specific named place or time. 3 = two or more specific named places or times.
Problem: 0 = no event starts the story. 1 = an event is told but nobody reacts to it. 2 = one event or problem makes the characters react. 3 = two or more such events.
Plan: 0 = nobody thinks about what to do. 1 = a character thinks or wants something, but it is not about the problem. 2 = a character decides or plans what to do about the problem. 3 = two or more such plans.
Action: 0 = only description. 1 = actions that are not linked to the problem. 2 = actions that are clearly linked to the problem. 3 = linked actions plus something that gets in the way.
Ending: 0 = no result. 1 = a result that is not linked to the problem. 2 = one result that is clearly linked to the problem. 3 = two or more linked results.
Describing phrases: 0 = nouns with no describing word. 1 = one describing word before a noun. 2 = two describing words before one noun. 3 = three or more describing words before one noun."""


def embed(stories):
    """Average of the token vectors, scaled to length 1. Stories over 384 tokens are cut."""
    tok, model = AutoTokenizer.from_pretrained(SENTENCE), AutoModel.from_pretrained(SENTENCE).eval()
    rows = []
    with torch.no_grad():
        for s in stories:
            x = tok(s, return_tensors='pt', truncation=True, max_length=384)
            v = model(**x).last_hidden_state[0].mean(0)
            rows.append((v / v.norm()).numpy())
    return np.array(rows)


def guided_scores(stories):
    """Log chance of the answers 0, 1, 2 and 3 for each part: stories x parts x 4."""
    tok, model = AutoTokenizer.from_pretrained(SMALL_LM), AutoModelForCausalLM.from_pretrained(SMALL_LM, dtype=torch.bfloat16).eval()
    digits = [tok.encode(str(d))[0] for d in range(4)]
    ids = lambda text: tok(text, return_tensors='pt', add_special_tokens=False).input_ids
    out = []
    with torch.no_grad():
        guide = model(ids(f'<|im_start|>system\n{GUIDE}<|im_end|>\n<|im_start|>user\nStory:'), use_cache=True).past_key_values
        for k, s in enumerate(stories):
            told = model(ids(f' {s}\n\nScore this story.<|im_end|>\n<|im_start|>assistant\n'), past_key_values=copy.deepcopy(guide), use_cache=True).past_key_values
            row = []
            for name in ELEMENTS.values():
                logits = model(ids(f'{name}: '), past_key_values=copy.deepcopy(told)).logits[0, -1].float()
                row.append(torch.log_softmax(logits[digits], 0).numpy())
            out.append(row)
            if k % 50 == 0:
                print(k, flush=True)
    return np.array(out)


if __name__ == '__main__':
    folder = Path(sys.argv[1])
    stories = pd.read_pickle(folder / 'stories.pkl').story.tolist()
    np.save(folder / 'embeddings.npy', embed(stories))
    np.save(folder / 'guided.npy', guided_scores(stories))
    print('done', flush=True)
