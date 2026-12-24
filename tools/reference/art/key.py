"""単色の背景から絵を切り抜き、縁に残った背景色を取り除いて縮小する。
使い方: python key.py <元の絵> <出力.png> <blue|green|magenta> [高さ] [残す差の上限] [消す差の下限]
差は、背景色との近さを0〜1で表した値。2つの間は半透明になる。"""

import sys, json
import numpy as np
from PIL import Image, ImageFilter

src, out, key = sys.argv[1:4]
height = int(sys.argv[4]) if len(sys.argv) > 4 else 900
t0 = float(sys.argv[5]) if len(sys.argv) > 5 else 0.06
t1 = float(sys.argv[6]) if len(sys.argv) > 6 else 0.72
im = np.asarray(Image.open(src).convert("RGB")).astype(np.float32) / 255
H, W, _ = im.shape
edge = np.concatenate([im[2], im[H - 3], im[:, 2], im[:, W - 3]])
K = np.median(edge, axis=0)
r, g, b = im[..., 0], im[..., 1], im[..., 2]


def diff(r, g, b):
    if key == "blue":
        return b - np.maximum(r, g)
    if key == "green":
        return g - np.maximum(r, b)
    return np.minimum(r, b) - g


kd = float(diff(*K))
d = diff(r, g, b) / kd
a = 1 - np.clip((d - t0) / (t1 - t0), 0, 1)
# Only the fringe next to real backdrop is translucent. Purple eyes or a blue
# hoodie away from it keep their own colour.
core = Image.fromarray(((d > 0.8) * 255).astype(np.uint8))
near = core
for _ in range(3):
    near = near.filter(ImageFilter.MaxFilter(7))
a = np.where(np.asarray(near) > 0, a, 1.0)
# Unmix the backdrop, then clamp the key channel against the other two.
safe = np.maximum(a, 0.02)[..., None]
fg = np.clip((im - (1 - a[..., None]) * K) / safe, 0, 1)
fr, fgc, fb = fg[..., 0], fg[..., 1], fg[..., 2]
if key == "blue":
    fb = np.minimum(fb, np.maximum(fr, fgc) * 1.02 + 0.015)
elif key == "green":
    fgc = np.minimum(fgc, np.maximum(fr, fb) * 1.02 + 0.015)
else:
    spill = np.clip(np.minimum(fr, fb) - fgc, 0, 1) * (1 - a)
    fr = fr - spill
    fb = fb - spill
fg = np.stack([fr, fgc, fb], -1)
# Pull the matte in a touch: soft fringe pixels keep the neighbouring ink colour.
prem = np.concatenate([fg * a[..., None], a[..., None]], -1)
ys, xs = np.where(a > 0.05)
pad = 6
x0, x1 = max(0, xs.min() - pad), min(W, xs.max() + pad + 1)
y0, y1 = max(0, ys.min() - pad), min(H, ys.max() + pad + 1)
prem = prem[y0:y1, x0:x1]
scale = min(1, height / prem.shape[0])
w, h = round(prem.shape[1] * scale), round(prem.shape[0] * scale)
chans = [np.asarray(Image.fromarray(prem[..., i], "F").resize((w, h), Image.LANCZOS)) for i in range(4)]
al = np.clip(chans[3], 0, 1)
al2 = np.clip((al - 0.04) / 0.92, 0, 1)
rgb = np.clip(np.stack(chans[:3], -1) / np.maximum(al, 0.004)[..., None], 0, 1)
res = np.concatenate([rgb, al2[..., None]], -1)
Image.fromarray((res * 255 + 0.5).astype(np.uint8), "RGBA").save(out)
print(
    json.dumps(
        {
            "K": [round(float(v), 3) for v in K],
            "size": [w, h],
            "box": [int(x0), int(y0), int(x1 - x0), int(y1 - y0)],
            "src": [W, H],
        }
    )
)
