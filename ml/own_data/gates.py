"""How much data each model needs before it is made, and how good it must be before it is used.

The numbers are a judgement, not a result: they are set so that a model is not made from a handful of families,
and so that a model that is no better than the hand-written rules is held back. Change them here and nowhere else.
"""

GATES = {
    # Rounds where a grown-up said whether someone helped
    # `additive_from`, `trees_from`: from how much data a more flexible kind of model may compete with logistic regression. The sizes come from
    # a comparison on open school data (docs/ml/own-data-research), so they are a starting point. Which kind is used is decided on the training side.
    'checker': {'rounds': 200, 'each': 30, 'children': 30, 'auroc': 0.70, 'additive_from': {'rounds': 1000}, 'trees_from': {'rounds': 4000}},
    # Rounds of any kind; `each` is how many must have been given up and how many finished
    'pause': {'rounds': 500, 'each': 50, 'children': 30, 'auroc': 0.65, 'additive_from': {'children': 3000}, 'trees_from': {'children': 3000}},
    # For each game: Play rounds after a finished round, how many of them at a level picked by chance, and how many in each of hard, right and easy
    # `tell_apart`: test rounds played at the level the model proposes where the rule wanted another level.
    # At 30, only a gain of about 4 points or more can pass; under about 5 the range is wrong three times too often.
    # `most_weight`: a round at a chance-picked level counts for at most this many rounds
    'level': {'rounds': 300, 'by_chance': 30, 'each': 20, 'children': 30, 'tell_apart': 30, 'most_weight': 5.0, 'trees_from': {'children': 1000}},
    # For each number of a game: pairs of Measure rounds of one child, 1 to 30 days apart
    # `regression_from`: from here on the later round is predicted from the first one and the age, on a bell scale
    'progress': {'pairs': 30, 'regression_from': 60},
    # For each game: children with a Measure round, the months between the youngest and the oldest,
    # test children, and the share of test children that must lie between the 10th and the 90th centile
    # the largest share that may lie under the 10th or over the 90th, and the smallest share on each side,
    # which is checked from `least_outside_from` test children on
    'age': {
        'children': 100, 'months': 24, 'test_children': 20, 'inside': (0.70, 0.90),
        'most_outside': 0.20, 'least_outside': 0.03, 'least_outside_from': 60,
    },
    # For each game
    'map': {'rounds': 300, 'children': 50},
}

