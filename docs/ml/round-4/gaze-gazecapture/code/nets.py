"""Parts shared by the gaze tournament: a clipping step for the measures and the two small image networks."""
import numpy as np
import torch
from sklearn.base import BaseEstimator, TransformerMixin
from torch import nn


class Clip(BaseEstimator, TransformerMixin):
    """Limits every measure to the range seen in almost all training frames, so that one bad face detection cannot throw a model off."""

    def fit(self, X, y=None):
        self.low_, self.high_ = np.percentile(X, [.5, 99.5], axis=0); return self

    def transform(self, X):
        return np.clip(X, self.low_, self.high_)


def block(a, b, k=3, s=1, pool=True):
    return [nn.Conv2d(a, b, k, s, k // 2), nn.BatchNorm2d(b), nn.ReLU()] + ([nn.MaxPool2d(2)] if pool else [])


class GazeNet(nn.Module):
    """Both eyes go through the same small network (the second eye mirrored); the head measures, and for the three-stream version the face, are added before the last layers."""

    def __init__(self, n_head, face=False):
        super().__init__()
        self.eye = nn.Sequential(*block(1, 8, 5, 2, False), *block(8, 16), *block(16, 32), *block(32, 32, pool=False), nn.Flatten(), nn.Linear(32 * 4 * 8, 64), nn.ReLU())
        self.face = nn.Sequential(*block(3, 8, 5, 2), *block(8, 16), *block(16, 32), nn.Flatten(), nn.Linear(32 * 4 * 4, 64), nn.ReLU()) if face else None
        self.head = nn.Sequential(nn.Linear(n_head, 32), nn.ReLU())
        self.out = nn.Sequential(nn.Linear(160 + (64 if face else 0), 96), nn.ReLU(), nn.Dropout(.3), nn.Linear(96, 2))

    def forward(self, a, b, face, head):
        parts = [self.eye(a), self.eye(torch.flip(b, dims=[3])), self.head(head)] + ([self.face(face)] if self.face is not None else [])
        return self.out(torch.cat(parts, 1))


def crops(x):
    """uint8 n x h x w (or n x h x w x 3) -> float, each picture with mean 0 and spread 1."""
    x = torch.from_numpy(np.ascontiguousarray(x)).float()
    x = x.unsqueeze(1) if x.dim() == 3 else x.permute(0, 3, 1, 2)
    m, s = x.mean(dim=(1, 2, 3), keepdim=True), x.std(dim=(1, 2, 3), keepdim=True)
    return (x - m) / (s + 1e-3)


class Deep:
    """Trains GazeNet. store: dict with 'right', 'left', 'face' (uint8 pictures) and 'head' (measures); rows are picked by index."""

    def __init__(self, face=False, epochs=10, seed=2026, batch=128):
        self.face, self.epochs, self.seed, self.batch = face, epochs, seed, batch

    def _inputs(self, store, idx):
        idx = np.asarray(idx); h = (np.clip(store['head'][idx], self.low, self.high) - self.mean) / self.scale
        return crops(store['right'][idx]), crops(store['left'][idx]), (crops(store['face'][idx]) if self.face else None), torch.from_numpy(h.astype(np.float32))

    def fit(self, store, idx, target):
        torch.manual_seed(self.seed); torch.set_num_threads(1); rng = np.random.default_rng(self.seed); idx = np.asarray(idx); H = store['head'][idx]
        self.low, self.high = np.percentile(H, [.5, 99.5], axis=0); H = np.clip(H, self.low, self.high); self.mean, self.scale = H.mean(0), H.std(0) + 1e-6
        self.centre = target.mean(0); y = torch.from_numpy(((target - self.centre) / 10).astype(np.float32))
        self.net = GazeNet(H.shape[1], self.face); opt = torch.optim.AdamW(self.net.parameters(), 2e-3, weight_decay=1e-4); steps = self.epochs * int(np.ceil(len(idx) / self.batch))
        plan = torch.optim.lr_scheduler.OneCycleLR(opt, 4e-3, total_steps=steps); loss = nn.SmoothL1Loss(); self.net.train()
        for _ in range(self.epochs):
            order = rng.permutation(len(idx))
            for k in range(0, len(order), self.batch):
                pick = np.sort(order[k:k + self.batch]); a, b, f, h = self._inputs(store, idx[pick])
                dx, dy = rng.integers(-2, 3, 2); a, b = torch.roll(a, (int(dy), int(dx)), (2, 3)), torch.roll(b, (int(dy), int(dx)), (2, 3))  # small shifts, as the eye corners are never found exactly
                opt.zero_grad(); loss(self.net(a, b, f, h), y[pick]).backward(); opt.step(); plan.step()
        self.net.eval(); return self

    def predict(self, store, idx):
        torch.set_num_threads(1); out = []
        with torch.no_grad():
            for k in range(0, len(idx), 512):
                out.append(self.net(*self._inputs(store, idx[k:k + 512])).numpy() * 10 + self.centre)
        return np.concatenate(out)
