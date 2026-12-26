"""Story inputs: clean the transcripts and turn each one into measures the app could compute itself."""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ELEMENTS = {'Char': 'Character', 'Sett': 'Setting', 'IE': 'Problem', 'Plan': 'Plan', 'Act': 'Action', 'Con': 'Ending', 'ENP': 'Describing phrases'}
WORDS = {  # share of words of each kind
    'joining_words': 'and then', 'cause_words': 'because so since cause',
    'time_words': 'when while after before until later first next finally suddenly soon once', 'contrast_words': 'but although though however instead',
    'thinking_words': 'think thinks thought know knows knew want wants wanted decide decides decided wonder wondered hope hoped believe believed remember remembered forgot wish wished',
    'feeling_words': 'scared afraid happy sad mad angry excited surprised worried nervous frightened glad curious like liked love loved',
    'speech_words': 'say says said tell tells told ask asks asked yell yelled scream screamed shout shouted call called',
    'plan_words': 'try tries tried trying going gonna need needs needed decide decided plan planned lets', 'place_words': 'in on at under behind near by inside outside there park',
    'people_pronouns': 'he she they him her them his their', 'first_person': 'i me my we us our', 'articles': 'a an the',
    'describing_words': 'big little small scary green weird strange purple blue red pink huge tiny old new young nice mean funny pretty long tall four five two three one many some',
}


def clean(text):
    return re.sub(r'\s+', ' ', re.sub(r'[^A-Za-z0-9 .!?,\'-]', ' ', text)).strip()


def measures(text):
    words = re.findall(r"[a-z0-9']+", text.lower())
    sentences = [s for s in re.split(r'[.!?]+', text) if s.strip()]
    n, kinds = len(words), len(set(words))
    row = {'words': np.log(n), 'different_words': np.log(kinds), 'word_variety': kinds / np.sqrt(2 * n), 'sentences': np.log(len(sentences)),
           'sentence_length': n / len(sentences), 'longest_sentence': np.log(max(len(s.split()) for s in sentences)), 'word_length': np.mean([len(w) for w in words]),
           'names': np.log1p(len(re.findall(r'(?<=[a-z,] )[A-Z][a-z]+', text)))}
    for kind, listed in WORDS.items():
        row[kind] = np.log1p(sum(w in set(listed.split()) for w in words))
    return row


def main(source, out):
    a, e = pd.read_csv(source / 'AutomatedNarrativeAnalysisMISLData.csv'), pd.read_csv(source / 'ExpertScores.csv')
    a = a[~a.vecOfNarratives.duplicated()].reset_index(drop=True)  # one story appears twice with the same scores
    a.insert(1, 'story', a.vecOfNarratives.map(clean))
    e = e.set_index('ID')[list(ELEMENTS)].rename(columns=lambda c: 'expert_' + c)
    a = a.merge(e, left_on='ID', right_index=True, how='left')
    assert a.filter(like='expert_').notna().all(axis=1).sum() == 50
    a.to_pickle(out / 'stories.pkl')
    pd.concat([a.ID, pd.DataFrame(a.story.map(measures).tolist())], axis=1).to_csv(out / 'measures.csv', index=False)
    print(len(a), 'stories')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
