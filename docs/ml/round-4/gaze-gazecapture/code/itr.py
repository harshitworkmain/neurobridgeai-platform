"""Runs the published iTracker model (Krafka et al., CVPR 2016; github.com/CSAILVision/GazeCapture, pytorch/checkpoint.pth.tar) on the GazeCapture people for
choosing and for the test, and on the WebGazer dot-test pictures. Research use only: neither the model nor its outputs per picture leave this machine.

usage: itr.py <copy folder> <store folder> <run folder> <webgazer folder> <shard> <shards> [gc|wg]"""
import importlib.util, json, sys
from pathlib import Path

import av
import cv2
import mediapipe as mp
import numpy as np
import pandas as pd
import torch
from mediapipe.tasks import python as mpp
from mediapipe.tasks.python import vision
from scipy.io import loadmat

HERE = Path(__file__).resolve().parent; IT = HERE.parent / 'itracker'
sys.path.insert(0, str(HERE)); sys.path.insert(0, '/tmp/w/r3/gz')
from gc_extract import frames_of


def model():
    spec = importlib.util.spec_from_file_location('itm', IT / 'pytorch_ITrackerModel.py'); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); net = m.ITrackerModel()
    state = torch.load(IT / 'pytorch_checkpoint.pth.tar', map_location='cpu', weights_only=False)['state_dict']; net.load_state_dict({k.replace('module.', ''): v for k, v in state.items()}); net.eval()
    means = [torch.from_numpy(loadmat(IT / f'pytorch_mean_{n}_224.mat')['image_mean'].astype(np.float32) / 255).permute(2, 0, 1) for n in ('face', 'left', 'right')]
    return net, means


def crop(img, box):
    """As cropImage of the authors' prepareDataset.py: outside the picture is black."""
    x, y, w, h = (int(v) for v in box); res = np.zeros((max(h, 1), max(w, 1), 3), img.dtype); x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, img.shape[1]), min(y + h, img.shape[0])
    if x1 > x0 and y1 > y0:
        res[y0 - y:y1 - y, x0 - x:x1 - x] = img[y0:y1, x0:x1]
    return res


def grid(p):
    """As makeGrid of the authors' ITrackerData.py."""
    g = np.zeros(625, np.float32); iy, ix = np.arange(625) // 25, np.arange(625) % 25; g[(ix >= p[0]) & (ix < p[0] + p[2]) & (iy >= p[1]) & (iy < p[1] + p[3])] = 1; return g


def grid_of(face, w, h):
    """As faceGridFromFaceRect.m of the authors, on a square of the picture's longer side with the picture in its middle (this reproduces the stored grids)."""
    side = max(w, h); ox, oy = (side - w) / 2, (side - h) / 2; r = lambda v: int(np.floor(v + .5))
    return [r((face[0] + ox) * 25 / side) + 1, r((face[1] + oy) * 25 / side) + 1, r(face[2] * 25 / side), r(face[3] * 25 / side)]


class Runner:
    def __init__(self):
        self.net, self.means = model(); torch.set_num_threads(1); self.batch, self.keys, self.out = [], [], {}

    def add(self, key, face, left, right, g):
        t = lambda im, m: torch.from_numpy(cv2.resize(im, (224, 224), interpolation=cv2.INTER_LINEAR)).permute(2, 0, 1).float() / 255 - m
        self.batch.append((t(face, self.means[0]), t(left, self.means[1]), t(right, self.means[2]), torch.from_numpy(grid(g)))); self.keys.append(key)
        if len(self.batch) >= 64:
            self.flush()

    def flush(self):
        if not self.batch:
            return
        f, l, r, g = (torch.stack(x) for x in zip(*self.batch)); n = self.net
        with torch.no_grad():
            e = n.eyesFC(torch.cat((n.eyeModel(l), n.eyeModel(r)), 1)); x = torch.cat((e, n.faceModel(f), n.gridModel(g)), 1); feat = n.fc[1](n.fc[0](x)); p = n.fc[2](feat)
        for k, pp, ff in zip(self.keys, p.numpy(), feat.numpy()):
            self.out[k] = (pp[0], -pp[1], ff)  # the authors' y points up; ours points down the screen
        self.batch, self.keys = [], []


def run_gc(copy, F, R, shard, shards):
    G = F[F.part.isin(['gc_choose', 'gc_locked_test'])]; people = sorted(G.person.unique())[shard::shards]
    for n, p in enumerate(people):
        s = p[3:]; m = lambda k: json.load(open(copy / 'meta' / 'meta' / s / f'{k}.json')); fr, box, scr, fg, le, re = m('frames'), m('appleFace'), m('screen'), m('faceGrid'), m('appleLeftEye'), m('appleRightEye'); at = {int(f[:5]): i for i, f in enumerate(fr)}
        pics = frames_of(copy / 'people' / f'{s}.pkl')
        for j, k in zip(G.index[G.person == p], G.frame[G.person == p].astype(int)):
            i = at[k]; o = scr['Orientation'][i]; w, h = (480, 640) if o in (1, 2) else (640, 480); dec = lambda b: cv2.cvtColor(cv2.imdecode(np.frombuffer(b, np.uint8), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)
            whole = cv2.resize(dec(pics[k]['face']), (w, h), interpolation=cv2.INTER_CUBIC); fb = np.array([box[c][i] for c in 'XYWH']).astype(int) + [-1, -1, 1, 1]
            R.add(j, crop(whole, fb), dec(pics[k]['left']), dec(pics[k]['right']), [fg[c][i] for c in 'XYWH'])
        if n % 10 == 0:
            print('gc', shard, n, len(people), flush=True)
    R.flush()


def run_wg(wg, F, R, shard, shards, rule):
    """WebGazer pictures: the face and eye boxes are placed from MediaPipe's face points by the rule fitted on GazeCapture (apple_boxes.json), as the authors' boxes came from Apple's detector."""
    from extract import webgazer
    faces = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=mpp.BaseOptions(model_asset_path=str(HERE / 'face_landmarker.task')), num_faces=1))
    want = F[F.data == 'webgazer']; key = {(r.person, r.test, round(r.time, 4)): i for i, r in zip(want.index, want.itertuples())}; lost = 0
    for n, (info, videos) in enumerate(webgazer(wg)):
        if n % shards != shard:
            continue
        for video, test, spans, grid_, to_cm in videos:
            vid = av.open(str(video))
            for i, f in enumerate(vid.decode(vid.streams.video[0])):
                k = (info['person'], test, round(f.time, 4))
                if i % 2 or k not in key:
                    continue
                rgb = f.to_ndarray(format='rgb24'); h, w = rgb.shape[:2]; r = faces.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
                if not r.face_landmarks:
                    lost += 1; continue
                px = np.array([(q.x * w, q.y * h) for q in r.face_landmarks[0]]); fb, lb, rb = boxes(px, rule)
                R.add(key[k], crop(rgb, fb), crop(rgb, lb), crop(rgb, rb), grid_of(fb, w, h))
        print('wg', shard, info['person'], len(R.out), lost, flush=True)
    R.flush()


def boxes(px, rule):
    """Face box and the two eye boxes (x, y, w, h) in Apple's style from MediaPipe face points in pixels."""
    lo, hi = px.min(0), px.max(0); c, s = (lo + hi) / 2, (hi - lo).max(); W = rule['face_size'] * s; fc = c + np.array(rule['face_centre']) * s; face = [fc[0] - W / 2, fc[1] - W / 2, W, W]; e = rule['eye_size'] * W
    out = [np.round(face).astype(int)]
    for name, a, b in (('left', 362, 263), ('right', 33, 133)):
        m = (px[a] + px[b]) / 2 + np.array(rule[f'{name}_centre']) * W; out.append(np.round([m[0] - e / 2, m[1] - e / 2, e, e]).astype(int))
    return out


if __name__ == '__main__':
    copy, data, run, wg, shard, shards = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4], int(sys.argv[5]), int(sys.argv[6]); what = sys.argv[7] if len(sys.argv) > 7 else 'both'
    F = pd.read_pickle(data / 'frames.pkl'); R = Runner()
    if what in ('gc', 'both'):
        run_gc(copy, F, R, shard, shards)
    if what in ('wg', 'both'):
        run_wg(wg, F, R, shard, shards, json.load(open(run / 'apple_boxes.json')))
    idx = np.array(sorted(R.out)); np.savez(run / f'itracker_{what}_{shard}.npz', rows=idx, point=np.array([R.out[i][:2] for i in idx], dtype=np.float32), feat=np.stack([R.out[i][2] for i in idx]).astype(np.float32)); print('done', shard, len(idx), flush=True)
