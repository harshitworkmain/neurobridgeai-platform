"""Reads the rows that `npm run research:features` wrote and sorts them into what each model learns from. No training here."""
import json
import math
from collections import defaultdict
from pathlib import Path

FORMAT = 2
BANDS = ['hard', 'right', 'easy']


def band(success):
    """The same limits as the app's hand-written rule (src/portal/games/own.ts)."""
    return 'hard' if success < 0.5 else 'easy' if success >= 0.85 else 'right'


def read(folder):
    folder = Path(folder)
    about = json.loads((folder / 'features.json').read_text(encoding='utf8'))
    if about.get('format') != FORMAT:
        raise SystemExit(f'These rows have format {about.get("format")}, this code reads format {FORMAT}')
    with open(folder / 'features.jsonl', encoding='utf8') as lines:
        return about, [json.loads(line) for line in lines if line.strip()]


def own_play(r):
    """Rounds that show the child's own play. A round nobody answered the question for is kept."""
    return r['helped'] is not True


def checker_rows(rows):
    """Did someone help? Only rounds where a grown-up answered."""
    return [(r, r['checker'], int(r['helped'])) for r in rows if r['helped'] in (True, False)]


def pause_rows(rows):
    """Was the round given up? What is known before it starts."""
    return [(r, r['pause'], int(r['endReason'] != 'finished')) for r in rows]


def level_rows(rows):
    """For each game: was the level too hard, about right or too easy? Finished Play rounds after a finished round of the same game."""
    games = defaultdict(list)
    for r in rows:
        if r['mode'] == 'play' and r['chooser'] and r['endReason'] == 'finished' and own_play(r) and r['success'] is not None:
            games[r['game']].append((r, r['chooser'], band(r['success'])))
    return dict(games)


def play_rows(rows):
    """For each game: every finished Play round the child played alone. The ability kind of level chooser learns from all of them."""
    games = defaultdict(list)
    for r in rows:
        if r['mode'] == 'play' and r['endReason'] == 'finished' and own_play(r) and r['success'] is not None:
            games[r['game']].append(r)
    return dict(games)


def measure_rounds(rows):
    """Finished Measure rounds that show the child's own play, for each game and child, oldest first."""
    found = defaultdict(list)
    for r in rows:
        if r['mode'] == 'measure' and r['endReason'] == 'finished' and own_play(r):
            found[(r['game'], r['gameVersion'], r['child'])].append(r)
    for rounds in found.values():
        rounds.sort(key=lambda r: r['day'])
    return found


def progress_pairs(rows):
    """For each number of each game: the first Measure round of a child, the next one 1 to 30 days later, and the age at the first."""
    pairs = defaultdict(list)
    for (game, version, _child), rounds in measure_rounds(rows).items():
        second = next((r for r in rounds if 0 < r['day'] - rounds[0]['day'] <= 30), None)
        if not second:
            continue
        for name, a in rounds[0]['measures'].items():
            b = second['measures'].get(name)
            if a is not None and b is not None:
                pairs[(game, version, name)].append((a, b, rounds[0]['ageMonths']))
    return dict(pairs)


def steadiness(pairs):
    """One-way ICC for single measurements, the usual size of a child's own ups and downs, and the gain from knowing the game.

    The same sums as `steadiness` in server/research/repeat.ts.
    """
    n = len(pairs)
    grand = sum(a + b for a, b, _ in pairs) / (2 * n)
    between = 2 * sum(((a + b) / 2 - grand) ** 2 for a, b, _ in pairs) / (n - 1)
    within = sum((a - b) ** 2 / 2 for a, b, _ in pairs) / n
    icc = (between - within) / (between + within) if between + within else 0.0
    return {'pairs': n, 'icc': icc, 'error': math.sqrt(within), 'practice': sum(b - a for a, b, _ in pairs) / n}


def age_rows(rows):
    """For each number of each game: age and value at each child's first Measure round."""
    found = defaultdict(list)
    for (game, version, child), rounds in measure_rounds(rows).items():
        first = rounds[0]
        for name, value in first['measures'].items():
            if value is not None:
                found[(game, version, name)].append({'child': child, 'set': first['set'], 'age': first['ageMonths'], 'value': value})
    return dict(found)


def map_rows(rows):
    """For each game: the numbers of every finished round that shows the child's own play."""
    found = defaultdict(list)
    for r in rows:
        if r['endReason'] == 'finished' and own_play(r):
            found[(r['game'], r['gameVersion'])].append(r)
    return dict(found)
