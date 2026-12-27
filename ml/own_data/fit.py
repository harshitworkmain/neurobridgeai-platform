"""Fits the models. Runs on the training machine only (needs numpy and scikit-learn): never on a family's or a developer's computer with real data."""
import math

import numpy as np
from scipy import optimize, stats
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, roc_auc_score
from sklearn.model_selection import GroupKFold, KFold

from . import tables
from .gates import GATES
from .tables import BANDS

SEED = 20261227
RESAMPLES = 200
# Two chances closer than this count as level (LEVEL_TIE in src/portal/games/own.ts)
LEVEL_TIE = 1e-6


def matrix(inputs, raws):
    return np.array([[np.nan if raw.get(name) is None else float(raw[name]) for name in inputs] for raw in raws], dtype=float)


class Prepared:
    """Missing values filled with the middle value of the training rows, then every input brought to the same size."""

    def __init__(self, inputs, raws):
        x = matrix(inputs, raws)
        self.inputs = inputs
        with np.errstate(all='ignore'):
            self.fill = np.where(np.isnan(x).all(axis=0), 0.0, np.nanmedian(x, axis=0))
        filled = np.where(np.isnan(x), self.fill, x)
        self.mean = filled.mean(axis=0)
        scale = filled.std(axis=0)
        self.scale = np.where(scale > 0, scale, 1.0)

    def __call__(self, raws):
        x = matrix(self.inputs, raws)
        return (np.where(np.isnan(x), self.fill, x) - self.mean) / self.scale


def portable_chances(model, raws):
    """What the app's code works out from the file (`chances` in src/portal/games/own.ts), written again here to make the worked examples."""
    x = matrix(model['inputs'], raws)
    z = (np.where(np.isnan(x), np.array(model['fill']), x) - np.array(model['mean'])) / np.array(model['scale'])
    if model['kind'] == 'additive':
        z = np.column_stack([np.interp(z[:, i], curve['at'], curve['to']) for i, curve in enumerate(model['curves'])])
    sums = z @ np.array(model['coef']).T + np.array(model['intercept'])
    if model['kind'] != 'softmax':
        p = 1 / (1 + np.exp(-sums[:, 0]))
        return np.column_stack([1 - p, p])
    e = np.exp(sums - sums.max(axis=1, keepdims=True))
    return e / e.sum(axis=1, keepdims=True)


# ---------- The kinds of model that compete for a yes-or-no question ----------

class Straight:
    """Logistic regression: every input counts in a straight line."""
    kind = 'logistic'

    def __init__(self, inputs, raws, y, weight=None):
        self.prepared = Prepared(inputs, raws)
        self.fitted = LogisticRegression(max_iter=5000).fit(self.prepared(raws), y, sample_weight=weight)
        self.classes = self.fitted.classes_.tolist()

    def proba(self, raws):
        return self.fitted.predict_proba(self.prepared(raws))

    def numbers(self):
        return {'coef': self.fitted.coef_.tolist(), 'intercept': self.fitted.intercept_.tolist()}


class Additive:
    """Logistic regression on straight pieces between five points of each input, so an input may count most in the middle or at both ends."""
    kind = 'additive'

    def __init__(self, inputs, raws, y):
        self.prepared = Prepared(inputs, raws)
        z = self.prepared(raws)
        # The outer points leave out the last hundredth on each side. Beyond them the curve is flat.
        self.at = [np.unique(np.quantile(z[:, i], [0.01, 0.25, 0.5, 0.75, 0.99])) for i in range(z.shape[1])]
        self.fitted = LogisticRegression(max_iter=5000).fit(self.pieces(z), y)
        self.classes = self.fitted.classes_.tolist()

    def pieces(self, z):
        return np.column_stack([np.interp(z[:, i], at, unit) for i, at in enumerate(self.at) for unit in np.eye(len(at))])

    def proba(self, raws):
        return self.fitted.predict_proba(self.pieces(self.prepared(raws)))

    def numbers(self):
        heights, start = [], 0
        for at in self.at:
            heights.append(self.fitted.coef_[0][start:start + len(at)].tolist())
            start += len(at)
        return {
            'curves': [{'at': at.tolist(), 'to': to} for at, to in zip(self.at, heights)],
            'coef': [[1.0] * len(self.at)], 'intercept': self.fitted.intercept_.tolist(),
        }


class Trees:
    """Boosted trees. Scored for the report, but the app has no way to run them yet: that is worth adding only if they win clearly."""
    kind = None

    def __init__(self, inputs, raws, y, weight=None):
        self.inputs = inputs
        self.fitted = HistGradientBoostingClassifier(
            max_iter=150, learning_rate=0.06, max_leaf_nodes=8, min_samples_leaf=20, random_state=SEED).fit(matrix(inputs, raws), y, sample_weight=weight)
        self.classes = self.fitted.classes_.tolist()

    def proba(self, raws):
        return self.fitted.predict_proba(matrix(self.inputs, raws))


def as_file(head, variant, model_kind, cut, trained_on, scores):
    prepared = model_kind.prepared
    model = {
        'format': 1, 'head': head, 'variant': variant, 'kind': model_kind.kind, 'inputs': prepared.inputs,
        'fill': prepared.fill.tolist(), 'mean': prepared.mean.tolist(), 'scale': prepared.scale.tolist(),
        'classes': model_kind.classes, **model_kind.numbers(),
        'cut': cut, 'floor': None, 'trained_on': trained_on, 'scores': scores,
    }
    # The worked examples are made up from the middle and the spread of the inputs. No child's round goes into the file.
    examples = [
        {name: float(prepared.mean[i] + step * (1 if i % 2 else -1) * prepared.scale[i]) for i, name in enumerate(prepared.inputs)}
        for step in (0.0, 1.0, -0.5)
    ]
    proba = portable_chances(model, examples)
    gap = float(np.abs(proba - model_kind.proba(examples)).max())
    if gap > 1e-9:
        raise RuntimeError(f'the file would answer differently from the fitted model (by {gap})')
    model['examples'] = [{'raw': raw, 'proba': row.tolist()} for raw, row in zip(examples, proba)]
    return model


# ---------- Choosing between kinds of model, on the training side only ----------

def draws_of_children(children, times):
    """Rows of the data, drawn again child by child, so that a child's rounds stay together."""
    names, where = np.unique(children, return_inverse=True)
    order = np.argsort(where, kind='stable')
    rows_of = np.split(order, np.cumsum(np.bincount(where))[:-1])
    random = np.random.default_rng(SEED)
    for _ in range(times):
        yield np.concatenate([rows_of[k] for k in random.integers(0, len(names), len(names))])


def simplest_level_with_the_best(names, score, draws):
    """The rule of the head tournaments. `names` go from simple to complex, `score(name, rows)` is higher for better, rows=None means all.

    The first candidate wins whose gap to the best has a 95% interval that reaches 0. Returns (winner, one line for each candidate)."""
    whole = {name: score(name, None) for name in names}
    best = max(names, key=lambda name: whole[name])
    gaps = {name: [] for name in names}
    if len(names) > 1:
        for rows in draws:
            top = score(best, rows)
            for name in names:
                gap = top - score(name, rows)
                if not np.isnan(gap):
                    gaps[name].append(gap)
    said, winner = [], None
    for name in names:
        low, high = (float(v) for v in np.quantile(gaps[name], [0.025, 0.975])) if gaps[name] else (0.0, 0.0)
        level = name == best or low <= 0
        if level and winner is None:
            winner = name
        said.append({'name': name, 'score': float(whole[name]), 'gap_low': low, 'gap_high': high, 'level_with_best': bool(level)})
    return winner, said


def split(found):
    """Families were put on the training or the testing side when the export was made, and stay there."""
    train = [f for f in found if f[0]['set'] != 'test']
    test = [f for f in found if f[0]['set'] == 'test']
    return train, test


def fit_two_way(head, found, gate, trained_on, false_alarms=None):
    """A yes-or-no model. Returns (file or None, what the report says)."""
    train, test = split(found)
    y = np.array([f[2] for f in train])
    have = {'rounds': len(train), 'each': int(min(y.sum(), len(y) - y.sum())) if len(y) else 0, 'children': len({f[0]['child'] for f in train})}
    short = [f'{name}: {have[name]} of {gate[name]}' for name in ('rounds', 'each', 'children') if have[name] < gate[name]]
    if short:
        return None, {'state': 'waiting', 'have': have, 'short': short}
    raws = [f[1] for f in train]
    inputs = sorted(raws[0])
    groups = np.array([f[0]['child'] for f in train])

    # Which kind of model? Each answers for training children it did not see while fitting (folds by child). The test side is not touched.
    kinds = {'logistic regression': Straight}
    if all(have[name] >= least for name, least in gate['additive_from'].items()):
        kinds['additive model'] = Additive
    if all(have[name] >= least for name, least in gate['trees_from'].items()):
        kinds['boosted trees'] = Trees
    held_by = {name: np.zeros(len(train)) for name in kinds}
    for a, b in GroupKFold(n_splits=5).split(raws, y, groups):
        for name, kind in kinds.items():
            held_by[name][b] = kind(inputs, [raws[i] for i in a], y[a]).proba([raws[i] for i in b])[:, 1]

    def auroc(name, rows):
        truth, chance = (y, held_by[name]) if rows is None else (y[rows], held_by[name][rows])
        return roc_auc_score(truth, chance) if 0 < truth.sum() < len(truth) else np.nan

    winner, candidates = simplest_level_with_the_best(list(kinds), auroc, draws_of_children(groups, RESAMPLES))
    used = winner
    if kinds[winner].kind is None:
        # The winner cannot run in the app yet. The report says so, and the best of the others is used.
        used, _ = simplest_level_with_the_best([name for name in kinds if kinds[name].kind], auroc, draws_of_children(groups, RESAMPLES))
    fitted, held = kinds[used](inputs, raws, y), held_by[used]

    # The cut-off comes from the same unseen answers, never from the test side
    if false_alarms is not None:
        cut = float(np.quantile(held[y == 0], 1 - false_alarms))
    else:
        steps = np.unique(held)
        found_at = 1 - np.searchsorted(np.sort(held[y == 1]), steps) / (y == 1).sum()
        alarms_at = 1 - np.searchsorted(np.sort(held[y == 0]), steps) / (y == 0).sum()
        cut = float(steps[np.argmax(found_at - alarms_at)])

    scores = {'train_rounds': len(train), 'train_children': have['children'], 'auroc_folds': float(roc_auc_score(y, held)), 'winner': winner, 'used': used, 'candidates': candidates}
    state = 'held back'
    if test and len({f[2] for f in test}) == 2:
        truth = np.array([f[2] for f in test])
        chance = fitted.proba([f[1] for f in test])[:, 1]
        scores.update({
            'test_rounds': len(test), 'test_children': len({f[0]['child'] for f in test}), 'auroc_test': float(roc_auc_score(truth, chance)),
            'brier_test': float(brier_score_loss(truth, chance)), 'found_test': float((chance[truth == 1] >= cut).mean()),
            'false_alarms_test': float((chance[truth == 0] >= cut).mean()),
        })
        if scores['auroc_test'] >= gate['auroc']:
            state = 'made'
    scores['needed_auroc_test'] = gate['auroc']
    file = as_file(head, 'all games', fitted, cut, trained_on, scores)
    return (file if state == 'made' else None), {'state': state, 'have': have, 'scores': scores}


def nearest(rule_level, last_level, chance):
    """The level next to the last one with the best chance of being about right. The rule's level wins a tie (`nearest` in own.ts)."""
    near = [level for level in (last_level - 1, last_level, last_level + 1) if 1 <= level <= 5]
    best = near[0]
    for level in near:
        if chance[level] > chance[best] + LEVEL_TIE or (level == rule_level and chance[level] >= chance[best] - LEVEL_TIE):
            best = level
    return best


def propose_by_bands(proba, classes, rows):
    """The level the app would use for each round (`proposeLevel` in own.ts). `proba` answers for a list of inputs."""
    right = list(classes).index('right')
    chances = np.zeros((len(rows), 6))
    for level in range(1, 6):
        chances[:, level] = proba([{**r['chooser'], 'level': level, 'step': level - r['chooser']['last_level']} for r in rows])[:, right]
    return np.array([nearest(r['ruleLevel'], r['chooser']['last_level'], chances[i]) for i, r in enumerate(rows)])


def log_odds(share):
    share = np.clip(share, 0.02, 0.98)
    return np.log(share / (1 - share))


ABILITY_ROUNDS = 10  # as in own.ts


def right_chance(model, level, history, age):
    """The chance that a level comes out about right (`rightChance` in own.ts)."""
    seen, pull = history[-ABILITY_ROUNDS:], model['within'] / model['between']
    total = sum(float(log_odds(success)) + model['difficulty'][played - 1] for played, success in seen)
    ability = (total + pull * (model['line'][0] + model['line'][1] * age)) / (len(seen) + pull)
    usual, spread = ability - model['difficulty'][level - 1], math.sqrt(model['within'] + model['within'] / (len(seen) + pull))
    return float(stats.norm.cdf((float(log_odds(0.85)) - usual) / spread) - stats.norm.cdf((float(log_odds(0.5)) - usual) / spread))


def fit_ability(plays):
    """Ability and difficulty on one scale: log-odds of the share right = the child's ability - the level's difficulty.

    The difficulties come from all rounds of all children, by turns: abilities from difficulties, then difficulties from abilities."""
    names, child = np.unique([r['child'] for r in plays], return_inverse=True)
    level = np.array([r['level'] for r in plays]) - 1
    y = log_odds(np.array([r['success'] for r in plays], dtype=float))
    age = np.array([r['ageMonths'] for r in plays], dtype=float)
    rounds = np.bincount(child)
    played = np.bincount(level, minlength=5)
    difficulty = np.zeros(5)
    for _ in range(200):
        ability = np.bincount(child, y + difficulty[level]) / rounds
        new = np.bincount(level, ability[child] - y, minlength=5) / np.maximum(played, 1)
        # A level nobody played lies between its neighbours
        new = np.interp(np.arange(5), np.flatnonzero(played), new[played > 0])
        new -= new[2]
        settled = np.abs(new - difficulty).max() < 1e-8
        difficulty = new
        if settled:
            break
    ability = np.bincount(child, y + difficulty[level]) / rounds
    ages = np.bincount(child, age) / rounds
    slope, constant = np.polyfit(ages, ability, 1) if ages.std() > 0 else (0.0, ability.mean())
    within = float(((y + difficulty[level] - ability[child]) ** 2).sum() / max(len(y) - len(names), 1))
    # How much children of one age differ, without what comes from having few rounds of each
    between = float(np.var(ability - constant - slope * ages) - (within / rounds).mean())
    return {'kind': 'ability', 'difficulty': difficulty.tolist(), 'line': [float(constant), float(slope)], 'within': max(within, 0.01), 'between': max(between, 0.05)}


def propose_by_ability(model, rows):
    """The level the app would use for each round (`proposeByAbility` in own.ts)."""
    out = []
    for r in rows:
        last = r['history'][-1][0]
        near = [level for level in (last - 1, last, last + 1) if 1 <= level <= 5]
        out.append(nearest(r['ruleLevel'], last, {level: right_chance(model, level, r['history'], r['ageMonths']) for level in near}))
    return np.array(out)


def ability_file(game, model, trained_on, scores):
    age = -model['line'][0] / model['line'][1] if abs(model['line'][1]) > 1e-9 else 60.0
    age = float(min(120.0, max(36.0, age)))
    made_up = [([[3, 0.7]], 3), ([[1, 0.95], [2, 0.9], [3, 0.4]], 2), ([[5, 1.0]] * 12, 4)]
    return {
        'format': 1, 'head': 'own-level', 'variant': game, **model, 'trained_on': trained_on, 'scores': scores,
        'examples': [{'history': history, 'ageMonths': age, 'level': level, 'chance': right_chance(model, level, history, age)} for history, level in made_up],
    }


def share_right(rows, proposed):
    """Which share of rounds would have been about right with this way of choosing? Worked out from rounds that were played another way.

    A round can speak for a way of choosing only if that way would have picked the level that was played, and it then counts by how unlikely
    that level was. Returns a function of the rows to look at."""
    good = np.array([r['success'] is not None and 0.5 <= r['success'] < 0.85 for r in rows], dtype=float)
    weight = (proposed == np.array([r['level'] for r in rows])) / np.array([r['levelProbability'] for r in rows])

    def value(at):
        w, g = (weight, good) if at is None else (weight[at], good[at])
        return float((w * g).sum() / w.sum()) if w.sum() > 0 else np.nan
    return value


def fit_level(game, found, plays, trained_on, resamples=500):
    """Which of the levels next to the last one will be about right? `found`: rounds where a model would have been asked. `plays`: every finished Play round."""
    gate = GATES['level']
    train, test = split(found)
    labels = [f[2] for f in train]
    have = {
        'rounds': len(train), 'by_chance': sum(bool(f[0]['levelByChance']) for f in train),
        'each': min(labels.count(name) for name in BANDS), 'children': len({f[0]['child'] for f in train}),
    }
    short = [f'{name}: {have[name]} of {gate[name]}' for name in have if have[name] < gate[name]]
    if short:
        return None, {'state': 'waiting', 'have': have, 'short': short}
    plays = [r for r in plays if r['set'] != 'test']
    rows, y = [f[0] for f in train], np.array(labels)
    inputs = sorted(rows[0]['chooser'])
    # Rounds at a level that chance picked count for more, by how unlikely they were. Capped, because a few rounds that count thirty-fold each make the fit jumpy.
    weight = np.array([min(1 / (r['levelProbability'] or 1), gate['most_weight']) for r in rows])

    def bands(kind, at):
        model = kind(inputs, [rows[i]['chooser'] for i in at], y[at], weight[at])
        return model, lambda asked: propose_by_bands(model.proba, model.classes, asked)

    def by_ability(at):
        children = {rows[i]['child'] for i in at}
        model = fit_ability([r for r in plays if r['child'] in children])
        return model, lambda asked: propose_by_ability(model, asked)

    # From few numbers to many: 9 numbers, then 21, then trees
    kinds = {'ability and difficulty on one scale': by_ability, 'three bands, logistic regression': lambda at: bands(Straight, at)}
    if have['children'] >= gate['trees_from']['children']:
        kinds['three bands, boosted trees'] = lambda at: bands(Trees, at)

    # Which kind of model? Each proposes levels for training children it did not see, and all are judged on the same rounds
    children = np.array([r['child'] for r in rows])
    judged = np.array([bool(r['levelProbability'] and r['ruleLevel']) for r in rows])
    held = {name: np.zeros(len(rows), dtype=int) for name in kinds}
    for a, b in GroupKFold(n_splits=5).split(rows, y, children):
        for name, make in kinds.items():
            held[name][b] = make(a)[1]([rows[i] for i in b])
    seen = [r for r, ok in zip(rows, judged) if ok]
    value_of = {name: share_right(seen, held[name][judged]) for name in kinds}
    winner, candidates = simplest_level_with_the_best(list(kinds), lambda name, at: value_of[name](at), list(draws_of_children(children[judged], RESAMPLES)))
    used = winner
    if winner == 'three bands, boosted trees':
        used, _ = simplest_level_with_the_best(list(kinds)[:2], lambda name, at: value_of[name](at), list(draws_of_children(children[judged], RESAMPLES)))
    model, ask = kinds[used](np.arange(len(rows)))

    # Would children have had more rounds that were about right with the model than with the hand-written rule?
    scores = {
        'winner': winner, 'used': used, 'candidates': candidates,
        'train_rounds': len(train), 'train_children': have['children'], 'test_rounds': len(test), 'test_children': len({f[0]['child'] for f in test}),
    }
    state = 'held back'
    usable = [f[0] for f in test if f[0]['levelProbability'] and f[0]['ruleLevel']]
    if usable:
        proposed, ruled, played = ask(usable), np.array([r['ruleLevel'] for r in usable]), np.array([r['level'] for r in usable])
        with_model, with_rule = share_right(usable, proposed), share_right(usable, ruled)
        # The model's side rests on the rounds played at the level it proposes where the rule wanted another one.
        # Rounds played at the rule's level are the usual case and say nothing about what the model would add.
        apart = int(((proposed == played) & (proposed != ruled)).sum())
        gains = np.array([with_model(at) - with_rule(at) for at in draws_of_children(np.array([r['child'] for r in usable]), resamples)])
        gains = gains[~np.isnan(gains)]
        scores.update({
            'right_with_rule': with_rule(None), 'right_with_model': with_model(None), 'rounds_that_tell_them_apart': apart,
            'needed_rounds_that_tell_them_apart': gate['tell_apart'],
            'gain_low': float(np.quantile(gains, 0.025)) if len(gains) else None, 'gain_high': float(np.quantile(gains, 0.975)) if len(gains) else None,
        })
        # Used only when enough rounds can tell, and even the careful end of the range is above nothing gained
        if apart >= gate['tell_apart'] and scores['gain_low'] is not None and scores['gain_low'] > 0:
            state = 'made'
    file = None
    if state == 'made':
        file = ability_file(game, model, trained_on, scores) if used == 'ability and difficulty on one scale' else as_file('own-level', game, model, None, trained_on, scores)
    return file, {'state': state, 'have': have, 'scores': scores}


# ---------- One child over time ----------

RANKS = np.linspace(0.01, 0.99, 51)


def bell_scale(values):
    """Puts values on a bell curve by their rank. Kept as 51 points between the 1st and the 99th hundredth, so no child's own number is in the file."""
    at, same = np.unique(np.quantile(values, RANKS), return_inverse=True)
    return {'at': at.tolist(), 'to': (np.bincount(same, stats.norm.ppf(RANKS)) / np.bincount(same)).tolist()}


def fit_change(pairs):
    """Regression-based change: what is the second value usually, given the first one and the age? None when the number has too few different values."""
    first, second, age = (np.array(v, dtype=float) for v in zip(*pairs))
    scale = bell_scale(np.concatenate([first, second]))
    if len(scale['at']) < 5:
        return None
    a, b = (np.interp(v, scale['at'], scale['to']) for v in (first, second))
    x = np.column_stack([np.ones(len(a)), a, age - age.mean()])
    line, *_ = np.linalg.lstsq(x, b, rcond=None)
    miss = float((b - x @ line).std(ddof=min(3, len(a) - 1)))
    if not miss > 1e-9:
        return None
    return {
        'scale': scale, 'line': [float(line[0] - line[2] * age.mean()), float(line[1]), float(line[2])], 'miss': miss,
        'icc': tables.steadiness(list(zip(a.tolist(), b.tolist(), age.tolist())))['icc'],
    }


STEADY = 0.75


def real_change(row, first, later, age):
    """As `realChange` in own.ts."""
    made = row.get('regression')
    if not (made or row)['icc'] >= STEADY or not (made['miss'] if made else row['error']) > 0:
        return None
    if made:
        on = [float(np.interp(v, made['scale']['at'], made['scale']['to'])) for v in (first, later)]
        z = (on[1] - made['line'][0] - made['line'][1] * on[0] - made['line'][2] * age) / made['miss']
    else:
        z = (later - first - row['practice']) / (row['error'] * math.sqrt(2))
    return 'more' if z > 1.96 else 'less' if z < -1.96 else 'same'


# ---------- One child among children of the same age ----------

def bent(v, power):
    """Box-Cox: bends a value so that a lopsided spread becomes even."""
    return (v ** power - 1) / power if abs(power) > 1e-6 else np.log(v)


def age_distance(row, age, value):
    """As `ageDistance` in src/portal/games/own.ts. Takes single numbers or arrays."""
    u = (np.asarray(age, dtype=float) - row['centre']) / row['width']
    mean, spread = np.polynomial.polynomial.polyval(u, row['mean']), np.exp(np.polynomial.polynomial.polyval(u, row['spread']))
    bend = row.get('bend')
    if not bend:
        return (value - mean) / spread
    moved = np.maximum(np.asarray(value, dtype=float) + bend['shift'], 1e-6)
    return (bent(moved / np.exp(mean), bend['power']) if bend['way'] == 'lms' else bent(moved, bend['power']) - mean) / spread


# The mean of log|z| for a normal z is this much under log(1), so it is added back when the spread is fitted on log|residual|
LOG_ABS_NORMAL = 0.6351814227307392


def two_curves(ages, values):
    """The usual value as a curve over age and the spread as a second one, for values that follow a bell curve at each age."""
    centre, width = float(ages.mean()), float(ages.std())
    u = (ages - centre) / width
    mean = np.polynomial.polynomial.polyfit(u, values, 2 if len(ages) >= 150 else 1)
    left = np.abs(values - np.polynomial.polynomial.polyval(u, mean))
    # A number that is the same for every child leaves rounding noise (about 1e-15), not exact zeros, after the curve is taken away
    if left.max() <= 1e-9 * max(1.0, float(np.abs(values).max())):
        return None
    spread = np.polynomial.polynomial.polyfit(u, np.log(np.maximum(left, left[left > 0].min() / 10)), 1)
    spread[0] += LOG_ABS_NORMAL
    return {'centre': centre, 'width': width, 'mean': mean.tolist(), 'spread': spread.tolist()}


def two_curves_reshaped(ages, values):
    """The same two curves after one power has made the values look like a bell curve (Box-Cox)."""
    shift = 1.0 - min(0.0, float(values.min()))
    if np.ptp(values) <= 0:
        return None
    power = float(np.clip(stats.boxcox(values + shift)[1], -1, 2))
    row = two_curves(ages, bent(values + shift, power))
    return row and {**row, 'bend': {'way': 'reshaped', 'power': power, 'shift': shift}}


def growth_chart(ages, values):
    """The LMS method of growth charts (Cole and Green, 1992): middle and spread by age and one skew, all found together."""
    shift = 1.0 - min(0.0, float(values.min()))
    if np.ptp(values) <= 0:
        return None
    v, centre, width = values + shift, float(ages.mean()), float(ages.std())
    u = (ages - centre) / width

    def unlikely(p):
        middle, spread, power = np.exp(p[0] + p[1] * u + p[2] * u ** 2), np.exp(p[3] + p[4] * u), p[5]
        z = bent(v / middle, power) / spread
        return float((z ** 2 / 2 - (power - 1) * np.log(v) + power * np.log(middle) + np.log(spread)).sum())

    start = [float(np.log(np.median(v))), 0, 0, float(np.log(max(np.std(np.log(v)), 0.05))), 0, 1.0]
    best = optimize.minimize(unlikely, start, method='L-BFGS-B', bounds=[(None, None)] * 3 + [(-5, 3), (-2, 2), (-2, 3)])
    if not np.isfinite(best.x).all() or not np.isfinite(best.fun):
        return None
    p = [float(x) for x in best.x]
    return {'centre': centre, 'width': width, 'mean': p[:3], 'spread': p[3:5], 'bend': {'way': 'lms', 'power': p[5], 'shift': shift}}


AGE_WAYS = {'two curves, bell shape': two_curves, 'two curves after reshaping': two_curves_reshaped, 'growth-chart method (LMS)': growth_chart}
CENTILES = np.array([0.05, 0.10, 0.25, 0.50, 0.75, 0.90, 0.95])


def centile_error(far):
    """How far the share of children under each centile is from the centile's own number, on average."""
    return float(np.abs((np.asarray(far)[:, None] < stats.norm.ppf(CENTILES)).mean(axis=0) - CENTILES).mean())


def fit_age(key, found):
    """The usual value at each age, and how wide children of that age are spread around it."""
    gate = GATES['age']
    game, version, measure = key
    train = [f for f in found if f['set'] != 'test']
    test = [f for f in found if f['set'] == 'test']
    ages = np.array([f['age'] for f in train], dtype=float)
    have = {'children': len(train), 'months': int(ages.max() - ages.min()) if len(train) else 0, 'test_children': len(test)}
    short = [f'{name}: {have[name]} of {gate[name]}' for name in have if have[name] < gate[name]]
    if short:
        return None, {'state': 'waiting', 'have': have, 'short': short}
    values = np.array([f['value'] for f in train], dtype=float)
    if two_curves(ages, values) is None:
        return None, {'state': 'held back', 'have': have, 'why': 'every child has the same value'}

    # Which way? Each places training children it did not see while fitting. One child is one row here, so plain folds are folds by child.
    far = {name: np.full(len(train), np.nan) for name in AGE_WAYS}
    with np.errstate(all='ignore'):
        for a, b in KFold(n_splits=5, shuffle=True, random_state=SEED).split(ages):
            for name, way in AGE_WAYS.items():
                part = way(ages[a], values[a])
                if part:
                    far[name][b] = age_distance(part, ages[b], values[b])
        # A way that could not be fitted everywhere does not take part
        ways = [name for name in AGE_WAYS if np.isfinite(far[name]).all()] or list(AGE_WAYS)[:1]
        random = np.random.default_rng(SEED)
        draws = [random.integers(0, len(train), len(train)) for _ in range(RESAMPLES)]
        used, candidates = simplest_level_with_the_best(ways, lambda name, at: -centile_error(far[name] if at is None else far[name][at]), draws)
        row = AGE_WAYS[used](ages, values) or two_curves(ages, values)
    row = {'game': game, 'gameVersion': version, 'measure': measure, 'children': len(train), 'ages': [float(ages.min()), float(ages.max())], **row}
    for c in candidates:
        c['centile_error'] = -c.pop('score')

    # Of test children, eight in ten should lie between the 10th and the 90th centile, and not many more than one in ten on either side.
    # Much more or fewer means the picture of "usual" is wrong, or lopsided.
    seen = [f for f in test if row['ages'][0] <= f['age'] <= row['ages'][1]]
    if not seen:
        return None, {'state': 'held back', 'have': have, 'why': 'no test child of these ages'}
    placed = age_distance(row, np.array([f['age'] for f in seen], dtype=float), np.array([f['value'] for f in seen], dtype=float))
    edge = 1.2815515655446004
    inside, under, over = float((np.abs(placed) < edge).mean()), float((placed <= -edge).mean()), float((placed >= edge).mean())
    low, high = gate['inside']
    # An almost empty side is the sign of a lopsided spread. It can only be seen with enough test children.
    least = gate['least_outside'] if len(placed) >= gate['least_outside_from'] else 0.0
    state = 'made' if low <= inside <= high and max(under, over) <= gate['most_outside'] and min(under, over) >= least else 'held back'
    scores = {
        'used': used, 'candidates': candidates, 'inside_10_to_90_test': inside, 'under_10_test': under, 'over_90_test': over, 'needed': [low, high],
        'most_on_one_side': gate['most_outside'], 'least_on_one_side': least,
    }
    return (row if state == 'made' else None), {'state': state, 'have': have, 'scores': scores}


def fit_map(key, rounds):
    """A few directions that keep most of what differs between rounds of a game (principal components)."""
    gate = GATES['map']
    game, version = key
    have = {'rounds': len(rounds), 'children': len({r['child'] for r in rounds})}
    short = [f'{name}: {have[name]} of {gate[name]}' for name in have if have[name] < gate[name]]
    if short:
        return None, {'state': 'waiting', 'have': have, 'short': short}
    raws = [r['measures'] for r in rounds]
    x = matrix(sorted(raws[0]), raws)
    with np.errstate(all='ignore'):
        keep = np.flatnonzero(np.nanstd(x, axis=0) > 0)
    if len(keep) < 2:
        return None, {'state': 'held back', 'have': have, 'why': 'fewer than two numbers that differ between rounds'}
    inputs = [sorted(raws[0])[i] for i in keep]
    prepared = Prepared(inputs, raws)
    z = prepared(raws)
    _, sizes, directions = np.linalg.svd(z - z.mean(axis=0), full_matrices=False)
    k = min(3, len(inputs))
    kept = (sizes ** 2 / (sizes ** 2).sum())[:k]
    row = {
        'game': game, 'gameVersion': version, 'rounds': len(rounds), 'inputs': inputs, 'mean': prepared.mean.tolist(), 'scale': prepared.scale.tolist(),
        'parts': directions[:k].tolist(), 'kept': kept.tolist(),
    }
    return row, {'state': 'made', 'have': have, 'scores': {'share_of_the_spread_kept': float(kept.sum())}}
