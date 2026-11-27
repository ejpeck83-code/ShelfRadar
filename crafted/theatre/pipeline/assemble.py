# Assemble the locomotive from its separate cut pieces (the user's art: body, wheels, rod).
# Writes parts/*.png (each piece on its own, for animation later), cut/loco_assembled.png, and
# parts/loco_rig.json (piece positions in the assembled image: wheel centres, crank pins, rod, chimney,
# headlamp, cab window).
import json, os, math
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

os.makedirs('parts', exist_ok=True)
body = Image.open('cut/u01_loco_body.png')
gear = Image.open('cut/u02_wheels.png')
BW, BH = body.size
ba = np.asarray(body).astype(np.float32) / 255.0


def hsv(a):
    rgb = a[..., :3]; mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn + 1e-6
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx


h, s, v = hsv(ba)
alpha = ba[..., 3] > 0.5
# ---- measure the body ----
cols = np.where(alpha.any(0))[0]
yb = int(np.where(alpha[:, int(BW * 0.45)])[0].max())             # bottom of the frame under the boiler
mid = int(BH * 0.55)
red = ((h < 12) | (h > 340)) & (s > 0.45) & (v > 0.3) & alpha
boiler_cols = np.where(red[mid])[0]
bx0, bx1 = int(boiler_cols.min()), int(boiler_cols.max())
green = (h > 120) & (h < 180) & (s > 0.3) & alpha
cab_cols = np.where(green[mid])[0]
cab_cx = int((cab_cols.min() + cab_cols.max()) / 2)
right = alpha[:, int(BW * 0.7):int(BW * 0.88)]
chim_top = int(np.where(right.any(1))[0].min())
chim_cols = np.where(alpha[chim_top + 20, :])[0]
chim_cols = chim_cols[chim_cols > BW * 0.6]
chim_cx = int((chim_cols.min() + chim_cols.max()) / 2)
lamp = (h > 40) & (h < 70) & (s > 0.5) & (v > 0.85) & alpha
lamp[:, :int(BW * 0.8)] = False
ly, lx = np.where(lamp)
lamp_box = (int(lx.min()), int(ly.min()), int(lx.max()), int(ly.max()))
win = (h > 40) & (h < 65) & (s > 0.3) & (v > 0.85) & alpha
win[:, int(BW * 0.3):] = False
wy, wx = np.where(win)
win_box = (int(wx.min()), int(wy.min()), int(wx.max()), int(wy.max()))
print('body', body.size, 'frame bottom', yb, 'boiler', bx0, bx1, 'cab cx', cab_cx, 'chimney', chim_cx, chim_top, 'lamp', lamp_box, 'window', win_box)

# ---- split the gear sheet into pieces (connected components on a quarter-size mask) ----
ga = np.asarray(gear.getchannel('A')) > 128
q = 4
small = ga[::q, ::q]
H, W = small.shape
lab = np.zeros((H, W), np.int32)
comps = []
for y in range(H):
    for x in range(W):
        if small[y, x] and not lab[y, x]:
            n = len(comps) + 1
            dq = deque([(y, x)]); lab[y, x] = n
            ys, xs = [y], [x]
            while dq:
                cy, cx = dq.popleft()
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1), (cy + 1, cx + 1), (cy - 1, cx - 1), (cy + 1, cx - 1), (cy - 1, cx + 1)):
                    if 0 <= ny < H and 0 <= nx < W and small[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n; dq.append((ny, nx)); ys.append(ny); xs.append(nx)
            if len(ys) > 200:
                comps.append((min(xs) * q, min(ys) * q, (max(xs) + 1) * q, (max(ys) + 1) * q, len(ys)))
pieces = []
for (x0, y0, x1, y1, n) in comps:
    p = gear.crop((max(0, x0 - 4), max(0, y0 - 4), min(gear.width, x1 + 4), min(gear.height, y1 + 4)))
    p = p.crop(p.getchannel('A').getbbox())
    pieces.append(p)
rod = max(pieces, key=lambda p: p.width / p.height)
wheels = sorted([p for p in pieces if p is not rod], key=lambda p: -p.width)
big, little = wheels[:3], wheels[3:]
print('gear pieces', [p.size for p in pieces])
for i, p in enumerate(big):
    p.save('parts/driver_%d.png' % (i + 1))
for i, p in enumerate(little):
    p.save('parts/small_wheel_%d.png' % (i + 1))
rod.save('parts/rod_native.png')
body.save('parts/body.png')

# ---- sizes ----
span = bx1 - bx0
D = int(span / 3.05)                       # three drivers under the boiler, nearly touching
D2 = int(D * 0.55)
k = D / big[0].width
spacing = (span - D) / 2
cxs = [bx0 + D / 2 + i * spacing for i in range(3)]
cy = yb - 0.04 * D
bottom = cy + D / 2
pin = (0.22 * D, 0.14 * D)                 # crank pins, all quartered the same way (the rod stays level)
trail_cx, pilot_cx = cab_cx - 0.05 * D, bx1 + D2 * 0.45

# the brass fastener: the dome at a wheel's hub
bw = big[0]
r = int(bw.width * 0.075)
c = bw.width // 2
fast = bw.crop((c - r, c - r, c + r, c + r))
m = Image.new('L', fast.size, 0)
from PIL import ImageDraw
ImageDraw.Draw(m).ellipse((0, 0, 2 * r - 1, 2 * r - 1), fill=255)
fa = Image.new('RGBA', fast.size, (0, 0, 0, 0)); fa.paste(fast, (0, 0), m)
fast = fa
fast.save('parts/fastener.png')

# rod: keep the ends, lengthen the plain strip between them so the holes land on the crank pins
ra = np.asarray(rod.getchannel('A')) > 128
midrow = ra[ra.shape[0] // 2]
holes = np.where(~midrow)[0]
lh = holes[holes < rod.width / 2]; rh = holes[holes > rod.width / 2]
hl, hr = (lh.min() + lh.max()) / 2, (rh.min() + rh.max()) / 2
target = 2 * spacing / k                    # hole spacing wanted, in rod-native pixels
cut1, cut2 = int(hl + (hr - hl) * 0.3), int(hl + (hr - hl) * 0.7)
left, mid_, rightp = rod.crop((0, 0, cut1, rod.height)), rod.crop((cut1, 0, cut2, rod.height)), rod.crop((cut2, 0, rod.width, rod.height))
extra = target - (hr - hl)
midw = max(4, int(mid_.width + extra))
long = Image.new('RGBA', (left.width + midw + rightp.width, rod.height), (0, 0, 0, 0))
long.paste(left, (0, 0)); long.paste(mid_.resize((midw, rod.height)), (left.width, 0)); long.paste(rightp, (left.width + midw, 0))
hole_l = hl
rod_long = long.resize((int(long.width * k), max(1, int(long.height * k))), Image.LANCZOS)
rod_long.save('parts/coupling_rod.png')


def scaled(p, d):
    return p.resize((int(d), int(d * p.height / p.width)), Image.LANCZOS)


def drop(img, off=(5, 6), blur=4, op=0.5):
    a = img.getchannel('A').filter(ImageFilter.GaussianBlur(blur)).point(lambda t: int(t * op))
    sh = Image.new('RGBA', img.size, (10, 8, 16, 255)); sh.putalpha(a)
    return sh, off


# ---- compose on a canvas tall enough for the wheels ----
PAD_B = int(max(0, bottom - BH) + 20)
canvas = Image.new('RGBA', (BW + 40, BH + PAD_B + 20), (0, 0, 0, 0))
OX, OY = 20, 20


def put(img, cx, cy, shadow=True):
    x, y = int(OX + cx - img.width / 2), int(OY + cy - img.height / 2)
    if shadow:
        sh, (dx, dy) = drop(img)
        canvas.alpha_composite(sh, (x + dx, y + dy))
    canvas.alpha_composite(img, (x, y))
    return x, y


put(scaled(little[1], D2), pilot_cx, bottom - D2 / 2, shadow=False)          # behind the body
canvas.alpha_composite(body, (OX, OY))
for i, x in enumerate(cxs):
    put(scaled(big[i], D), x, cy)
put(scaled(little[0], D2), trail_cx, bottom - D2 / 2)
rx = cxs[0] + pin[0] - hole_l * k
ry = cy + pin[1] - rod_long.height / 2
sh, (dx, dy) = drop(rod_long, (4, 5), 3)
canvas.alpha_composite(sh, (int(OX + rx + dx), int(OY + ry + dy)))
canvas.alpha_composite(rod_long, (int(OX + rx), int(OY + ry)))
fs = scaled(fast, D * 0.17)
for x in cxs:
    put(fs, x + pin[0], cy + pin[1])
bb = canvas.getchannel('A').getbbox()
canvas = canvas.crop(bb)
canvas.save('cut/loco_assembled.png')
ox, oy = OX - bb[0], OY - bb[1]                     # body coords -> assembled-image coords
P = lambda x, y: [round(x + ox, 2), round(y + oy, 2)]
rig = {
    'size': list(canvas.size),
    'body': {'img': 'body.png', 'xy': P(0, 0), 'wh': [BW, BH]},
    'drivers': [{'img': 'driver_%d.png' % (i + 1), 'c': P(x, cy), 'd': D} for i, x in enumerate(cxs)],
    'trailing': {'img': 'small_wheel_1.png', 'c': P(trail_cx, bottom - D2 / 2), 'd': D2},
    'pilot': {'img': 'small_wheel_2.png', 'c': P(pilot_cx, bottom - D2 / 2), 'd': D2},
    'rod': {'img': 'coupling_rod.png', 'xy': P(rx, ry), 'wh': list(rod_long.size)},
    'pin': {'img': 'fastener.png', 'd': fs.width},
    'crank': [round(pin[0], 2), round(pin[1], 2)],
    'chimney_top': P(chim_cx, chim_top),
    'lamp_box': [*P(lamp_box[0], lamp_box[1]), *P(lamp_box[2], lamp_box[3])],
    'rail_y': round(bottom + oy, 2),
}
json.dump(rig, open('parts/loco_rig.json', 'w'), indent=1)
print('assembled', canvas.size, 'driver', D, 'offset', ox, oy)
