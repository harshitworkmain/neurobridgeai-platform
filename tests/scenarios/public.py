"""Turns four public datasets into tables that `npm run test:scenarios` can feed to the platform. The data stays outside the repository.

    python -I tests/scenarios/public.py DOWNLOADS NEWFOLDER
    PUBLIC_DATA=NEWFOLDER npm run test:scenarios

DOWNLOADS holds, unpacked, with these folder names:
    stories    Automated Narrative Analysis, Utah State University: the file with the stories (CC BY)
    reading    Game-based dyslexia test, https://www.kaggle.com/datasets/luzrello/dyslexia: Dyt-desktop.csv, Dyt-tablet.csv
    attention  OpenNeuro ds005899 (CC0): participants.tsv and every *_events.tsv in one folder
    touch      Children's Touch Input, https://raduvatavu.usv.ro/projects/ChildrenTouchInput/: the folder Dataset
Only people that no model learned from are used where the training kept such a list: give its two files as LOCKED_DESKTOP and LOCKED_TABLET.
"""
import json
import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
import pandas as pd

SCREEN = {'Smartphone': (330, 580), 'Tablet': (810, 1290)}


def stories(folder):
    a = pd.read_csv(next(folder.glob('*MISL*.csv')))
    a = a[~a.vecOfNarratives.duplicated()]
    return pd.DataFrame({'person': a.ID, 'text': a.vecOfNarratives.str.replace(r'\s+', ' ', regex=True).str.strip()})


def reading(folder):
    out = []
    for study in ('desktop', 'tablet'):
        d = pd.read_csv(folder / f'Dyt-{study}.csv', sep=';')
        kept = os.environ.get(f'LOCKED_{study.upper()}')
        if kept:
            p = pd.read_csv(kept)
            d = d.loc[p.person[p.part == 'locked_test']]
        d = d.fillna(0)  # a question that was not asked at this age
        for i, r in d.iterrows():
            out.append({'person': f'{study}-{i}', 'study': study, 'age': r.Age, 'label': r.Dyslexia, 'answers': json.dumps([[int(r[f'{k}{q}']) for k in ('Clicks', 'Hits', 'Misses')] for q in range(1, 33)])})
    return pd.DataFrame(out)


def attention(folder):
    people = pd.read_csv(folder / 'participants.tsv', sep='\t').set_index('participant_id')
    out = []
    for path in sorted(folder.glob('*_events.tsv')):
        t = pd.read_csv(path, sep='\t').sort_values('onset')
        t, who = t[t.gng_id == 0], people.loc[path.name.split('_')[0]]
        times = [round(rt * 1000) if rt > 0 else None for rt in pd.to_numeric(t.rt, errors='coerce').fillna(0)]
        out.append({'person': path.name.split('_')[0], 'run': path.name.split('run-')[1][:2], 'age': who.Age, 'label': 'ADHD' if who.ADHD == 1 else 'none', 'times': json.dumps(times)})
    return pd.DataFrame(out)


def touch(folder):
    info = pd.read_csv(folder / 'id-gender-agegroup.csv')
    adult = info.ageGroup == 'adult'
    info.loc[adult, 'participant'] -= 1  # adult folders are numbered 100-129 but listed as 101-130
    out = []
    for r in info.itertuples():
        for device, (wide, tall) in SCREEN.items():
            def strokes(touch):
                lists = [np.array([[float(p.get(k)) for k in 'XYT'] for p in s.findall('Point')]).reshape(-1, 3) for s in touch.findall('Stroke')]
                return [p[(p[:, 0] >= 0) & (p[:, 0] <= wide) & (p[:, 1] >= 0) & (p[:, 1] <= tall)] for p in lists]

            def load(kind):
                return ET.parse(folder / device / str(r.participant) / f'{kind}.xml').getroot().findall('Touch')
            taps, drags = [], []
            for t in load('tap') + load('doubletap'):
                target = np.array([float(t.get(f'Target{a}')) for a in 'XY'])
                taps += [((p[0, :2] - target) / wide).round(4).tolist() for p in strokes(t) if len(p)]
            for t in load('singletouch-draganddrop'):
                p = strokes(t)[0]
                start, stop = (np.array([float(t.get(f'{n}Target{a}')) for a in 'XY']) for n in ('Start', 'Stop'))
                if len(p) < 5:
                    continue
                # Turned and sized so that every drag goes from (0, 0) to (1, 0)
                along = stop - start
                across, off = np.array([-along[1], along[0]]), p[:, :2] - start
                size = along @ along
                drags.append({'length': round(float(np.sqrt(size)) / wide, 4), 'points': np.c_[off @ along / size, off @ across / size, p[:, 2] - p[0, 2]].round(4).tolist()})
            out.append({'person': r.participant, 'device': 'phone' if device == 'Smartphone' else 'tablet', 'label': 'adult' if r.ageGroup == 'adult' else 'child', 'age': r.ageGroup, 'taps': json.dumps(taps), 'drags': json.dumps(drags)})
    return pd.DataFrame(out)


if __name__ == '__main__':
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    target.mkdir(parents=True)
    for name, make in {'stories': stories, 'reading': reading, 'attention': attention, 'touch': touch}.items():
        table = make(source / name)
        table.to_csv(target / f'{name}.csv', index=False)
        print(f'{name}: {len(table)} rows')
