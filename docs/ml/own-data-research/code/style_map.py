"""Which summary of a round's numbers is the best 'map'? Rello and others' game test: 192 numbers of one round for each of 3,644 children.

Every method squeezes the numbers into 3. Judged on children it has not seen:
  kept       - how much of the numbers can be rebuilt from the 3 (share of the spread explained)
  age, label - how well a straight-line model on the 3 tells the child's age (share explained) and the dyslexia label (AUROC)
  same_again - is the map the same when it is learned from other children? (two halves of the training children; the largest
               correlations between the two maps on the test children, averaged)
"""
import sys, warnings
import numpy as np, pandas as pd
from sklearn.cross_decomposition import CCA
from sklearn.decomposition import PCA, FactorAnalysis, FastICA
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import r2_score, roc_auc_score
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings('ignore')
d = pd.read_csv(sys.argv[1], sep=';')
cols = [c for c in d.columns if c[:4] in ('Clic', 'Hits', 'Miss', 'Scor', 'Accu')]
X = d[cols].apply(lambda c: pd.to_numeric(c.astype(str).str.replace(',', '.'), errors='coerce')).fillna(0).to_numpy(float)
X = np.sign(X) * np.log1p(np.abs(X))
age = d['Age'].to_numpy(float); label = (d['Dyslexia'].astype(str).str.lower().str.startswith('y')).to_numpy(int)
rng = np.random.default_rng(20261227)
order = rng.permutation(len(d)); test, pool = order[:700], order[700:]

class Auto:
    """A small autoencoder: 192 numbers -> 32 -> 3 -> 32 -> 192."""
    def fit(self, x):
        self.m = MLPRegressor(hidden_layer_sizes=(32, 3, 32), activation='tanh', max_iter=400, early_stopping=True, random_state=0, alpha=1e-3).fit(x, x); return self
    def transform(self, x):
        h = x
        for w, b in list(zip(self.m.coefs_, self.m.intercepts_))[:2]:
            h = np.tanh(h @ w + b)
        return h
    def back(self, x): return self.m.predict(x)

def make(name):
    return {'principal components (current)': lambda: PCA(3), 'factor analysis': lambda: FactorAnalysis(3, random_state=0),
            'independent components': lambda: FastICA(3, random_state=0, max_iter=1000), 'small autoencoder': Auto}[name]()

def rebuilt(m, z, x):
    if isinstance(m, Auto): return m.back(x)
    if isinstance(m, FactorAnalysis): return z @ m.components_ + m.mean_
    return m.inverse_transform(z)

rows = []
for n in (300, 1000, len(pool)):
    for rep in range(1 if n == len(pool) else 6):
        tr = pool if n == len(pool) else rng.choice(pool, n, replace=False)
        sc = StandardScaler().fit(X[tr]); xtr, xte = np.clip(sc.transform(X[tr]), -6, 6), np.clip(sc.transform(X[test]), -6, 6)
        half = rng.permutation(len(tr)); a, b = half[:len(tr) // 2], half[len(tr) // 2:]
        for name in ('principal components (current)', 'factor analysis', 'independent components', 'small autoencoder'):
            m = make(name).fit(xtr); ztr, zte = m.transform(xtr), m.transform(xte)
            kept = 1 - ((xte - rebuilt(m, zte, xte)) ** 2).sum() / ((xte - xtr.mean(0)) ** 2).sum()
            r2 = r2_score(age[test], Ridge(1.0).fit(ztr, age[tr]).predict(zte))
            auc = roc_auc_score(label[test], LogisticRegression(max_iter=2000, class_weight='balanced').fit(ztr, label[tr]).predict_proba(zte)[:, 1])
            za, zb = make(name).fit(xtr[a]).transform(xte), make(name).fit(xtr[b]).transform(xte)
            u, v = CCA(3).fit(za, zb).transform(za, zb)
            same = float(np.mean([abs(np.corrcoef(u[:, i], v[:, i])[0, 1]) for i in range(3)]))
            rows.append({'n': n, 'method': name, 'kept': kept, 'age': r2, 'label': auc, 'same_again': same})
        # What a straight-line model gets from all 192 numbers, as the ceiling for age and label
        rows.append({'n': n, 'method': 'all 192 numbers (ceiling)', 'kept': 1.0, 'age': r2_score(age[test], Ridge(30.0).fit(xtr, age[tr]).predict(xte)),
                     'label': roc_auc_score(label[test], LogisticRegression(max_iter=3000, C=0.05, class_weight='balanced').fit(xtr, label[tr]).predict_proba(xte)[:, 1]), 'same_again': np.nan})
    print('done', n, flush=True)
r = pd.DataFrame(rows); r.to_csv(sys.argv[2] + '/style_map_all_runs.csv', index=False)
t = r.groupby(['n', 'method']).mean(numeric_only=True).round(3).reset_index(); t.to_csv(sys.argv[2] + '/style_map_summary.csv', index=False); print(t.to_string())
