"""Small neural networks used in the second round, wrapped so that scikit-learn can cross-validate them."""
import numpy as np
import torch
from sklearn.base import BaseEstimator, ClassifierMixin
from torch import nn


class QuestionNet(nn.Module):
    def __init__(self, questions, extra, per, width, layers):
        super().__init__()
        self.questions, self.extra, self.per = questions, extra, per
        self.q, self.p, self.where = nn.Linear(per, width), nn.Linear(extra, width), nn.Parameter(torch.zeros(questions + 1, width))
        self.body = nn.TransformerEncoder(nn.TransformerEncoderLayer(width, 4, 2 * width, .2, batch_first=True, norm_first=True), layers, enable_nested_tensor=False)
        self.out = nn.Sequential(nn.LayerNorm(width), nn.Dropout(.2), nn.Linear(width, 1))

    def forward(self, x):
        t = torch.cat([self.p(x[:, :self.extra])[:, None], self.q(x[:, self.extra:].reshape(len(x), self.questions, self.per))], 1) + self.where
        return self.out(self.body(t)[:, 0])[:, 0]


class QuestionTransformer(BaseEstimator, ClassifierMixin):
    """Reads a test as a row of questions. Each question (a few measures) is one token; the person's details are an extra token.

    X: columns ordered as `extra` person columns, then `per` measures for each of the questions."""

    def __init__(self, extra=4, per=6, width=32, layers=2, epochs=20, members=2, batch=128, seed=2026):
        self.extra, self.per, self.width, self.layers, self.epochs, self.members, self.batch, self.seed = extra, per, width, layers, epochs, members, batch, seed

    def _net(self, questions):
        return QuestionNet(questions, self.extra, self.per, self.width, self.layers)

    def _x(self, X):
        x = np.nan_to_num((np.asarray(X, dtype=np.float32) - self.mean_) / self.sd_)
        return torch.tensor(np.clip(x, -6, 6))

    def fit(self, X, y):
        torch.set_num_threads(1)
        X = np.asarray(X, dtype=np.float32)
        self.mean_, self.sd_ = np.nanmean(X, 0), np.nanstd(X, 0) + 1e-6
        x, t = self._x(X), torch.tensor(np.asarray(y), dtype=torch.float32)
        weight, self.nets_, self.classes_ = (1 - t.mean()) / t.mean(), [], np.array([0, 1])
        for k in range(self.members):
            torch.manual_seed(self.seed * 10 + k)
            net = self._net((X.shape[1] - self.extra) // self.per); steps = self.epochs * (len(x) // self.batch)
            opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=.05); plan = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=steps + 1)
            net.train()
            for _ in range(self.epochs):
                for i in torch.randperm(len(x)).split(self.batch)[:len(x) // self.batch]:
                    opt.zero_grad(); nn.functional.binary_cross_entropy_with_logits(net(x[i]), t[i], pos_weight=weight).backward(); opt.step(); plan.step()
            self.nets_.append(net.eval())
        return self

    def predict_proba(self, X):
        with torch.no_grad():
            p = np.mean([torch.sigmoid(n(self._x(X))).numpy() for n in self.nets_], 0)
        return np.c_[1 - p, p]
