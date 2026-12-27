"""GazeCapture copy -> the inputs the app makes from a camera picture.

The copy stores each camera picture squeezed to 224 x 224 and the two eye boxes at full sharpness. The picture is stretched back to its size
(480 x 640 upright, 640 x 480 sideways), the eye boxes are put back at their place, and the same steps as for the webcam data follow: MediaPipe face points, two eye pictures of 64 x 32 cut by the eye corners, a 64 x 64 face picture, and the eye and head measures.

usage: gc_extract.py <copy folder> <out folder> <shard> <shards> [people limit]"""
import io, json, pickle, sys
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
import pandas as pd
from mediapipe.tasks import python as mpp
from mediapipe.tasks.python import vision

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from prepare_r3 import measures

R_OUT, R_IN, L_IN, L_OUT = 33, 133, 362, 263


def eye(rgb, a, b, size=(128, 64)):
    c, w = (a + b) / 2, np.linalg.norm(b - a) * 1.7; ang = np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0]))
    M = cv2.getRotationMatrix2D((float(c[0]), float(c[1])), float(ang), size[0] / max(w, 1)); M[:, 2] += (size[0] / 2 - c[0], size[1] / 2 - c[1])
    return cv2.warpAffine(rgb, M, size, flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)


def frames_of(path):
    out = {}
    with open(path, 'rb') as f:
        while True:
            try:
                out.update(pickle.load(f))
            except EOFError:
                return out


def run(copy, out, shard, shards, limit=None):
    copy, out = Path(copy), Path(out); out.mkdir(parents=True, exist_ok=True)
    opt = vision.FaceLandmarkerOptions(base_options=mpp.BaseOptions(model_asset_path=str(HERE / 'face_landmarker.task')), num_faces=1, output_face_blendshapes=True, output_facial_transformation_matrixes=True)
    faces = vision.FaceLandmarker.create_from_options(opt); grey = lambda im: cv2.resize(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (64, 32), interpolation=cv2.INTER_AREA)
    people = sorted(p.stem for p in (copy / 'people').glob('*.pkl'))[shard::shards][:limit]
    rows, A, lost = [], dict(right=[], left=[], face=[], points=[], shapes=[], pose=[], size=[], geo=[]), 0
    for n, s in enumerate(people):
        m = lambda k: json.load(open(copy / 'meta' / 'meta' / s / f'{k}.json'))
        info, fr, box, scr, dot = m('info'), m('frames'), m('appleFace'), m('screen'), m('dotInfo'); eyes = dict(left=m('appleLeftEye'), right=m('appleRightEye')); at = {int(f[:5]): i for i, f in enumerate(fr)}
        for k, pics in sorted(frames_of(copy / 'people' / f'{s}.pkl').items()):
            if info['Dataset'] == 'train' and (k // 3) % 2:
                continue  # training people: every sixth picture of the camera; the people for choosing and for the test keep every third
            i = at[k]; o = scr['Orientation'][i]; w, h = (480, 640) if o in (1, 2) else (640, 480)
            rgb = cv2.resize(cv2.cvtColor(cv2.imdecode(np.frombuffer(pics['face'], np.uint8), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB), (w, h), interpolation=cv2.INTER_CUBIC)  # the copy stores the whole camera picture squeezed to 224 x 224
            r = faces.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
            if not r.face_landmarks:
                lost += 1; continue
            pts = np.array([(p.x, p.y, p.z) for p in r.face_landmarks[0]], dtype=np.float32); px = pts[:, :2] * (w, h)
            sharp = rgb.copy()  # the two eye pictures of the copy are at the camera's own sharpness: put them back at their place before the eyes are cut out
            for name in ('left', 'right'):
                e = eyes[name]; ex, ey, ew, eh = (int(round(v)) for v in (box['X'][i] + e['X'][i], box['Y'][i] + e['Y'][i], e['W'][i], e['H'][i]))
                if ew < 8 or eh < 8:
                    continue
                c = cv2.resize(cv2.cvtColor(cv2.imdecode(np.frombuffer(pics[name], np.uint8), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB), (ew, eh), interpolation=cv2.INTER_AREA)
                x0, y0, x1, y1 = max(ex, 0), max(ey, 0), min(ex + ew, w), min(ey + eh, h)
                if x1 > x0 and y1 > y0:
                    sharp[y0:y1, x0:x1] = c[y0 - ey:y1 - ey, x0 - ex:x1 - ex]
            lo, hi = px.min(0), px.max(0); c, sz = (lo + hi) / 2, (hi - lo).max() * 1.15
            M = np.array([[160 / sz, 0, 80 - c[0] * 160 / sz], [0, 160 / sz, 80 - c[1] * 160 / sz]]); f160 = cv2.warpAffine(rgb, M, (160, 160), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)
            A['right'].append(grey(eye(sharp, px[R_OUT], px[R_IN]))); A['left'].append(grey(eye(sharp, px[L_IN], px[L_OUT]))); A['face'].append(cv2.resize(f160, (64, 64), interpolation=cv2.INTER_AREA))
            A['points'].append(pts); A['shapes'].append(np.array([b.score for b in r.face_blendshapes[0]], dtype=np.float32)); A['pose'].append(np.array(r.facial_transformation_matrixes[0], dtype=np.float32).ravel()); A['size'].append((w, h)); A['geo'].append(np.concatenate([lo, hi, px[R_OUT], px[R_IN], px[L_IN], px[L_OUT], px[468], px[473]]).astype(np.float32))  # face box of the points, eye corners and iris centres, in pixels of the camera picture
            rows.append(dict(person='gc_' + s, data='gazecapture', part=info['Dataset'], device=info['DeviceName'], frame=k, orientation=o, dot=dot['DotNum'][i], time=dot['Time'][i], x_cm=dot['XCam'][i], y_cm=-dot['YCam'][i],
                             x_pts=dot['XPts'][i], y_pts=dot['YPts'][i], screen_w_pts=scr['W'][i], screen_h_pts=scr['H'][i], face_w=box['W'][i]))
        if n % 20 == 0:
            print(shard, n, len(people), len(rows), lost, flush=True)
    M = measures(np.stack(A['points']), np.stack(A['shapes']), np.stack(A['pose']), np.array(A['size'], dtype=np.float32))
    np.savez(out / f'gc_{shard}.npz', right=np.stack(A['right']), left=np.stack(A['left']), face=np.stack(A['face']), measures=M.to_numpy(np.float32), pose=np.stack(A['pose']), geo=np.stack(A['geo']), size=np.array(A['size'], dtype=np.int16))
    pd.DataFrame(rows).to_pickle(out / f'gc_rows_{shard}.pkl'); json.dump(list(M.columns), open(out / 'measure_names.json', 'w')); print('done', shard, len(rows), lost, flush=True)


if __name__ == '__main__':
    run(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]) if len(sys.argv) > 5 else None)
