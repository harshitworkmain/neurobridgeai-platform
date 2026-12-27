"""Level chooser: which family finds a better level from the same logged rounds? Made-up children, three different truths.

Every family learns from rounds played under the app's rule with one round in ten at a chance-picked nearby level, as the app saves them.
Each is then let loose on new made-up children, and the score is the TRUE share of rounds that were "about right" (50% to 85% right).
That is possible only because the children are made up: with real children the off-policy estimate has to stand in for it.

What this can show: how much data each family needs under a stated truth, and what happens when its assumption is wrong.
What it cannot show: which truth real children follow.
"""
import json, sys, warnings
import numpy as np, pandas as pd
from scipy import stats
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.linear_model import LogisticRegression, Ridge

warnings.filterwarnings('ignore')
LOW, HIGH = 0.5, 0.85
logit = lambda p: np.log(np.clip(p, 0.02, 0.98) / (1 - np.clip(p, 0.02, 0.98)))
BL, BH = logit(LOW), logit(HIGH)


class World:
    """truth 'steady': as the platform's own simulator. 'uneven': levels unevenly far apart, children differ in how steeply a level bites,
    and they get better as they play. 'odd': level 4 is easier than level 3, and the same level is harder late in a sitting."""

    def __init__(self, truth, n, rng):
        self.truth, self.n, self.rng = truth, n, rng
        self.age = rng.integers(36, 97, n).astype(float)
        self.skill = rng.normal(0, 1, n) + (self.age - 66) / 24
        self.slope = np.exp(rng.normal(0, 0.35, n)) if truth == 'uneven' else np.ones(n)
        self.hard = {'steady': np.array([-1.8, -0.9, 0.0, 0.9, 1.8]), 'uneven': np.array([-2.6, -2.0, 0.0, 0.5, 2.6]), 'odd': np.array([-1.8, -0.9, 0.6, 0.0, 1.8])}[truth]

    def play(self, level, t):
        today = self.rng.normal(0, 0.5, self.n)
        skill = self.skill + (0.06 * t if self.truth == 'uneven' else 0) - (0.08 * (t % 5) if self.truth == 'odd' else 0)
        p = 1 / (1 + np.exp(-(1.3 * self.slope * (skill + today - self.hard[level - 1]) + 0.4)))
        return np.clip(p + self.rng.normal(0, 0.07, self.n), 0, 1)


def rule(last_level, last_success):
    return np.clip(last_level + np.where(last_success >= HIGH, 1, np.where(last_success < LOW, -1, 0)), 1, 5)


def run(world, rounds, policy, explore, rng):
    """Plays `rounds` Play rounds for every child. Returns the log of the rounds after the first."""
    n = world.n
    level = np.ones(n, dtype=int)
    success = world.play(level, 0)
    hist_sum, hist_n = logit(success), np.ones(n)  # for families that keep a child's whole history: sum of (logit success), and of the levels played
    hist_levels = [level.copy()]; hist_y = [logit(success)]
    log = []
    for t in range(1, rounds):
        ctx = {'last_level': level.copy(), 'last_success': success.copy(), 'rounds_before': np.full(n, min(t, 20)), 'age': world.age, 'levels': hist_levels, 'ys': hist_y}
        ruled = rule(level, success)
        want = policy(ctx, ruled)
        near_low, near_high = np.maximum(ruled - 1, 1), np.minimum(ruled + 1, 5)
        k = near_high - near_low + 1
        chance = rng.random(n) < explore
        picked = near_low + (rng.random(n) * k).astype(int)
        new = np.where(chance, picked, want)
        likely = np.where(new == want, 1 - explore, 0) + explore / k * ((new >= near_low) & (new <= near_high))
        s = world.play(new, t)
        log.append(pd.DataFrame({'child': np.arange(n), 't': t, 'level': new, 'last_level': level, 'last_success': success, 'step': new - level, 'rounds_before': min(t, 20),
                                 'age': world.age, 'rule': ruled, 'likely': likely, 'success': s}))
        level, success = new, s
        hist_levels.append(level.copy()); hist_y.append(logit(success))
    return pd.concat(log, ignore_index=True)


def band(s): return np.where(s < LOW, 'hard', np.where(s < HIGH, 'right', 'easy'))
def near_levels(last): return [np.clip(last + d, 1, 5) for d in (-1, 0, 1)]
INPUTS = ['level', 'last_level', 'last_success', 'step', 'rounds_before', 'age']


def frame(ctx, level):
    return np.column_stack([level, ctx['last_level'], ctx['last_success'], level - ctx['last_level'], ctx['rounds_before'], ctx['age']])


def pick(scores, levels, ruled):
    """The level with the best score; the rule's level wins a tie."""
    best = np.argmax(np.column_stack(scores) + 1e-9 * np.column_stack([l == ruled for l in levels]), axis=1)
    return np.column_stack(levels)[np.arange(len(ruled)), best]


def in_band(mean, sd): return stats.norm.cdf((BH - mean) / sd) - stats.norm.cdf((BL - mean) / sd)


def family_current(log):
    """Three-way logistic regression on hard / right / easy, chance-picked rounds weighted up (capped at 5): what own_data/fit.py does."""
    x = log[INPUTS].to_numpy(float); mu, sd = x.mean(0), x.std(0) + 1e-9
    m = LogisticRegression(max_iter=3000).fit((x - mu) / sd, band(log['success'].to_numpy()), sample_weight=np.minimum(1 / log['likely'].to_numpy(), 5))
    right = list(m.classes_).index('right')
    return lambda ctx, ruled: pick([m.predict_proba((frame(ctx, l) - mu) / sd)[:, right] for l in near_levels(ctx['last_level'])], near_levels(ctx['last_level']), ruled)


def family_boosted(log):
    """The same question with boosted trees in place of the straight-line model."""
    if len(log) < 200: return family_current(log)
    m = HistGradientBoostingClassifier(max_iter=150, learning_rate=0.06, max_leaf_nodes=8, min_samples_leaf=20, random_state=0).fit(
        log[INPUTS].to_numpy(float), band(log['success'].to_numpy()), sample_weight=np.minimum(1 / log['likely'].to_numpy(), 5))
    right = list(m.classes_).index('right')
    return lambda ctx, ruled: pick([m.predict_proba(frame(ctx, l))[:, right] for l in near_levels(ctx['last_level'])], near_levels(ctx['last_level']), ruled)


def family_share(log):
    """Predict the share right itself (not the three bands) from the same inputs with a straight-line model, every level with its own constant;
    then take the level most likely to land between 50% and 85%. No weights: every round counts once."""
    def x_of(level, last_level, last_success, rounds_before, age):
        return np.column_stack([np.eye(5)[level - 1], np.eye(5)[last_level - 1], logit(last_success), rounds_before, age])
    x = x_of(log['level'].to_numpy(), log['last_level'].to_numpy(), log['last_success'].to_numpy(), log['rounds_before'].to_numpy(), log['age'].to_numpy())
    y = logit(log['success'].to_numpy())
    m = Ridge(1.0).fit(x, y); sd = float(np.std(y - m.predict(x)))
    return lambda ctx, ruled: pick([in_band(m.predict(x_of(l, ctx['last_level'], ctx['last_success'], ctx['rounds_before'], ctx['age'])), sd) for l in near_levels(ctx['last_level'])], near_levels(ctx['last_level']), ruled)


def family_ability(log):
    """A child's ability and a level's difficulty on one scale (the idea of Elo and Rasch models, as in Math Garden):
    logit(share right) = ability of the child - difficulty of the level. Difficulties come from all rounds of all children;
    a child's ability from all of that child's rounds so far, pulled towards what is usual for the age while the child has played little."""
    y = logit(log['success'].to_numpy()); lev = log['level'].to_numpy(); child = log['child'].to_numpy()
    d = np.zeros(5)
    for _ in range(20):
        ability = pd.Series(y + d[lev - 1]).groupby(child).transform('mean').to_numpy()
        new = np.array([(ability[lev == k] - y[lev == k]).mean() if (lev == k).any() else np.nan for k in range(1, 6)])
        new = np.where(np.isnan(new), np.interp(np.arange(5), np.flatnonzero(~np.isnan(new)), new[~np.isnan(new)]), new)
        d = new - new[2]
    per_child = pd.DataFrame({'child': child, 'a': y + d[lev - 1], 'age': log['age'].to_numpy()}).groupby('child').agg(a=('a', 'mean'), n=('a', 'size'), v=('a', 'var'), age=('age', 'first'))
    line = np.polyfit(per_child['age'], per_child['a'], 1)
    within = float(np.nanmean(per_child['v']))
    between = max(float(np.var(per_child['a'] - np.polyval(line, per_child['age'])) - within / per_child['n'].mean()), 0.05)
    pull = within / between

    def policy(ctx, ruled):
        levels, ys = np.array(ctx['levels']), np.array(ctx['ys'])  # rounds x children
        total, n = (ys + d[levels - 1]).sum(0), len(ys)
        ability = (total + pull * np.polyval(line, ctx['age'])) / (n + pull)
        sd = np.sqrt(within + within / (n + pull))
        return pick([in_band(ability - d[l - 1], sd) for l in near_levels(ctx['last_level'])], near_levels(ctx['last_level']), ruled)
    return policy


FAMILIES = {'three bands, logistic regression, weighted (current)': family_current, 'three bands, boosted trees, weighted': family_boosted,
            'share right, straight-line model': family_share, 'ability and difficulty on one scale': family_ability}

if __name__ == '__main__':
    out = sys.argv[1]
    rng = np.random.default_rng(20261227)
    rows = []
    for truth in ('steady', 'uneven', 'odd'):
        judge = lambda policy, seed: (lambda w: float((band(run(w, 12, policy, 0.0, np.random.default_rng(seed + 1))['success'].to_numpy()) == 'right').mean()))(World(truth, 4000, np.random.default_rng(seed)))
        base = judge(lambda ctx, ruled: ruled, 99)
        # The best any chooser could do here: knows the truth, tries each nearby level on a copy of the child (an upper mark, not a family)
        for n in (100, 300, 1000, 3000):
            for rep in range(6 if n <= 300 else 4):
                log = run(World(truth, n, rng), 12, lambda ctx, ruled: ruled, 0.1, rng)
                for name, family in FAMILIES.items():
                    rows.append({'truth': truth, 'children': n, 'rep': rep, 'family': name, 'right_with_rule': base, 'right_with_model': judge(family(log), 99)})
            print(truth, n, flush=True)
    r = pd.DataFrame(rows); r['gain_points'] = 100 * (r['right_with_model'] - r['right_with_rule'])
    r.to_csv(out + '/level_chooser_all_runs.csv', index=False)
    t = r.groupby(['truth', 'children', 'family']).agg(rule=('right_with_rule', 'mean'), model=('right_with_model', 'mean'), gain_points=('gain_points', 'mean'), worst_gain=('gain_points', 'min')).round(3).reset_index()
    t.to_csv(out + '/level_chooser_summary.csv', index=False)
    print(t.pivot_table(index=['truth', 'family'], columns='children', values='gain_points').round(1).to_string())
    print(t.pivot_table(index=['truth', 'family'], columns='children', values='worst_gain').round(1).to_string())
    print(t.groupby('truth')['rule'].first())
