"""Networks of the round-4 gaze tournament. GazeNet is the round-3 network with a width setting; Deep trains it, also starting from another fit."""
import copy

import numpy as np
import torch
from torch import nn


def block(a, b, k=3, s=1, pool=True):
    return [nn.Conv2d(a, b, k, s, k // 2), nn.BatchNorm2d(b), nn.ReLU()] + ([nn.MaxPool2d(2)] if pool else [])


class GazeNet(nn.Module):
    """Both eyes go through the same network (the second eye mirrored); the head numbers, and for the three-stream version the face, join before the last layers. width 1 is the round-3 network."""

    def __init__(self, n_head, face=False, width=1):
        super().__init__(); c = 8 * width
        self.eye = nn.Sequential(*block(1, c, 5, 2, False), *block(c, 2 * c), *block(2 * c, 4 * c), *block(4 * c, 4 * c, pool=False), nn.Flatten(), nn.Linear(4 * c * 4 * 8, 64 * width), nn.ReLU())
        self.face = nn.Sequential(*block(3, c, 5, 2), *block(c, 2 * c), *block(2 * c, 4 * c), nn.Flatten(), nn.Linear(4 * c * 4 * 4, 64 * width), nn.ReLU()) if face else None
        self.head = nn.Sequential(nn.Linear(n_head, 32), nn.ReLU())
        self.out = nn.Sequential(nn.Linear(128 * width + 32 + (64 * width if face else 0), 96 * width), nn.ReLU(), nn.Dropout(.3), nn.Linear(96 * width, 2))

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
    """Trains GazeNet. store: dict with 'right', 'left', 'face' (uint8 pictures) and 'head' (measures); rows are picked by index.

    stats_rows: rows whose head numbers set the clipping range and the scaling (inputs only, no targets). start: another Deep to start from; its scaling is kept."""

    def __init__(self, face=False, width=1, epochs=8, seed=2026, batch=256, lr=4e-3, threads=1, log=None):
        self.face, self.width, self.epochs, self.seed, self.batch, self.lr, self.threads, self.log = face, width, epochs, seed, batch, lr, threads, log

    def _inputs(self, store, idx):
        idx = np.asarray(idx); h = (np.clip(store['head'][idx], self.low, self.high) - self.mean) / self.scale
        return crops(store['right'][idx]), crops(store['left'][idx]), (crops(store['face'][idx]) if self.face else None), torch.from_numpy(h.astype(np.float32))

    def fit(self, store, idx, target, stats_rows=None, start=None):
        torch.manual_seed(self.seed); torch.set_num_threads(self.threads); rng = np.random.default_rng(self.seed); idx = np.asarray(idx)
        if start is not None:
            self.low, self.high, self.mean, self.scale, self.centre = start.low, start.high, start.mean, start.scale, start.centre; self.net = copy.deepcopy(start.net)
        else:
            H = store['head'][np.sort(idx if stats_rows is None else stats_rows)]; self.low, self.high = np.percentile(H, [.5, 99.5], axis=0); H = np.clip(H, self.low, self.high); self.mean, self.scale = H.mean(0), H.std(0) + 1e-6
            self.centre = target.mean(0); self.net = GazeNet(len(self.mean), self.face, self.width)
        y = torch.from_numpy(((target - self.centre) / 10).astype(np.float32))
        opt = torch.optim.AdamW(self.net.parameters(), self.lr / 2, weight_decay=1e-4); per = int(np.ceil(len(idx) / self.batch)); steps = self.epochs * per
        plan = torch.optim.lr_scheduler.OneCycleLR(opt, self.lr, total_steps=steps, pct_start=.15 if start is not None else .3); loss = nn.SmoothL1Loss(); self.net.train()
        for e in range(self.epochs):
            order = rng.permutation(len(idx)); total = 0.
            for k in range(0, len(order), self.batch):
                pick = np.sort(order[k:k + self.batch]); a, b, f, h = self._inputs(store, idx[pick])
                dx, dy = rng.integers(-2, 3, 2); a, b = torch.roll(a, (int(dy), int(dx)), (2, 3)), torch.roll(b, (int(dy), int(dx)), (2, 3))  # small shifts, as the eye corners are never found exactly
                opt.zero_grad(); l = loss(self.net(a, b, f, h), y[pick]); l.backward(); opt.step(); plan.step(); total += float(l)
            if self.log:
                self.log(f'pass {e + 1} of {self.epochs}, training loss {total / per:.4f}')
        self.net.eval(); return self

    def predict(self, store, idx):
        torch.set_num_threads(self.threads); out = []; idx = np.asarray(idx)
        with torch.no_grad():
            for k in range(0, len(idx), 1024):
                out.append(self.net(*self._inputs(store, idx[k:k + 1024])).numpy() * 10 + self.centre)
        return np.concatenate(out) if out else np.zeros((0, 2))
