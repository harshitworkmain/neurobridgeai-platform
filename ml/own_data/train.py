"""Second step of training: fits every model that has enough data and writes the files the server reads.

    python -m own_data.train FEATURESFOLDER NEWFOLDER

Run it from the folder `ml`, on the training machine. A model with too little data is left out and the hand-written rules stay in use.
A model that is not good enough on the test families is left out too. `report.md` in the new folder says which is which and why.
"""
import json
import sys
from pathlib import Path

from . import fit, tables
from .gates import GATES


def train(features, out):
    about, rows = tables.read(features)
    out = Path(out)
    (out / 'own').mkdir(parents=True)  # stops if the folder exists
    children = len({r['child'] for r in rows})
    made_up = bool(about.get('simulated'))
    trained_on = f'{"MADE-UP DATA, for testing the code only: " if made_up else ""}{len(rows)} rounds of {children} children on this platform, export {about.get("export")}'
    report = {'export': about.get('export'), 'simulated': made_up, 'rounds': len(rows), 'children': children, 'models': {}}

    def write(name, file):
        if made_up:
            file['simulated'] = True  # the server refuses such a file
        (out / 'own' / name).write_text(json.dumps(file, indent=1) + '\n', encoding='utf8')

    file, said = fit.fit_two_way('own-round-checker', tables.checker_rows(rows), GATES['checker'], trained_on)
    report['models']['round checker'] = said
    if file:
        write('round-checker.json', file)

    # A break is suggested for at most one round in ten that would have been finished
    file, said = fit.fit_two_way('own-break', tables.pause_rows(rows), GATES['pause'], trained_on, false_alarms=0.1)
    report['models']['break predictor'] = said
    if file:
        write('break.json', file)

    for game, found in sorted(tables.level_rows(rows).items()):
        file, said = fit.fit_level(game, found, trained_on)
        report['models'][f'level chooser: {game}'] = said
        if file:
            write(f'level-{game}.json', file)

    progress = []
    for (game, version, measure), pairs in sorted(tables.progress_pairs(rows).items()):
        name = f'personal progress: {game}, {measure}'
        if len(pairs) < GATES['progress']['pairs']:
            report['models'][name] = {'state': 'waiting', 'have': {'pairs': len(pairs)}, 'short': [f'pairs: {len(pairs)} of {GATES["progress"]["pairs"]}']}
            continue
        row = {'game': game, 'gameVersion': version, 'measure': measure, **tables.steadiness(pairs)}
        progress.append(row)
        report['models'][name] = {'state': 'made', 'have': {'pairs': len(pairs)}, 'scores': {'icc': row['icc'], 'steady_enough_to_follow_one_child': row['icc'] >= 0.75}}

    age = []
    for key, found in sorted(tables.age_rows(rows).items()):
        row, said = fit.fit_age(key, found)
        report['models'][f'play by age: {key[0]}, {key[2]}'] = said
        if row:
            age.append(row)

    maps = []
    for key, rounds in sorted(tables.map_rows(rows).items()):
        row, said = fit.fit_map(key, rounds)
        report['models'][f'play-style map: {key[0]}'] = said
        if row:
            maps.append(row)

    if progress or age or maps:
        examples = [
            {'game': r['game'], 'gameVersion': r['gameVersion'], 'measure': r['measure'], 'ageMonths': age_at, 'value': value, 'distance': fit.age_distance(r, age_at, value)}
            for r in age[:3] for age_at, value in [(r['centre'], r['mean'][0] + 1.0), (r['ages'][0], r['mean'][0])]
        ]
        write('tables.json', {'format': 1, 'head': 'own-tables', 'kind': 'tables', 'trained_on': trained_on, 'progress': progress, 'age': age, 'maps': maps, 'examples': examples})

    (out / 'report.json').write_text(json.dumps(report, indent=1) + '\n', encoding='utf8')
    (out / 'report.md').write_text(as_text(report), encoding='utf8')
    return report


def as_text(report):
    lines = [
        '# Models from the platform\'s own play data', '',
        f'{"**MADE-UP DATA. These files test the code and must not be used.** " if report["simulated"] else ""}'
        f'{report["rounds"]} rounds of {report["children"]} children, export {report["export"]}.', '',
        '| Model | State | Why |', '|---|---|---|',
    ]
    for name, said in report['models'].items():
        if said['state'] == 'waiting':
            why = 'Too little data yet. ' + '; '.join(said['short'])
        else:
            why = said.get('why') or '; '.join(f'{k}: {round(v, 3) if isinstance(v, float) else v}' for k, v in said.get('scores', {}).items())
        lines.append(f'| {name} | {said["state"]} | {why} |')
    lines += ['', '"waiting": the hand-written rules stay in use. "held back": enough data, but not good enough on the test families, so not used either.', '']
    return '\n'.join(lines)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Use: python -m own_data.train FEATURESFOLDER NEWFOLDER')
    done = train(sys.argv[1], sys.argv[2])
    states = [said['state'] for said in done['models'].values()]
    print(f'{states.count("made")} made, {states.count("held back")} held back, {states.count("waiting")} waiting for more data. See report.md in {sys.argv[2]}.')
