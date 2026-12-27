"""Made-up rounds for testing the training code. Nothing here comes from a child, and nothing made from it may be used.

    python -m own_data.simulate NEWFOLDER [children] [seed]

The made-up children have what the models are meant to find: play gets better with age, a level is right for some and hard for others,
helped rounds look different, children give up more often late in a long sitting, and every child has good and bad days.
Writes rows in the form `npm run research:features` writes, marked as simulated.
"""
import json
import math
import random
import sys
from pathlib import Path

GAMES = ['bubbles', 'memory', 'stars']
SITTING_GAP = 30
ROUNDS_KNOWN = 200
ABILITY_ROUNDS = 10


def sitting_of(before, now):
    """As `sittingOf` in src/portal/games/own.ts."""
    start, following = len(before), now
    while start > 0 and following - before[start - 1]['at'] < SITTING_GAP:
        start -= 1
        following = before[start]['at']
    return before[start:]


def helped_before(answers):
    """As `helpedBefore` in own.ts."""
    said = [a for a in answers[-ROUNDS_KNOWN:] if a is not None]
    return (sum(said) + 0.5) / (len(said) + 5)


def pause_inputs(before, now, game, mode, level, age):
    sitting, known = sitting_of(before, now), before[-ROUNDS_KNOWN:]
    run = 0
    while run < len(sitting) and sitting[-1 - run]['game'] == game:
        run += 1
    return {
        'sitting_rounds': len(sitting), 'sitting_unfinished': sum(not r['finished'] for r in sitting),
        'last_unfinished': int(not sitting[-1]['finished']) if sitting else None, 'sitting_minutes': now - sitting[0]['at'] if sitting else 0,
        'same_game_run': run, 'measure': int(mode == 'measure'), 'level': level, 'age_months': age,
        'own_unfinished': (sum(not r['finished'] for r in known) + 1) / (len(known) + 5),
    }


def rows(children=300, seed=1):
    chance = random.Random(seed)
    out = []
    for c in range(children):
        child = f'made-up-{c:05d}'
        side = 'test' if chance.random() < 0.2 else 'train'
        age0 = chance.randint(36, 96)
        skill = chance.gauss(0, 1) + (age0 - 66) / 24
        patience = chance.gauss(0, 1)
        before, now, last, alone, answers = [], 0.0, {}, {}, []
        for day in sorted(chance.sample(range(0, 60), chance.randint(3, 10))):
            now += 24 * 60
            age = age0 + day // 30
            for n in range(chance.randint(2, 9)):
                game = chance.choice(GAMES)
                measure = n == 0 and chance.random() < 0.6
                mode = 'measure' if measure else 'play'
                earlier = last.get(game)
                if measure:
                    level, rule, by_chance, likely, reason = 3, None, None, None, 'measure'
                elif not earlier or not earlier['finished']:
                    level, reason = (earlier['level'], 'not-finished') if earlier else (1, 'first')
                    rule, by_chance, likely = level, False, 1.0
                else:
                    step = 1 if earlier['success'] >= 0.85 else -1 if earlier['success'] < 0.5 else 0
                    rule = min(5, max(1, earlier['level'] + step))
                    reason = 'easy' if step > 0 else 'hard' if step < 0 else 'right'
                    near = [x for x in (rule - 1, rule, rule + 1) if 1 <= x <= 5]
                    by_chance = chance.random() < 0.1
                    level = chance.choice(near) if by_chance else rule
                    likely = 0.1 / len(near) + (0.9 if level == rule else 0)
                helped = chance.random() < 0.12
                answered = chance.random() < 0.8
                today = chance.gauss(0, 0.5)
                success = 1 / (1 + math.exp(-(1.3 * (skill + today - (level - 3) * 0.9) + (1.5 if helped else 0) + 0.4)))
                success = min(1.0, max(0.0, success + chance.gauss(0, 0.07)))
                pause = pause_inputs(before, now, game, mode, level, age)
                gives_up = 1 / (1 + math.exp(-(-3.2 + 0.35 * pause['sitting_rounds'] + 1.2 * (pause['last_unfinished'] or 0) - 0.6 * patience + (0.8 if success < 0.4 else 0))))
                finished = chance.random() > gives_up
                gap = max(150.0, chance.gauss(900 - 4 * (age - 36) - 80 * skill, 120)) * (1.5 if helped else 1)
                events = chance.randint(20, 40) if finished else chance.randint(3, 15)
                out.append({
                    'child': child, 'set': side, 'ageMonths': age, 'day': day, 'game': game, 'gameVersion': 1, 'mode': mode, 'level': level, 'levelReason': reason,
                    'ruleLevel': rule, 'levelByChance': by_chance, 'levelProbability': likely, 'levelModel': None,
                    'endReason': 'finished' if finished else chance.choice(['stopped', 'idle', 'closed']), 'helped': helped if answered else None, 'calm': False,
                    'success': success,
                    'measures': {
                        'right_share': round(success * 100 + chance.gauss(0, 3), 2), 'answer_ms': round(gap + chance.gauss(0, 40), 1),
                        'always_five': 5, 'sometimes': round(chance.gauss(10, 2), 2) if chance.random() < 0.7 else None,
                    },
                    'checker': {
                        'duration_s': events * gap / 1000, 'events': events, 'gap_mean_ms': gap, 'gap_spread_ms': gap * (0.25 if helped else 0.5) + chance.gauss(0, 20),
                        'gap_max_ms': gap * chance.uniform(2, 4), 'success': success, 'level': level, 'age_months': age, 'touch': 1, 'own_helped': helped_before(answers),
                    },
                    'pause': pause,
                    'chooser': {
                        'level': level, 'last_level': earlier['level'], 'last_success': earlier['success'], 'step': level - earlier['level'],
                        'rounds_before': min(earlier['n'], 20), 'age_months': age,
                    } if mode == 'play' and earlier and earlier['finished'] else None,
                    'history': [[x['level'], x['success']] for x in [y for y in alone[game][:-1] if not y['helped']][-(ABILITY_ROUNDS - 1):] + alone[game][-1:]]
                    if mode == 'play' and earlier and earlier['finished'] else None,
                })
                if mode == 'play':
                    last[game] = {'level': level, 'success': success, 'finished': finished, 'n': (earlier['n'] if earlier else 0) + 1}
                if mode == 'play' and finished:
                    alone.setdefault(game, []).append({'level': level, 'success': success, 'helped': helped and answered})
                answers.append(helped if answered else None)
                before.append({'game': game, 'finished': finished, 'at': now})
                now += events * gap / 60000 + chance.uniform(0.5, 3)
                if not finished and chance.random() < 0.7:
                    break
    return out


def write(folder, children=300, seed=1):
    folder = Path(folder)
    folder.mkdir(parents=True)
    made = rows(children, seed)
    with open(folder / 'features.jsonl', 'w', encoding='utf8') as lines:
        for row in made:
            lines.write(json.dumps(row) + '\n')
    (folder / 'features.json').write_text(json.dumps({
        'format': 2, 'export': f'simulated-{seed}', 'simulated': True, 'rounds': len(made), 'children': children, 'games': {game: 1 for game in GAMES},
    }, indent=1) + '\n', encoding='utf8')
    return made


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit('Use: python -m own_data.simulate NEWFOLDER [children] [seed]')
    made = write(sys.argv[1], *(int(v) for v in sys.argv[2:4]))
    print(f'{len(made)} made-up rounds written to {sys.argv[1]}')
