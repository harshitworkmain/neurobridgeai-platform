"""Needs only Python. From the folder `ml`: python -m unittest own_data.test_tables"""
import json
import tempfile
import unittest
from pathlib import Path

from own_data import simulate, tables


def a_round(**changes):
    return {
        'child': 'a', 'set': 'train', 'ageMonths': 60, 'day': 0, 'game': 'memory', 'gameVersion': 1, 'mode': 'measure', 'level': 3, 'levelReason': 'measure',
        'ruleLevel': None, 'levelByChance': None, 'levelProbability': None, 'endReason': 'finished', 'helped': False, 'success': 0.6,
        'measures': {'pairs': 4, 'tries': None}, 'checker': {'events': 9}, 'pause': {'sitting_rounds': 0}, 'chooser': None, **changes,
    }


class Tables(unittest.TestCase):
    def test_the_limits_are_those_of_the_apps_rule(self):
        self.assertEqual([tables.band(v) for v in (0, 0.49, 0.5, 0.84, 0.85, 1)], ['hard', 'hard', 'right', 'right', 'easy', 'easy'])

    def test_who_helped_is_learned_only_from_rounds_with_an_answer(self):
        found = tables.checker_rows([a_round(), a_round(helped=True), a_round(helped=None)])
        self.assertEqual([y for _, _, y in found], [0, 1])

    def test_every_round_tells_whether_it_was_given_up(self):
        found = tables.pause_rows([a_round(), a_round(endReason='idle'), a_round(endReason='closed', helped=True)])
        self.assertEqual([y for _, _, y in found], [0, 1, 1])

    def test_levels_are_learned_from_finished_play_rounds_the_child_played_alone(self):
        play = {'mode': 'play', 'chooser': {'level': 2}, 'levelProbability': 0.9}
        found = tables.level_rows([
            a_round(**play, success=0.9), a_round(**play, success=0.2, game='stars'), a_round(**play, helped=True), a_round(**play, endReason='stopped'),
            a_round(**{**play, 'chooser': None}), a_round(**play, success=None), a_round(chooser={'level': 3}),
        ])
        self.assertEqual({game: [label for _, _, label in rows] for game, rows in found.items()}, {'memory': ['easy'], 'stars': ['hard']})

    def test_pairs_are_the_first_measure_round_and_the_next_within_thirty_days(self):
        rounds = [
            a_round(day=0, measures={'pairs': 4, 'tries': None}), a_round(day=0, measures={'pairs': 9, 'tries': 1}), a_round(day=3, helped=True, measures={'pairs': 8, 'tries': 1}),
            a_round(day=5, measures={'pairs': 6, 'tries': 2}), a_round(day=9, measures={'pairs': 7, 'tries': 2}),
            a_round(child='b', day=0), a_round(child='b', day=40), a_round(child='c', mode='play'),
        ]
        self.assertEqual(tables.progress_pairs(rounds), {('memory', 1, 'pairs'): [(4, 6, 60)]})

    def test_steadiness_matches_the_servers_sums(self):
        said = tables.steadiness([(1, 1, 60), (5, 5, 60), (9, 9, 60)])
        self.assertEqual([said['pairs'], said['icc'], said['error'], said['practice']], [3, 1, 0, 0])
        said = tables.steadiness([(1, 3, 60), (5, 7, 60), (9, 11, 60)])
        self.assertAlmostEqual(said['error'], 2 ** 0.5)
        self.assertEqual(said['practice'], 2)
        self.assertAlmostEqual(said['icc'], (32 - 2) / (32 + 2))

    def test_age_takes_each_childs_first_own_measure_round(self):
        found = tables.age_rows([a_round(helped=True, ageMonths=58), a_round(ageMonths=60), a_round(ageMonths=61, day=9), a_round(child='b', set='test', ageMonths=70)])
        self.assertEqual([(f['child'], f['age'], f['set']) for f in found[('memory', 1, 'pairs')]], [('a', 60, 'train'), ('b', 70, 'test')])
        self.assertNotIn(('memory', 1, 'tries'), found)

    def test_made_up_rows_are_marked_and_read_back(self):
        with tempfile.TemporaryDirectory() as folder:
            made = simulate.write(Path(folder) / 'rows', 12, 3)
            about, rows = tables.read(Path(folder) / 'rows')
            self.assertTrue(about['simulated'])
            self.assertEqual(rows, json.loads(json.dumps(made)))
            self.assertEqual(simulate.rows(12, 3), made, 'the same seed gives the same rows')
            self.assertTrue({'train', 'test'} >= {r['set'] for r in rows})
            (Path(folder) / 'rows' / 'features.json').write_text('{"format": 1}')
            with self.assertRaises(SystemExit):
                tables.read(Path(folder) / 'rows')

    def test_a_sitting_ends_after_half_an_hour_without_a_round(self):
        before = [{'game': 'a', 'finished': True, 'at': 0}, {'game': 'b', 'finished': False, 'at': 40}, {'game': 'b', 'finished': True, 'at': 60}]
        self.assertEqual(len(simulate.sitting_of(before, 80)), 2)
        self.assertEqual(len(simulate.sitting_of(before, 90)), 0)
        said = simulate.pause_inputs(before, 80, 'b', 'play', 2, 50)
        self.assertEqual([said['sitting_rounds'], said['sitting_unfinished'], said['last_unfinished'], said['sitting_minutes'], said['same_game_run']], [2, 1, 0, 40, 2])
        self.assertEqual(said['own_unfinished'], 2 / 8)

    def test_a_childs_own_habit_starts_from_a_middle_value(self):
        self.assertEqual([simulate.helped_before([]), simulate.helped_before([None, True, False])], [0.1, 1.5 / 7])

    def test_the_ability_kind_learns_from_first_rounds_too(self):
        play = {'mode': 'play', 'levelProbability': 0.9}
        found = tables.play_rows([a_round(**play), a_round(**play, helped=True), a_round(**play, endReason='idle'), a_round()])
        self.assertEqual({game: len(rows) for game, rows in found.items()}, {'memory': 1})


if __name__ == '__main__':
    unittest.main()
