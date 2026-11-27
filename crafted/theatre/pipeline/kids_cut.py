# The children and the penguin waiters (raw/u80 standing kids, u81 seated kids, u82 penguins):
#   seated kids -> parts/cocoa_sit_<c>_body / _rest / _mug / _cup.png and their rigs in parts/cocoa.json
#     (the mugs come drawn full: the cup is the same arm with the cocoa taken out and the inside shaded)
#   the pot penguin -> parts/peng_pot_body / _arm (the pot flipper) / _flip.png, rig 'peng' in cocoa.json
#   the belly-slider -> cut/peng_slide.png
#   the two new standing kids -> puppets (cut/child_<c>.png, parts/child_<c>_*.png, parts/puppets.json)
# Eyelets and pins: the brass nearest where they should be, refined to the ring's centre (ring_centre),
# so a mustard coat doesn't pass for brass. Writes work/kids_check.png with every pin marked.
import json
import numpy as np
from PIL import Image, ImageDraw
from comps import split
from puppetlib import ring_centre, assemble, hsv

SEAT = ['sit_red', 'sit_green', 'sit_mustard', 'sit_blue']


def brassy(img):
    h, s, v, a = hsv(img)
    return (h > 36) & (h < 62) & (s > 0.35) & (v > 0.62) & (a > 0.9)


def stud(img, gx, gy, r=0.16):
    """The brass eyelet near a guess (fractions of the piece), its ring's centre."""
    b = brassy(img)
    H, W = b.shape
    ys, xs = np.where(b)
    cx, cy = gx * W, gy * H
    d = (xs - cx) ** 2 + (ys - cy) ** 2
    m = d < (r * max(W, H)) ** 2
    if m.sum() < 20:
        return ring_centre(img, (cx, cy), search=14)
    near = np.argsort(d[m])[:80]
    g = (float(xs[m][near].mean()), float(ys[m][near].mean()))
    return ring_centre(img, g, search=8)


marks = []
rig = json.load(open('parts/cocoa.json'))

# ---- the seated children: per child a mug arm, the body, a resting arm ----
ps = split(Image.open('cut/u81_kids_sit.png'))
bodies = sorted([(o, p) for p, o in ps if p.height > 500], key=lambda t: t[0][0])
arms = [(o, p) for p, o in ps if p.height <= 500]
for who, (bo, body) in zip(SEAT, bodies):
    mine = sorted([a for a in arms if abs(a[0][0] - bo[0]) < 200], key=lambda t: t[0][0])
    (mo, mug), (ro, rest) = mine[0], mine[-1]
    eL, eR = stud(body, 0.24, 0.47), stud(body, 0.76, 0.47)
    mp = stud(mug, 0.18, 0.45)                      # the mug arm's pin, at its sleeve end (left)
    rp = stud(rest, 0.82, 0.3)                      # the resting arm's pin, at its top right
    # the cocoa in the mug: the dark brown in the mug's top (right part of the picture, upper half)
    a = np.asarray(mug.convert('RGBA')).astype(np.float32)
    H, W = a.shape[:2]
    r, g, bb = a[..., 0], a[..., 1], a[..., 2]
    yy, xx = np.mgrid[0:H, 0:W]
    op = a[..., 3] > 200
    mtop = int(np.where(op[:, int(0.62 * W):].any(1))[0].min())          # the mug's rim: its topmost row
    cocoa = ((r > 45) & (r < 160) & (g > 0.38 * r) & (g < 0.74 * r) & (bb < 0.75 * g + 20) & (r - bb > 30)
             & (xx > 0.55 * W) & (yy > mtop + 2) & (yy < mtop + 0.16 * H) & op)
    ys, xs = np.where(cocoa)
    rimx = np.where(op[mtop:mtop + 8, int(0.62 * W):].any(0))[0] + int(0.62 * W)   # the rim's span: its middle is the mouth
    mouth = [float((rimx.min() + rimx.max()) / 2), float(mtop + 0.05 * H)]
    # the mug's own colour just below the cocoa, for the inside of the empty cup
    below = (xx > xs.min() if len(xs) else xx > 0.6 * W) & (yy > (ys.max() + 6 if len(ys) else 0.3 * H)) & (yy < (ys.max() + 30 if len(ys) else 0.5 * H)) & (a[..., 3] > 200)
    col = np.median(a[below][:, :3], axis=0) if below.any() else np.array([200, 190, 180], np.float32)
    cup = a.copy()
    if len(xs):
        k = np.clip((yy - ys.min()) / max(1, ys.max() - ys.min()), 0, 1)
        shade = 0.72 - 0.34 * k
        cup[cocoa, :3] = col[None, :] * shade[cocoa][:, None]
    body.save('parts/cocoa_%s_body.png' % who); rest.save('parts/cocoa_%s_rest.png' % who)
    mug.save('parts/cocoa_%s_mug.png' % who)
    Image.fromarray(np.clip(cup, 0, 255).astype(np.uint8), 'RGBA').save('parts/cocoa_%s_cup.png' % who)
    rig[who] = {'eyelets': {'L': list(eL), 'R': list(eR)}, 'mug_pin': list(mp), 'rest_pin': list(rp), 'cup_mouth': mouth,
                'size': list(body.size), 'arm_size': list(mug.size)}
    marks += [(body, [eL, eR]), (mug, [mp, mouth]), (rest, [rp])]

# ---- the penguins: pot, tray, jar, towel (body + its flippers), and the belly-slider ----
ps = split(Image.open('cut/u82_penguins.png'))
pb = sorted([(o, p) for p, o in ps if p.height > 400], key=lambda t: t[0][0])
slider = max((p for p, o in ps if p.width > 500), key=lambda p: p.width)
slider.save('cut/peng_slide.png')
pot_body_o, pot_body = pb[0]
small = sorted([(o, p) for p, o in ps if p.height <= 400 and p.width < 500 and abs(o[0] - pot_body_o[0]) < 260], key=lambda t: t[0][0])
(pao, pot_arm), (pfo, flip) = small[0], small[-1]
eL, eR = stud(pot_body, 0.15, 0.5), stud(pot_body, 0.85, 0.5)
pp = stud(pot_arm, 0.3, 0.12)                       # the pot flipper's pin, at its top
fp = stud(flip, 0.55, 0.12)
pa = np.asarray(pot_arm.getchannel('A')) > 128
cols = np.where(pa[: int(0.55 * pa.shape[0])].any(0))[0]
sx = int(cols.max()); sy = int(np.where(pa[:, sx - 3:sx + 1].any(1))[0].mean())   # the spout's tip: the rightmost point, up top
pot_body.save('parts/peng_pot_body.png'); pot_arm.save('parts/peng_pot_arm.png'); flip.save('parts/peng_pot_flip.png')
rig['peng'] = {'eyelets': {'L': list(eL), 'R': list(eR)}, 'pot_pin': list(pp), 'flip_pin': list(fp), 'spout': [sx, sy], 'size': list(pot_body.size)}
marks += [(pot_body, [eL, eR]), (pot_arm, [pp, (sx, sy)]), (flip, [fp])]
json.dump(rig, open('parts/cocoa.json', 'w'), indent=1, default=float)

# ---- the two new standing children (puppets like the town's) ----
ps = split(Image.open('cut/u80_kids_stand.png'))
pup = json.load(open('parts/puppets.json'))
sb = sorted([(o, p) for p, o in ps if p.height > 700], key=lambda t: t[0][0])
for who, (bo, body) in zip(('child_mustard', 'child_blue'), sb):
    mine = sorted([(o, p) for p, o in ps if p.height <= 700 and 0 < o[0] - bo[0] < 520], key=lambda t: t[0][1])
    (wo, wave), (lo, low) = mine[0], mine[-1]
    eL, eR = stud(body, 0.28, 0.4), stud(body, 0.72, 0.4)
    wp, lp = stud(wave, 0.12, 0.6), stud(low, 0.25, 0.15)
    canvas, r = assemble(who, body, {'L': (low, lp), 'R': (wave, wp)}, {'L': -6, 'R': 0}, ey={'L': list(eL), 'R': list(eR)})
    pup[who] = r
    marks += [(body, [eL, eR]), (wave, [wp]), (low, [lp])]
json.dump(pup, open('parts/puppets.json', 'w'), indent=1, default=float)

# ---- a check sheet: every piece with its pins marked ----
W = sum(min(260, int(p.width * 260 / max(p.height, 1))) + 10 for p, _ in marks)
sheet = Image.new('RGB', (min(W, 2600), 280 * (1 + W // 2600)), (20, 30, 60))
x = y = 0
for p, pts in marks:
    s = 260 / max(p.height, 1)
    im = p.resize((max(1, int(p.width * s)), 260))
    d = ImageDraw.Draw(im)
    for px, py in pts:
        d.ellipse((px * s - 5, py * s - 5, px * s + 5, py * s + 5), outline=(255, 0, 60), width=3)
    if x + im.width > sheet.width:
        x = 0; y += 280
    sheet.paste(im, (x, y), im); x += im.width + 10
sheet.save('work/kids_check.png')
print('kids and penguins cut')

# ---- the rest of the cocoa crew: the tray, jar and towel penguins, posed (their flippers pinned at
#      their shoulders, holding their things out in front) ----
ps = split(Image.open('cut/u82_penguins.png'))
pb = sorted([(o, p) for p, o in ps if p.height > 400], key=lambda t: t[0][0])
for who, (bo, body) in zip(('tray', 'jar', 'towel'), pb[1:]):
    near = sorted([(o, p) for p, o in ps if p.height <= 400 and p.width < 500 and -80 < o[0] - bo[0] < 300], key=lambda t: t[0][0])
    eL, eR = stud(body, 0.15, 0.5), stud(body, 0.85, 0.5)
    item_o, item = near[0]
    arms = {'L': (item, stud(item, 0.2, 0.2))}
    if len(near) > 1 and who != 'tray':
        fo, free = near[-1]
        arms['R'] = (free, stud(free, 0.55, 0.12))
    canvas, r = assemble('peng_' + who, body, arms, {'L': -8, 'R': 4}, ey={'L': list(eL), 'R': list(eR)})
print('cocoa crew posed')
