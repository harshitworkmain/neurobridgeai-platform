"""Fits the models. Runs on the training machine only (needs numpy and scikit-learn): never on a family's or a developer's computer with real data."""
import math

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, roc_auc_score
from sklearn.model_selection import GroupKFold

from .gates import GATES
from .tables import BANDS

SEED = 20261227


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
    sums = z @ np.array(model['coef']).T + np.array(model['intercept'])
    if model['kind'] == 'logistic':
        p = 1 / (1 + np.exp(-sums[:, 0]))
        return np.column_stack([1 - p, p])
    e = np.exp(sums - sums.max(axis=1, keepdims=True))
    return e / e.sum(axis=1, keepdims=True)


def as_file(head, variant, kind, prepared, fitted, classes, cut, trained_on, scores):
    model = {
        'format': 1, 'head': head, 'variant': variant, 'kind': kind, 'inputs': prepared.inputs,
        'fill': prepared.fill.tolist(), 'mean': prepared.mean.tolist(), 'scale': prepared.scale.tolist(),
        'classes': classes, 'coef': fitted.coef_.tolist(), 'intercept': fitted.intercept_.tolist(),
        'cut': cut, 'floor': None, 'trained_on': trained_on, 'scores': scores,
    }
    # The worked examples are made up from the middle and the spread of the inputs. No child's round goes into the file.
    examples = [
        {name: float(prepared.mean[i] + step * (1 if i % 2 else -1) * prepared.scale[i]) for i, name in enumerate(prepared.inputs)}
        for step in (0.0, 1.0, -0.5)
    ]
    proba = portable_chances(model, examples)
    gap = float(np.abs(proba - fitted.predict_proba(prepared(examples))).max())
    if gap > 1e-9:
        raise RuntimeError(f'the file would answer differently from the fitted model (by {gap})')
    model['examples'] = [{'raw': raw, 'proba': row.tolist()} for raw, row in zip(examples, proba)]
    return model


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
    prepared = Prepared(inputs, raws)
    fitted = LogisticRegression(max_iter=5000).fit(prepared(raws), y)

    # The cut-off comes from training children the model did not see while fitting (folds by child), never from the test side
    groups = np.array([f[0]['child'] for f in train])
    held = np.zeros(len(train))
    for a, b in GroupKFold(n_splits=5).split(raws, y, groups):
        part = [raws[i] for i in a]
        p = Prepared(inputs, part)
        held[b] = LogisticRegression(max_iter=5000).fit(p(part), y[a]).predict_proba(p([raws[i] for i in b]))[:, 1]
    if false_alarms is not None:
        cut = float(np.quantile(held[y == 0], 1 - false_alarms))
    else:
        steps = np.unique(held)
        cut = float(steps[np.argmax([(held[y == 1] >= s).mean() - (held[y == 0] >= s).mean() for s in steps])])

    scores = {'train_rounds': len(train), 'train_children': have['children'], 'auroc_folds': float(roc_auc_score(y, held))}
    state = 'held back'
    if test and len({f[2] for f in test}) == 2:
        truth = np.array([f[2] for f in test])
        chance = fitted.predict_proba(prepared([f[1] for f in test]))[:, 1]
        scores.update({
            'test_rounds': len(test), 'test_children': len({f[0]['child'] for f in test}), 'auroc_test': float(roc_auc_score(truth, chance)),
            'brier_test': float(brier_score_loss(truth, chance)), 'found_test': float((chance[truth == 1] >= cut).mean()),
            'false_alarms_test': float((chance[truth == 0] >= cut).mean()),
        })
        if scores['auroc_test'] >= gate['auroc']:
            state = 'made'
    scores['needed_auroc_test'] = gate['auroc']
    file = as_file(head, 'all games', 'logistic', prepared, fitted, [0, 1], cut, trained_on, scores)
    return (file if state == 'made' else None), {'state': state, 'have': have, 'scores': scores}


def propose(model, rule_level, chooser):
    """The level the app would use (`proposeLevel` in src/portal/games/own.ts)."""
    right = model['classes'].index('right')
    last = chooser['last_level']
    near = [level for level in (last - 1, last, last + 1) if 1 <= level <= 5]
    chance = portable_chances(model, [{**chooser, 'level': level, 'step': level - last} for level in near])[:, right]
    best = 0
    for i, level in enumerate(near):
        if chance[i] > chance[best] + 1e-9 or (level == rule_level and chance[i] >= chance[best] - 1e-9):
            best = i
    return near[best]


def fit_level(game, found, trained_on, resamples=500):
    """Which of the levels next to the last one will be about right? Rounds at a level that chance picked count for more, by how unlikely they were."""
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
    raws = [f[1] for f in train]
    inputs = sorted(raws[0])
    prepared = Prepared(inputs, raws)
    # Capped, because a few rounds that count thirty-fold each make the fit jumpy
    weight = np.array([min(1 / (f[0]['levelProbability'] or 1), GATES['level']['most_weight']) for f in train])
    fitted = LogisticRegression(max_iter=5000).fit(prepared(raws), np.array(labels), sample_weight=weight)
    file = as_file('own-level', game, 'softmax', prepared, fitted, fitted.classes_.tolist(), None, trained_on, {})

    # Would children have had more rounds that were about right with the model than with the hand-written rule?
    # A test round can speak for a way of choosing only if that way would have picked the level that was played,
    # and it then counts by how unlikely that level was. Both ways are judged like this on the same rounds.
    scores = {'train_rounds': len(train), 'train_children': have['children'], 'test_rounds': len(test), 'test_children': len({f[0]['child'] for f in test})}
    state = 'held back'
    usable = [f for f in test if f[0]['levelProbability'] and f[0]['ruleLevel']]
    if usable:
        good = np.array([f[2] == 'right' for f in usable], dtype=float)
        played = np.array([f[0]['level'] for f in usable])
        proposed = np.array([propose(file, f[0]['ruleLevel'], f[1]) for f in usable])
        ruled = np.array([f[0]['ruleLevel'] for f in usable])
        likely = np.array([f[0]['levelProbability'] for f in usable])
        w_model, w_rule = (proposed == played) / likely, (ruled == played) / likely
        # The model's side rests on the rounds played at the level it proposes where the rule wanted another one.
        # Rounds played at the rule's level are the usual case and say nothing about what the model would add.
        apart = int(((proposed == played) & (proposed != ruled)).sum())
        children = np.array([f[0]['child'] for f in usable])
        names = np.unique(children)
        rows_of = {name: np.flatnonzero(children == name) for name in names}

        def value(w, rows):
            return (w[rows] * good[rows]).sum() / w[rows].sum() if w[rows].sum() > 0 else np.nan

        every = np.arange(len(usable))
        random = np.random.default_rng(SEED)
        gains = []
        for _ in range(resamples):
            rows = np.concatenate([rows_of[name] for name in random.choice(names, len(names))])
            gains.append(value(w_model, rows) - value(w_rule, rows))
        gains = np.array([g for g in gains if not np.isnan(g)])
        scores.update({
            'right_with_rule': float(value(w_rule, every)), 'right_with_model': float(value(w_model, every)), 'rounds_that_tell_them_apart': apart,
            'needed_rounds_that_tell_them_apart': gate['tell_apart'],
            'gain_low': float(np.quantile(gains, 0.025)) if len(gains) else None, 'gain_high': float(np.quantile(gains, 0.975)) if len(gains) else None,
        })
        # Used only when enough rounds can tell, and even the careful end of the range is above nothing gained
        if apart >= gate['tell_apart'] and scores['gain_low'] is not None and scores['gain_low'] > 0:
            state = 'made'
    file['scores'] = scores
    return (file if state == 'made' else None), {'state': state, 'have': have, 'scores': scores}


def age_distance(row, age, value):
    """As `ageDistance` in src/portal/games/own.ts."""
    u = (age - row['centre']) / row['width']
    mean = sum(c * u ** i for i, c in enumerate(row['mean']))
    return (value - mean) / math.exp(sum(c * u ** i for i, c in enumerate(row['spread'])))


# The mean of log|z| for a normal z is this much under log(1), so it is added back when the spread is fitted on log|residual|
LOG_ABS_NORMAL = 0.6351814227307392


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
    centre, width = float(ages.mean()), float(ages.std())
    u = (ages - centre) / width
    mean = np.polynomial.polynomial.polyfit(u, values, 2 if len(train) >= 150 else 1)
    left = np.abs(values - np.polynomial.polynomial.polyval(u, mean))
    # A number that is the same for every child leaves rounding noise (about 1e-15), not exact zeros, after the curve is taken away
    if left.max() <= 1e-9 * max(1.0, float(np.abs(values).max())):
        return None, {'state': 'held back', 'have': have, 'why': 'every child has the same value'}
    spread = np.polynomial.polynomial.polyfit(u, np.log(np.maximum(left, left[left > 0].min() / 10)), 1)
    spread[0] += LOG_ABS_NORMAL
    row = {
        'game': game, 'gameVersion': version, 'measure': measure, 'children': len(train), 'ages': [float(ages.min()), float(ages.max())],
        'centre': centre, 'width': width, 'mean': mean.tolist(), 'spread': spread.tolist(),
    }
    # Of test children, eight in ten should lie between the 10th and the 90th centile, and not many more than one in ten on either side.
    # Much more or fewer means the picture of "usual" is wrong, or lopsided.
    far = np.array([age_distance(row, f['age'], f['value']) for f in test if row['ages'][0] <= f['age'] <= row['ages'][1]])
    edge = 1.2815515655446004
    inside, under, over = float((np.abs(far) < edge).mean()), float((far <= -edge).mean()), float((far >= edge).mean())
    low, high = gate['inside']
    # An almost empty side is the sign of a lopsided spread. It can only be seen with enough test children.
    least = gate['least_outside'] if len(far) >= gate['least_outside_from'] else 0.0
    state = 'made' if low <= inside <= high and max(under, over) <= gate['most_outside'] and min(under, over) >= least else 'held back'
    scores = {
        'inside_10_to_90_test': inside, 'under_10_test': under, 'over_90_test': over, 'needed': [low, high],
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
    return row, {'state': 'made', 'have': have, 'scores': {'kept': float(kept.sum())}}
