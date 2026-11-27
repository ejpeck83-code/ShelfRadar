# Cut a photographed papercraft piece off its key-colour background.
#   python3 key.py in.webp out.png [--tight T] [--loose L] [--crop x0,y0,x1,y1]
# Background = pixels close to the key colour (sampled round the border) that are connected to the
# border, plus pixels very close to it anywhere (holes between wheel spokes). A soft ramp on the
# colour distance gives the edge its antialiasing; the key colour's spill is pulled out of the rim.
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opt = lambda k, d: next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == '--' + k), d)
src, dst = args[0], args[1]
TIGHT, LOOSE = float(opt('tight', 0.16)), float(opt('loose', 0.30))
im = Image.open(src).convert('RGB')
crop = opt('crop', None)
if crop:
    im = im.crop(tuple(int(v) for v in crop.split(',')))
a = np.asarray(im).astype(np.float32) / 255.0
H, W, _ = a.shape
border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
key = np.median(border, axis=0)
# hue-based: the key backdrop is one saturated hue under uneven light (falloff, soft cast shadows)
def hsv(c):
    mx = c.max(-1); mn = c.min(-1); d = mx - mn + 1e-6
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx
h, sat, val = hsv(a)
kh, ks, kv = hsv(key[None, None, :])
kh = float(kh[0, 0])
hd = np.abs((h - kh + 180) % 360 - 180)
HUE, SMIN, VMIN = float(opt('hue', 30)), float(opt('smin', 0.18)), float(opt('vmin', 0.33))
cand = (hd < HUE) & (sat > SMIN) & (val > VMIN)
m = Image.fromarray((cand * 255).astype(np.uint8)).copy()   # writable (fromarray shares a read-only buffer)
for x in range(0, W, 3):
    for y in (0, H - 1):
        if m.getpixel((x, y)) == 255:
            ImageDraw.floodfill(m, (x, y), 128)
for y in range(0, H, 3):
    for x in (0, W - 1):
        if m.getpixel((x, y)) == 255:
            ImageDraw.floodfill(m, (x, y), 128)
strong = (hd < HUE * 0.5) & (sat > 0.38) & (val > 0.5)        # enclosed gaps (between spokes)
if '--keepholes' in sys.argv:
    strong = np.zeros_like(strong)
bg = (np.asarray(m) == 128) | strong
alpha = np.where(bg, 0.0, 1.0)
hard = Image.fromarray((alpha * 255).astype(np.uint8))
hard = hard.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
alpha = np.asarray(hard).astype(np.float32) / 255.0
# despill: pull the key's dominant channel(s) down to the others near the edge
edge = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9))).astype(np.float32) / 255.0 < 0.99
out = a.copy()
kc = int(np.argmax(key))
if key[1] > key[0] and key[1] > key[2]:            # green key
    lim = np.maximum(a[..., 0], a[..., 2]) * 1.02
    out[..., 1] = np.where(edge, np.minimum(a[..., 1], lim), a[..., 1])
elif key[2] > key[0] and key[2] > key[1]:           # blue key
    lim = np.maximum(a[..., 0], a[..., 1]) * 1.02
    out[..., 2] = np.where(edge, np.minimum(a[..., 2], lim), a[..., 2])
else:                                               # magenta / pink key: red and blue carry it
    lim = a[..., 1] * 1.1 + 0.05
    out[..., 0] = np.where(edge, np.minimum(a[..., 0], np.maximum(lim, a[..., 2])), a[..., 0])
    out[..., 2] = np.where(edge, np.minimum(a[..., 2], lim), a[..., 2])
rgba = np.dstack([out, alpha])
img = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA')
bbox = img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
if bbox:
    pad = 6
    img = img.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(W, bbox[2] + pad), min(H, bbox[3] + pad)))
img.save(dst)
print(dst, img.size, 'key', (key * 255).astype(int).tolist())
