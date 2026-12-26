"""Attention, second round (paper only): can a short EEG recording tell children with ADHD from children without?"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.base import BaseEstimator, ClassifierMixin, TransformerMixin
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from torch import nn

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tab import SEED, draws, scores, tournament

HERE = Path(__file__).resolve().parent


class Columns(BaseEstimator, TransformerMixin):
    """Keeps the columns whose names start with a prefix."""

    def __init__(self, prefix='b_'):
        self.prefix = prefix

    def fit(self, X, y=None):
        return self

    def transform(self, X):
        return X[[c for c in X.columns if c.startswith(self.prefix)]].to_numpy()


class ConvGru(nn.Module):
    """Convolutions in time, then a GRU over what they find."""

    def __init__(self):
        super().__init__()
        layer = lambda a, b: [nn.Conv1d(a, b, 7, padding=3), nn.BatchNorm1d(b), nn.ELU(), nn.MaxPool1d(4), nn.Dropout(.3)]
        self.conv, self.gru, self.out = nn.Sequential(*layer(19, 32), *layer(32, 48)), nn.GRU(48, 32, batch_first=True, bidirectional=True), nn.Sequential(nn.Dropout(.4), nn.Linear(64, 1))

    def forward(self, x):
        return self.out(self.gru(self.conv(x).transpose(1, 2))[0].mean(1))


class WindowNet(BaseEstimator, ClassifierMixin):
    """A network that reads 4-second windows of raw EEG. A child's answer is the average over the child's windows."""

    def __init__(self, kind='eegnet', epochs=12, members=2, seed=SEED, folder=str(HERE)):
        self.kind, self.epochs, self.members, self.seed, self.folder = kind, epochs, members, seed, folder

    def _data(self, X):
        if not hasattr(WindowNet, 'cache'):
            WindowNet.cache = (np.load(Path(self.folder) / 'windows.npy', mmap_mode='r'), np.load(Path(self.folder) / 'owner.npy'))
        w, owner = WindowNet.cache; rows = np.flatnonzero(np.isin(owner, X['child_index'].to_numpy()))
        return torch.tensor(np.asarray(w[rows], dtype=np.float32)), owner[rows]

    def _net(self):
        if self.kind == 'eegnet':  # EEGNet (Lawhern and others, 2018): filters in time, then across the scalp, then a summary
            return nn.Sequential(nn.Unflatten(1, (1, 19)), nn.Conv2d(1, 8, (1, 64), padding=(0, 32), bias=False), nn.BatchNorm2d(8), nn.Conv2d(8, 16, (19, 1), groups=8, bias=False), nn.BatchNorm2d(16), nn.ELU(),
                                 nn.AvgPool2d((1, 4)), nn.Dropout(.4), nn.Conv2d(16, 16, (1, 16), padding=(0, 8), groups=16, bias=False), nn.Conv2d(16, 16, 1, bias=False), nn.BatchNorm2d(16), nn.ELU(),
                                 nn.AvgPool2d((1, 8)), nn.Dropout(.4), nn.Flatten(), nn.LazyLinear(1))
        return ConvGru()

    def fit(self, X, y):
        torch.set_num_threads(1)
        x, owner = self._data(X); label = dict(zip(X['child_index'].to_numpy(), np.asarray(y))); t = torch.tensor([label[o] for o in owner], dtype=torch.float32)
        self.nets_, self.classes_ = [], np.array([0, 1])
        for k in range(self.members):
            torch.manual_seed(self.seed * 10 + k)
            net = self._net(); net(x[:2]); steps = self.epochs * (len(x) // 64)
            opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=.05); plan = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=steps + 1)
            net.train()
            for _ in range(self.epochs):
                for i in torch.randperm(len(x)).split(64)[:len(x) // 64]:
                    opt.zero_grad(); nn.functional.binary_cross_entropy_with_logits(net(x[i])[:, 0], t[i]).backward(); opt.step(); plan.step()
            self.nets_.append(net.eval())
        return self

    def predict_proba(self, X):
        x, owner = self._data(X)
        with torch.no_grad():
            p = np.mean([np.concatenate([torch.sigmoid(n(x[i:i + 512])[:, 0]).numpy() for i in range(0, len(x), 512)]) for n in self.nets_], 0)
        p = pd.Series(p).groupby(owner).mean().reindex(X['child_index'].to_numpy()).to_numpy()
        return np.c_[1 - p, p]


inner = lambda: StratifiedKFold(4, shuffle=True, random_state=SEED)
tune = lambda model, grid: GridSearchCV(model, grid, scoring='neg_log_loss', cv=inner())
MODELS = {
    'Logistic regression': tune(make_pipeline(Columns('b_'), StandardScaler(), LogisticRegression(max_iter=3000)), {'logisticregression__C': [.001, .003, .01, .03, .1]}),
    'Support vector machine': tune(make_pipeline(Columns('b_'), StandardScaler(), SVC(probability=True, random_state=SEED)), {'svc__C': [.3, 1, 3], 'svc__gamma': [.0003, .001, .003]}),
    'Random forest': make_pipeline(Columns('b_'), RandomForestClassifier(500, min_samples_leaf=2, random_state=SEED)),
    'Gradient boosting': make_pipeline(Columns('b_'), tune(HistGradientBoostingClassifier(learning_rate=.05, l2_regularization=1, random_state=SEED), {'max_iter': [50, 150], 'max_leaf_nodes': [4, 8]})),
    'Channel links (logistic regression)': tune(make_pipeline(Columns('t_'), StandardScaler(), LogisticRegression(max_iter=3000)), {'logisticregression__C': [.001, .003, .01, .03, .1]}),
    'EEGNet (CNN on raw EEG)': WindowNet('eegnet', members=1),
    'CNN with GRU on raw EEG': WindowNet('convgru'),
}
FLOOR = {'Recording length only': (make_pipeline(Columns('seconds'), StandardScaler(), LogisticRegression()), ['seconds'])}


def checks(s):
    X, y, dev, w, out = s['X'], s['y'], s['dev'], s['winner'], {}
    p, c = s['P'][w], s['C'][w]; sec = X.seconds[dev].to_numpy(); mid = np.median(sec)
    for n, m in {'Shorter recordings (under the median length)': sec < mid, 'Longer recordings': sec >= mid}.items():
        if 0 < y[dev][m].sum() < m.sum():
            out[n] = scores(y[dev][m], p[:, m], c[:, m], draws(m.sum()))
    return out


if __name__ == '__main__':
    d = pd.read_pickle(HERE / 'children.pkl').set_index('child'); y = d.adhd.to_numpy()
    X = d[[c for c in d.columns if c.startswith(('b_', 't_'))] + ['seconds', 'child_index']]
    _, locked = train_test_split(np.arange(len(d)), test_size=30, stratify=y, random_state=SEED)
    part = pd.Series('development', index=d.index); part.iloc[locked] = 'locked_test'
    print(part.value_counts().to_dict(), {p: int(y[(part == p).to_numpy()].sum()) for p in part.unique()}, X.shape, flush=True)
    tournament(HERE, X, y, part, MODELS, FLOOR, repeats=3, shuffles=19, jobs=int(sys.argv[1]) if len(sys.argv) > 1 else 4, extra=checks)
