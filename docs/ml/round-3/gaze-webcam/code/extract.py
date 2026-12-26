"""Frames of the two webcam datasets -> face points, eye and face crops, image-network features, and the screen point looked at.

usage: extract.py <webgazer folder> <mpiifacegaze folder> <out folder> <shard> <shards>"""
import json, sys
from pathlib import Path

import av
import cv2
import mediapipe as mp
import numpy as np
import pandas as pd
import torch
import torchvision
from mediapipe.tasks import python as mpp
from mediapipe.tasks.python import vision
from scipy.io import loadmat

HERE = Path(__file__).resolve().parent
R_OUT, R_IN, L_IN, L_OUT = 33, 133, 362, 263  # eye corners in the MediaPipe face model (R = the person's right eye, on the left of the picture)


class Reader:
    def __init__(self):
        opt = vision.FaceLandmarkerOptions(base_options=mpp.BaseOptions(model_asset_path=str(HERE / 'face_landmarker.task')), num_faces=1, output_face_blendshapes=True, output_facial_transformation_matrixes=True)
        self.faces = vision.FaceLandmarker.create_from_options(opt)
        torch.set_num_threads(1)
        self.net = torchvision.models.mobilenet_v3_small(weights='IMAGENET1K_V1').features.eval()
        self.mean, self.sd = torch.tensor([.485, .456, .406]).view(1, 3, 1, 1), torch.tensor([.229, .224, .225]).view(1, 3, 1, 1)

    def eye(self, rgb, a, b, size):
        """Crop around one eye, turned so that its corners lie level. a, b: corner points in pixels, left to right in the picture."""
        c, w = (a + b) / 2, np.linalg.norm(b - a) * 1.7; ang = np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0]))
        M = cv2.getRotationMatrix2D((float(c[0]), float(c[1])), float(ang), size[0] / max(w, 1)); M[:, 2] += (size[0] / 2 - c[0], size[1] / 2 - c[1])
        return cv2.warpAffine(rgb, M, size, flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)

    def embed(self, crops):
        x = torch.tensor(np.stack(crops)).permute(0, 3, 1, 2).float() / 255
        with torch.no_grad():
            return self.net((x - self.mean) / self.sd).mean((2, 3)).numpy().astype(np.float16)

    def __call__(self, bgr):
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB); h, w = rgb.shape[:2]
        r = self.faces.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
        if not r.face_landmarks:
            return None
        pts = np.array([(p.x, p.y, p.z) for p in r.face_landmarks[0]], dtype=np.float32); px = pts[:, :2] * (w, h)
        right, left = self.eye(rgb, px[R_OUT], px[R_IN], (128, 64)), self.eye(rgb, px[L_IN], px[L_OUT], (128, 64))
        lo, hi = px.min(0), px.max(0); c, s = (lo + hi) / 2, (hi - lo).max() * 1.15
        M = np.array([[160 / s, 0, 80 - c[0] * 160 / s], [0, 160 / s, 80 - c[1] * 160 / s]]); face = cv2.warpAffine(rgb, M, (160, 160), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)
        e = self.embed([face]); e2 = self.embed([right, left])
        grey = lambda im: cv2.resize(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (64, 32), interpolation=cv2.INTER_AREA)
        return dict(points=pts.astype(np.float16), shapes=np.array([b.score for b in r.face_blendshapes[0]], dtype=np.float16), pose=np.array(r.facial_transformation_matrixes[0], dtype=np.float32).ravel(),
                    right=grey(right), left=grey(left), face=cv2.resize(face, (64, 64), interpolation=cv2.INTER_AREA), net=np.concatenate([e[0], e2[0], e2[1]]), size=np.array([w, h], dtype=np.float32))


def webgazer(folder):
    """Yields (person, info, list of (video, [(time in s, test, dot, x cm, y cm)]))."""
    root = next(Path(folder).glob('WebGazer*')); who = pd.read_csv(root / 'participant_characteristics.csv', encoding='latin-1').set_index('Participant ID')
    for p in sorted(x for x in root.iterdir() if x.is_dir()):
        logs, tsv = list(p.glob('*.json')), p / 'final_dot_test_locations.tsv'
        first, final = list(p.glob('*-study-dot_test.webm')), list(p.glob('*-study-dot_test_final.webm'))
        if not logs or p.name not in who.index or not (first or final):
            continue
        c = who.loc[p.name]; cm = float(c['Screen Width (cm)']) / float(c['Display Width (pixels)']); W = float(c['Display Width (pixels)'])
        ev = json.load(open(logs[0])); out = []
        geo = next((e for e in ev if e.get('windowInnerWidth') and '/study/dot_test' in e.get('sessionId', '')), None) or next(e for e in ev if e.get('windowInnerWidth'))
        iw, ih = float(geo['windowInnerWidth']), float(geo['windowInnerHeight']); ox, oy = float(geo['screenX']) - float(geo['clientX']), float(geo['screenY']) - float(geo['clientY'])
        to_cm = lambda x, y, ox=ox, oy=oy, W=W, cm=cm: ((ox + x - W / 2) * cm, (oy + y) * cm)  # the values are bound here, because the caller keeps this function after the loop has moved on
        grid = [(x, y) for y in (40, ih / 2, ih - 40) for x in (40, iw / 2, iw - 40)]
        nearest = lambda x, y: min(range(9), key=lambda k: (grid[k][0] - x) ** 2 + (grid[k][1] - y) ** 2)
        if first:
            s = [e for e in ev if e.get('sessionId', '').endswith('/study/dot_test')]; start = next((e['epoch'] for e in s if e.get('type') == 'recording start'), None)
            want = []
            for e in s:
                if e.get('type') == 'mouseclick' and start:
                    k = nearest(float(e['clientX']), float(e['clientY']))
                    if np.hypot(grid[k][0] - float(e['clientX']), grid[k][1] - float(e['clientY'])) <= 80:
                        want.append(((e['epoch'] - start) / 1000, k))
            out.append((first[0], 'first', want, grid, to_cm))
        if final and tsv.exists():
            s = [e for e in ev if e.get('sessionId', '').endswith('/study/dot_test_final')]; start = next((e['epoch'] for e in s if e.get('type') == 'recording start'), None)
            t = pd.read_csv(tsv, sep='\t'); t['run'] = ((t.Dot_X != t.Dot_X.shift()) | (t.Dot_Y != t.Dot_Y.shift())).cumsum(); want = []
            for _, g in t.groupby('run'):
                if start and len(g) > 30:
                    want.append(((g.Epoch.min() - start) / 1000, (g.Epoch.max() - start) / 1000, nearest(float(g.Dot_X.iloc[0]), float(g.Dot_Y.iloc[0]))))
            out.append((final[0], 'final', want, grid, to_cm))
        info = dict(person='wg_' + p.name, data='webgazer', screen_w=float(c['Screen Width (cm)']), screen_h=float(c['Screen Height (cm)']), distance=float(c['Distance From Screen (cm)']) if str(c['Distance From Screen (cm)']).replace('.', '').isdigit() else np.nan,
                    setting=str(c['Setting']), vision=str(c['Self-Reported Vision']), window=to_cm(0, 0) + to_cm(iw, ih), dots=[to_cm(*g) for g in grid])
        yield info, out


def run(wg, mpii, out, shard, shards):
    read, rows, arrays, lost = Reader(), [], [], []
    jobs = list(webgazer(wg))
    for k, (info, videos) in enumerate(jobs):
        if k % shards != shard:
            continue
        for video, test, want, grid, to_cm in videos:
            box = av.open(str(video)); n = 0
            for i, f in enumerate(box.decode(box.streams.video[0])):
                t = f.time
                if test == 'first':
                    hit = [(c, k_) for c, k_ in want if c - .5 <= t <= c]
                    dot, look = (hit[0][1], want.index(hit[0])) if hit else (None, None)
                else:
                    hit = [(a, b, k_) for a, b, k_ in want if a + .7 <= t <= b - .1]
                    dot, look = (hit[0][2], want.index(hit[0])) if hit else (None, None)
                if dot is None or i % 2:
                    continue
                r = read(f.to_ndarray(format='bgr24')); x, y = to_cm(*grid[dot])
                if not r:
                    lost.append((info['person'], test))
                else:
                    arrays.append(r)
                    rows.append({**info, 'test': test, 'dot': dot, 'look': look, 'time': t, 'x_cm': x, 'y_cm': y}); n += 1
            print(info['person'], test, n, flush=True)
    for k, p in enumerate(sorted(x for x in Path(mpii).glob('p??') if x.is_dir())):
        if k % shards != shard:
            continue
        s = loadmat(p / 'Calibration' / 'screenSize.mat'); wp, hp, wm, hm = (float(s[n].ravel()[0]) for n in ('width_pixel', 'height_pixel', 'width_mm', 'height_mm'))
        info = dict(person='mp_' + p.name, data='mpiifacegaze', screen_w=wm / 10, screen_h=hm / 10, setting='Laptop', vision=''); n = 0
        for line in open(p / f'{p.name}.txt'):
            v = line.split(); im = cv2.imread(str(p / v[0])); r = read(im) if im is not None else None
            if not r:
                lost.append((info['person'], 'photo')); continue
            fc, gt = np.array(v[21:24], dtype=float), np.array(v[24:27], dtype=float)
            arrays.append(r); n += 1
            rows.append({**info, 'distance': float(np.linalg.norm(fc)) / 10, 'test': 'photo', 'dot': -1, 'look': n, 'time': float(v[0][3:5]), 'x_cm': (float(v[1]) - wp / 2) * wm / wp / 10, 'y_cm': float(v[2]) * hm / hp / 10,
                         'gx': gt[0] / 10, 'gy': gt[1] / 10, 'gz': gt[2] / 10, 'fx': fc[0] / 10, 'fy': fc[1] / 10, 'fz': fc[2] / 10})
        print(info['person'], n, flush=True)
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_pickle(out / f'rows_{shard}.pkl'); np.savez(out / f'arrays_{shard}.npz', **{k: np.stack([a[k] for a in arrays]) for k in arrays[0]})
    pd.DataFrame(lost, columns=['person', 'test']).to_csv(out / f'lost_{shard}.csv', index=False); print('done', len(rows), len(lost), flush=True)


if __name__ == '__main__':
    run(sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]))
