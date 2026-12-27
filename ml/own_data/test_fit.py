"""Needs numpy, scipy and scikit-learn, so it runs on the training machine. From the folder `ml`: python -m unittest own_data.test_fit

Everything here uses made-up children (simulate.py). It shows that the code finds what was put into the made-up data,
that it makes nothing from too little data, and that the files answer as the fitted models do. It says nothing about real children.
"""
import json
import tempfile
import unittest
from pathlib import Path

import numpy as np

from own_data import fit, simulate, tables, train


class Fit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        at = Path(cls.folder.name)
        simulate.write(at / 'rows', 500, 1)
        cls.report = train.train(at / 'rows', at / 'out')
        cls.out = at / 'out'
        simulate.write(at / 'few', 15, 2)
        cls.few = train.train(at / 'few', at / 'few-out')

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    def file(self, name):
        return json.loads((self.out / 'own' / name).read_text(encoding='utf8'))

    def test_too_little_data_makes_nothing(self):
        self.assertEqual({said['state'] for said in self.few['models'].values()}, {'waiting'})
        self.assertEqual(list((Path(self.folder.name) / 'few-out' / 'own').iterdir()), [])
        self.assertTrue(all(said['short'] for said in self.few['models'].values()))

    def test_the_round_checker_finds_helped_rounds(self):
        said = self.report['models']['round checker']
        self.assertEqual(said['state'], 'made', said)
        self.assertGreater(said['scores']['auroc_test'], 0.8)
        model = self.file('round-checker.json')
        self.assertEqual([model['head'], model['classes'], model['simulated']], ['own-round-checker', [0, 1], True])
        self.assertIn(model['kind'], ('logistic', 'additive'))
        self.assertIn('own_helped', model['inputs'])
        # Every kind that took part is in the report, and one of them was used
        names = [c['name'] for c in said['scores']['candidates']]
        self.assertEqual(names[:2], ['logistic regression', 'additive model'])
        self.assertIn(said['scores']['used'], names[:2])
        self.assertTrue(next(c for c in said['scores']['candidates'] if c['name'] == said['scores']['winner'])['level_with_best'])
        self.assertTrue(model['trained_on'].startswith('MADE-UP DATA'))

    def test_the_break_predictor_finds_rounds_that_are_given_up(self):
        said = self.report['models']['break predictor']
        self.assertEqual(said['state'], 'made', said)
        self.assertLess(said['scores']['false_alarms_test'], 0.2)
        self.assertGreater(said['scores']['found_test'], said['scores']['false_alarms_test'])

    def test_files_answer_as_their_examples_say(self):
        for path in (self.out / 'own').glob('*.json'):
            model = json.loads(path.read_text(encoding='utf8'))
            if model['kind'] == 'tables':
                for example in model['examples']:
                    row = next(r for r in model['age'] if (r['game'], r['measure']) == (example['game'], example['measure']))
                    self.assertAlmostEqual(float(fit.age_distance(row, example['ageMonths'], example['value'])), example['distance'])
                for example in model['changes']:
                    row = next(r for r in model['progress'] if (r['game'], r['measure']) == (example['game'], example['measure']))
                    self.assertEqual(fit.real_change(row, example['first'], example['later'], example['ageMonths']), example['change'])
                continue
            if model['kind'] == 'ability':
                for example in model['examples']:
                    self.assertAlmostEqual(fit.right_chance(model, example['level'], example['history'], example['ageMonths']), example['chance'])
                continue
            again = fit.portable_chances(model, [e['raw'] for e in model['examples']])
            np.testing.assert_allclose(again, [e['proba'] for e in model['examples']], atol=1e-12)
            self.assertEqual(len(model['inputs']), len(model['coef'][0]))

    def test_the_level_chooser_is_judged_against_what_really_chose(self):
        for game in simulate.GAMES:
            said = self.report['models'][f'level chooser: {game}']
            self.assertIn(said['state'], ('made', 'held back'), said)
            self.assertIn('right_with_rule', said['scores'])
            if said['state'] == 'made':
                self.assertGreaterEqual(said['scores']['rounds_that_tell_them_apart'], 30)
            self.assertEqual((self.out / 'own' / f'level-{game}.json').exists(), said['state'] == 'made')

    def test_the_ability_model_finds_harder_levels_and_older_children(self):
        plays = tables.play_rows(tables.read(Path(self.folder.name) / 'rows')[1])['memory']
        model = fit.fit_ability(plays)
        self.assertEqual(model['difficulty'], sorted(model['difficulty']), 'each level is harder than the one before')
        self.assertGreater(model['line'][1], 0, 'older children can do more')
        asked = lambda rule, history: int(fit.propose_by_ability(model, [{'ruleLevel': rule, 'history': history, 'ageMonths': 70}])[0])
        self.assertIn(asked(4, [[3, 0.95]] * 6), (3, 4), 'after easy rounds the level does not go down')
        self.assertIn(asked(2, [[3, 0.1]] * 6), (2, 3), 'after hard rounds the level does not go up')

    def test_an_additive_model_finds_what_a_straight_line_cannot(self):
        random = np.random.default_rng(3)
        x = random.normal(size=3000)
        y = (random.random(3000) < np.where(np.abs(x) > 1, 0.8, 0.1)).astype(int)
        raws = [{'x': v} for v in x.tolist()]
        model = fit.Additive(['x'], raws, y)
        file = fit.as_file('own-round-checker', 'test', model, 0.5, 'made up', {})
        low, middle, high = fit.portable_chances(file, [{'x': -2.0}, {'x': 0.0}, {'x': 2.0}])[:, 1]
        self.assertGreater(min(low, high), 0.5)
        self.assertLess(middle, 0.3)
        straight = fit.Straight(['x'], raws, y)
        self.assertGreater(fit.roc_auc_score(y, model.proba(raws)[:, 1]), fit.roc_auc_score(y, straight.proba(raws)[:, 1]) + 0.2)

    def test_the_simplest_kind_level_with_the_best_wins(self):
        right = {'simple': np.array([1, 1, 0, 1] * 50), 'level': np.array([1, 1, 1, 0] * 50), 'worse': np.array([1, 0, 0, 0] * 50)}
        score = lambda name, at: right[name].mean() if at is None else right[name][at].mean()
        draws = list(fit.draws_of_children(np.arange(200), 200))
        self.assertEqual(fit.simplest_level_with_the_best(['simple', 'level'], score, draws)[0], 'simple')
        self.assertEqual(fit.simplest_level_with_the_best(['worse', 'level'], score, draws)[0], 'level')

    def test_the_two_ways_to_bend_find_a_lopsided_number(self):
        random = np.random.default_rng(4)
        ages = random.uniform(36, 96, 4000)
        values = np.exp(3 + 0.01 * ages + random.normal(size=4000) * 0.6)
        for way in (fit.two_curves_reshaped, fit.growth_chart):
            self.assertLess(fit.centile_error(fit.age_distance(way(ages, values), ages, values)), 0.02)
        self.assertGreater(fit.centile_error(fit.age_distance(fit.two_curves(ages, values), ages, values)), 0.03)

    def test_progress_tells_steady_numbers_from_unsteady_ones(self):
        rows = {(r['game'], r['measure']): r for r in self.file('tables.json')['progress']}
        self.assertGreater(rows[('memory', 'answer_ms')]['icc'], rows[('memory', 'sometimes')]['icc'])
        self.assertEqual(rows[('memory', 'always_five')]['error'], 0)
        self.assertNotIn('regression', rows[('memory', 'always_five')])
        made = rows[('memory', 'answer_ms')]['regression']
        self.assertEqual(made['scale']['at'], sorted(set(made['scale']['at'])))
        self.assertGreater(made['line'][1], 0, 'a high first value leads to expect a high second one')

    def test_play_by_age_follows_age_and_is_checked_on_test_children(self):
        tables_file = self.file('tables.json')
        rows = {(r['game'], r['measure']): r for r in tables_file['age']}
        row = next(r for r in tables_file['age'] if r['measure'] == 'answer_ms')
        young, old = [fit.age_distance(row, age, 700) for age in (40, 90)]
        self.assertLess(young, old, 'the same speed is slower than usual for an older child')
        self.assertNotIn(('memory', 'always_five'), rows)
        said = self.report['models'][f'play by age: {row["game"]}, answer_ms']
        self.assertTrue(0.7 <= said['scores']['inside_10_to_90_test'] <= 0.9, said)
        self.assertLessEqual(max(said['scores']['under_10_test'], said['scores']['over_90_test']), 0.2)

    def test_the_map_keeps_numbers_that_differ(self):
        maps = {m['game']: m for m in self.file('tables.json')['maps']}
        self.assertNotIn('always_five', maps['memory']['inputs'])
        self.assertEqual(len(maps['memory']['parts']), 3)
        self.assertLessEqual(sum(maps['memory']['kept']), 1 + 1e-9)

    def test_the_report_can_be_read(self):
        text = (self.out / 'report.md').read_text(encoding='utf8')
        self.assertIn('MADE-UP DATA', text)
        self.assertIn('| round checker | made |', text)


if __name__ == '__main__':
    unittest.main()
