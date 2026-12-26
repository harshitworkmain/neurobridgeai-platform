"""Turn the Children's Touch Input XML files into one row of touch measures per person and device."""
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
import pandas as pd

SCREEN = {'Smartphone': (330, 580), 'Tablet': (810, 1290)}  # a little more than the largest regular positions
faults = {'points': 0, 'removed': 0}


def strokes(touch, device):
    """Each stroke as an array of x, y, time, without points outside the screen."""
    out = []
    for s in touch.findall('Stroke'):
        p = np.array([[float(q.get(k)) for k in 'XYT'] for q in s.findall('Point')])
        keep = (p[:, 0] <= SCREEN[device][0]) & (p[:, 1] <= SCREEN[device][1]) & (p[:, 0] >= 0) & (p[:, 1] >= 0)
        faults['points'] += len(p); faults['removed'] += int((~keep).sum())
        out.append(p[keep])
    return out


def at(touch, name):
    return np.array([float(touch.get(name.format(a))) for a in 'XY'])


def drag(p, start, stop):
    if len(p) < 5:
        return None
    step = np.hypot(*np.diff(p[:, :2], axis=0).T)
    dt = np.diff(p[:, 2])
    straight = np.linalg.norm(stop - start)
    unit = (stop - start) / straight
    off = p[:, :2] - start
    speed = step[dt > 0] / dt[dt > 0]
    return {'time': np.log(max(p[-1, 2] - p[0, 2], 1)), 'extra_path': step.sum() / max(np.linalg.norm(p[-1, :2] - p[0, :2]), 1),
            'wobble': np.abs(off[:, 0] * unit[1] - off[:, 1] * unit[0]).mean() / straight,
            'end_miss': np.linalg.norm(p[-1, :2] - stop), 'start_miss': np.linalg.norm(p[0, :2] - start),
            'uneven_speed': speed.std() / speed.mean() if len(speed) > 2 and speed.mean() > 0 else np.nan,
            'pauses': dt[step == 0].sum() / max(dt.sum(), 1)}


def person(folder, device):
    m, load = {}, lambda t: ET.parse(folder / f'{t}.xml').getroot().findall('Touch')
    rows = []
    for t in load('tap'):
        p = strokes(t, device)[0]
        if len(p):
            rows.append((np.log1p(p[-1, 2] - p[0, 2]), np.linalg.norm(p[0, :2] - at(t, 'Target{}')), np.hypot(*np.diff(p[:, :2], axis=0).T).sum() if len(p) > 1 else 0))
    r = np.array(rows)
    m |= {'tap_time': r[:, 0].mean(), 'tap_miss': r[:, 1].mean(), 'tap_miss_spread': r[:, 1].std(), 'tap_slide': np.log1p(r[:, 2]).mean()}

    rows = []
    for t in load('doubletap'):
        a, b = strokes(t, device)
        if len(a) and len(b):
            rows.append((np.log(max(b[0, 2] - a[-1, 2], 1)), np.linalg.norm(b[0, :2] - a[0, :2]), np.linalg.norm(a[0, :2] - at(t, 'Target{}'))))
    m['double_tap_done'] = len(rows)
    if rows:
        m |= dict(zip(('double_tap_gap', 'double_tap_shift', 'double_tap_miss'), np.mean(rows, axis=0)))

    rows = [d for t in load('singletouch-draganddrop') if (d := drag(strokes(t, device)[0], at(t, 'StartTarget{}'), at(t, 'StopTarget{}')))]
    m['drag_done'] = len(rows)
    if rows:
        d = pd.DataFrame(rows)
        m |= {f'drag_{k}': v for k, v in d.mean().items()} | {'drag_time_spread': d.time.std(ddof=0)}

    rows, done = [], 0
    for t in load('multitouch-draganddrop'):
        s = strokes(t, device)
        both = [drag(p, at(t, f'StartTarget{{}}{i}'), at(t, f'StopTarget{{}}{i}')) for i, p in enumerate(s, 1)]
        if all(both):
            rows += both
            done += 1
    m['two_finger_done'] = done
    if rows:
        d = pd.DataFrame(rows).mean()
        m |= {'two_finger_time': d.time, 'two_finger_wobble': d.wobble, 'two_finger_extra_path': d.extra_path}
    return m


if __name__ == '__main__':
    data, out = Path(sys.argv[1]), Path(sys.argv[2])
    info = pd.read_csv(data / 'id-gender-agegroup.csv')
    # Adult folders are numbered 100-129 but listed as 101-130, so adults keep their group and lose their gender
    adult = info.ageGroup == 'adult'
    info.loc[adult, 'participant'] -= 1
    info.loc[adult, 'gender'] = 'unknown'
    rows = [{'person': r.participant, 'gender': r.gender, 'age': r.ageGroup, 'device': d, **person(data / d / str(r.participant), d)}
            for r in info.itertuples() for d in SCREEN]
    table = pd.DataFrame(rows)
    table.to_csv(out / 'measures_by_device.csv', index=False)
    print(table.shape, faults)
    print(table.iloc[:, 4:].isna().sum()[lambda s: s > 0].to_dict())
    print(table.groupby(['device', 'age']).mean(numeric_only=True).T.round(2).to_string())
