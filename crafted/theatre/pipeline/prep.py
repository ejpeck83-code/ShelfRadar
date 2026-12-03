# Build the art-direction frame's layers from the photographed papercraft pieces (raw/, cut/).
# Every texture here is a crop of a photographed craft material from those images; shapes are cut
# from them the way a model maker cuts card. Writes layers/*.png and layers/layout.json.
import json, math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps

R = random.Random(7)
os.makedirs('layers', exist_ok=True)
st_raw = Image.open('raw/06_station.webp').convert('RGB')
lo_raw = Image.open('raw/07_loco_3q.webp').convert('RGB')


def tile(src, w, h, mirror=True):
    """Fill w x h with a crop, mirrored at every seam so the material runs on without a hard joint."""
    out = Image.new('RGB', (w, h))
    x, flip = 0, False
    while x < w:
        piece = ImageOps.mirror(src) if (mirror and flip) else src
        piece = piece.resize((piece.width, h)) if piece.height != h else piece
        out.paste(piece, (x, 0))
        x += piece.width; flip = not flip
    return out


def rgba(img, alpha):
    o = img.convert('RGBA'); o.putalpha(alpha); return o


def thickness(art, core, px=3, dx=2, dy=3):
    """The card's cut edge: the silhouette, a little bigger, in the core colour, peeking out below-right."""
    a = art.getchannel('A')
    pad = px + max(dx, dy) + 2
    W, H = art.width + 2 * pad, art.height + 2 * pad
    big = Image.new('L', (W, H), 0); big.paste(a, (pad, pad))
    rim_a = big.filter(ImageFilter.MaxFilter(2 * (px // 2) + 1))
    rim = Image.new('RGBA', (W, H), core + (0,))
    rim.putalpha(Image.new('L', (W, H), 0))
    shifted = Image.new('L', (W, H), 0); shifted.paste(rim_a, (dx, dy))
    core_img = Image.new('RGBA', (W, H), core + (255,)); core_img.putalpha(shifted)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.alpha_composite(core_img)
    out.alpha_composite(art, (pad, pad))
    return out, pad


def shadow(art, blur=9, grow=3):
    a = art.getchannel('A').filter(ImageFilter.MaxFilter(2 * grow + 1))
    pad = blur * 3
    big = Image.new('L', (art.width + 2 * pad, art.height + 2 * pad), 0); big.paste(a, (pad, pad))
    big = big.filter(ImageFilter.GaussianBlur(blur))
    s = Image.new('RGBA', big.size, (8, 10, 24, 255)); s.putalpha(big)
    return s, pad


def save(name, img):
    img.save('layers/%s.png' % name)
    return name

# ---------- the sign: cut red-paper letters glued on the blank cardboard sign ----------
red = st_raw.crop((300, 440, 390, 760))
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', 62)
sign = st_raw.copy()
tw = sum((font.getbbox(c)[2] - font.getbbox(c)[0] + 7) if c != ' ' else 22 for c in 'NORTH POLE')
x = int(786 - tw / 2)
for ch in 'NORTH POLE':
    if ch == ' ':
        x += 22; continue
    m = Image.new('L', (110, 120), 0)
    ImageDraw.Draw(m).text((10, 4), ch, font=font, fill=255)
    m = m.rotate(R.uniform(-4, 4), resample=Image.BICUBIC, center=(55, 60))
    bb = m.getbbox()
    letter_tex = tile(red, 110, 120)
    core = Image.new('RGB', (110, 120), (236, 226, 212))
    yj = R.randint(-3, 3)
    # paper shadow on the board, the white cut core, then the red face
    sh = m.filter(ImageFilter.GaussianBlur(2.2))
    sign.paste((70, 48, 30), (x + 3, 124 + yj + 4), sh.point(lambda v: v * 0.55))
    sign.paste(core, (x + 1, 124 + yj + 2), m)
    sign.paste(letter_tex, (x, 124 + yj), m)
    x += bb[2] - bb[0] + 7
sign.save('raw/06_station_signed.png')
import subprocess
subprocess.run(['python3', 'key.py', 'raw/06_station_signed.png', 'cut/06_station_signed.png', '--smin', '0.07', '--vmin', '0.25', '--hue', '38', '--keepholes'], check=True)

# ---------- the platform: a strip of corrugated board, its fluted cut edge along the top ----------
face = st_raw.crop((310, 830, 680, 905))
edge = st_raw.crop((250, 918, 1290, 940))
PW = 1500
plat = Image.new('RGBA', (PW, 120), (0, 0, 0, 0))
plat.paste(tile(edge, PW, 26), (0, 0))
plat.paste(tile(face, PW, 94), (0, 26))
a = Image.new('L', plat.size, 255)
d = ImageDraw.Draw(a)
for xx in range(0, PW, 6):                                  # the ends and the top edge cut by knife
    d.point((xx, 0), fill=0)
plat.putalpha(a)
plat = ImageOps.mirror(plat)

# ---------- rails: black card strips on cardboard sleepers ----------
blk = lo_raw.crop((340, 405, 400, 470))
TW = 2300
track = Image.new('RGBA', (TW, 60), (0, 0, 0, 0))
corr = st_raw.crop((330, 835, 400, 900))
for xx in range(-10, TW, 46):                              # sleepers, each cut a little differently
    w = 30 + R.randint(-3, 3)
    sl = corr.resize((w, 26)).rotate(R.uniform(-2, 2), expand=True)
    m = Image.new('L', sl.size, 255)
    track.paste(sl.convert('RGBA'), (xx, 28 + R.randint(-1, 1)), m)
rail = tile(blk, TW, 10)
track.paste(rail, (0, 20))
track.paste(Image.new('RGB', (TW, 2), (150, 150, 160)), (0, 20))      # the rail head catching light
track.paste(tile(blk, TW, 8), (0, 36))

# ---------- foreground snow: overlapping drifts cut from the white roof paper ----------
paper = st_raw.crop((230, 238, 500, 330))


def drift(w, h, seed, humps):
    rr = random.Random(seed)
    tex = tile(paper, w, h)
    a = Image.new('L', (w, h), 0)
    pts = []
    for i in range(0, w + 1, 8):
        t = i / w
        y = h * 0.35 + sum(math.sin(t * math.pi * f + p) * amp for f, p, amp in humps) + rr.uniform(-1.5, 1.5)
        pts.append((i, y))
    ImageDraw.Draw(a).polygon(pts + [(w, h), (0, h)], fill=255)
    img = tex.convert('RGBA'); img.putalpha(a)
    return img


snowA = drift(2300, 260, 3, [(2.2, 0.4, 38), (5.1, 1.3, 14), (11, 0.2, 5)])
snowB = drift(1500, 230, 5, [(1.7, 2.0, 34), (4.3, 0.1, 12), (9, 1.1, 4)])

# ---------- steam: puffs stacked from copies of the photographed cotton tuft on the station roof ----------
st_raw.crop((180, 190, 300, 252)).save('raw/tuft.png')
import subprocess
subprocess.run(['python3', 'key.py', 'raw/tuft.png', 'cut/tuft.png', '--keepholes', '--smin', '0.1', '--vmin', '0.3'], check=True)
tuft = Image.open('cut/tuft.png')
ta = np.asarray(tuft).astype(np.float32)
yy, xx = np.mgrid[0:tuft.height, 0:tuft.width]
cx, cy = tuft.width * 0.42, tuft.height * 0.5
rad = np.sqrt(((xx - cx) / (tuft.width * 0.42)) ** 2 + ((yy - cy) / (tuft.height * 0.55)) ** 2)
ta[..., 3] *= np.clip((1.0 - rad) / 0.35, 0, 1)                 # keep the ball, let the roof paper go
lum_ = ta[..., :3].mean(-1, keepdims=True)                          # cotton is white: lose the roof's red edge
ta[..., :3] = np.clip(lum_ * np.array([1.0, 1.0, 1.02]) * 1.05, 0, 255)
tuft = Image.fromarray(ta.astype(np.uint8), 'RGBA')


def puff(seed, n, size):
    rr = random.Random(seed)
    canvas = Image.new('RGBA', size, (0, 0, 0, 0))
    for k in range(n):
        sc = rr.uniform(1.6, 2.8)
        t = tuft.resize((int(tuft.width * sc), int(tuft.height * sc))).rotate(rr.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        x = int(size[0] / 2 + rr.uniform(-0.3, 0.3) * size[0] - t.width / 2)
        y = int(size[1] / 2 + rr.uniform(-0.22, 0.22) * size[1] - t.height / 2)
        canvas.alpha_composite(t, (max(0, x), max(0, y)))
    return canvas

# ---------- assemble: art (+ card thickness) and cast shadow for each piece ----------
L = []


def piece(name, img, rect, z, tint, core=None, shadow_on=True, glow=None, flip=False, blur=0, shadow_gap=0.35):
    if flip:
        img = ImageOps.mirror(img)
    pad = 0
    if core:
        img, pad = thickness(img, core)
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    art = save(name, img)
    # rect is where the un-padded art sits on the 1920x1080 frame; grow it by the pad
    x0, y0, x1, y1 = rect
    sx = (x1 - x0) / (img.width - 2 * pad); sy = (y1 - y0) / (img.height - 2 * pad)
    r = [x0 - pad * sx, y0 - pad * sy, x1 + pad * sx, y1 + pad * sy]
    entry = {'name': name, 'img': art + '.png', 'rect': r, 'z': z, 'tint': tint}
    if glow:
        entry['glow'] = glow
    L.append(entry)
    if shadow_on:
        # the further the shadow falls, the further it is thrown and the softer its edge (key light: upper left)
        g = min(shadow_gap, 140)
        blur_f = 4 + g * 0.11                       # frame px
        s, sp = shadow(img, blur=max(2, int(blur_f / max(sx, 1e-3))))
        save(name + '_shadow', s)
        ox, oy = 5 + g * 0.4, 6 + g * 0.46
        rs = [r[0] - sp * sx + ox, r[1] - sp * sy + oy, r[2] + sp * sx + ox, r[3] + sp * sy + oy]
        L.append({'name': name + '_shadow', 'img': name + '_shadow.png', 'rect': rs, 'z': z - shadow_gap, 'tint': [1, 1, 1], 'opacity': 0.62 - g * 0.0018, 'shadow': True})


sky = Image.open('raw/01_sky.webp').convert('RGB').crop((70, 55, 1985, 1085))
piece('L01_sky', sky.convert('RGBA'), [-330, -200, 2250, 1188], -1000, [0.66, 0.7, 0.9], shadow_on=False)
stars = Image.open('cut/05_stars.png')
piece('L02_stars', stars, [120, -40, 900, 420], -900, [1.0, 0.92, 0.72], shadow_on=True, shadow_gap=60)
piece('L02b_stars', stars.crop((560, 0, stars.width, stars.height)), [1420, -120, 1800, 200], -900, [1.0, 0.92, 0.72], shadow_on=True, shadow_gap=60)
field = Image.new('RGBA', (1920, 700), (0, 0, 0, 0))
rs = random.Random(21)
st_small = stars.crop((0, 300, 330, 600))                           # one glitter star, off its thread
st_small = st_small.crop(st_small.getchannel('A').getbbox())
for k in range(70):
    sz = int(rs.uniform(9, 22))
    t = st_small.resize((sz, sz)).rotate(rs.uniform(-30, 30), expand=True, resample=Image.BICUBIC)
    x, y = int(rs.uniform(0, 1900)), int(rs.uniform(0, 640))
    if 980 < x < 1460 and 40 < y < 380:                               # leave the moon clear
        continue
    field.alpha_composite(t, (x, y))
piece('L01b_star_field', field, [0, -20, 1920, 680], -950, [0.95, 0.85, 0.62], shadow_on=False)
piece('L03_mountains', Image.open('cut/02_mountains.png'), [-120, 300, 2040, 970], -700, [0.22, 0.25, 0.46], core=(236, 236, 240), shadow_gap=100)
piece('L04_village', Image.open('cut/03_village.png'), [240, 468, 1180, 701], -500, [0.3, 0.34, 0.6], core=(150, 160, 200), glow='village', shadow_gap=80)
piece('L04b_snow_far', drift(2400, 300, 11, [(1.3, 0.6, 30), (3.7, 2.2, 16), (8, 0.4, 6)]), [-160, 640, 2080, 920], -420, [0.3, 0.34, 0.58], core=(220, 228, 245), shadow_gap=50)
piece('L05_trees', Image.open('cut/04_trees.png'), [260, 400, 2010, 1011], -350, [0.2, 0.28, 0.42], core=(232, 238, 228), shadow_gap=60)
piece('L05b_snow_mid', drift(2400, 320, 17, [(1.9, 1.4, 22), (5.3, 0.3, 9), (12, 2.0, 3)]), [-160, 800, 2080, 1100], -300, [0.36, 0.4, 0.66], core=(220, 228, 245), shadow_gap=40)
piece('L06_station', Image.open('cut/06_station_signed.png'), [1105, 260, 1868, 855], -200, [0.86, 0.8, 0.86], core=(160, 120, 80), glow='station', shadow_gap=40)
next(e for e in L if e['name'] == 'L06_station')['stand'] = True   # (on the deck, like the town's station: src/theatre/stage.js)
DECK_Z, DECK_Y = -148, 846                                  # the platform's front lip, on the hero frame


def deck_y(z):
    """Where the deck surface is on the hero frame at depth z (it's a horizontal plane)."""
    return 540 + (DECK_Y - 540) * (800 - DECK_Z) / (800 - z)


piece('L07_platform', plat, [1000, DECK_Y, 1960, 931], DECK_Z, [0.74, 0.66, 0.7], shadow_on=False)
deck = tile(face, 1500, 180).convert('RGBA')
save('L07b_deck', deck)
L.append({'name': 'L07b_deck', 'img': 'L07b_deck.png', 'floor': True, 'x0': 1000, 'x1': 1960, 'y': DECK_Y, 'zf': DECK_Z, 'zb': -212, 'z': -199, 'tint': [0.7, 0.62, 0.66]})
piece('L08_track', track, [-60, 885, 2000, 937], -114, [0.66, 0.62, 0.7], shadow_on=False)

# the station is a folded box: a side wall going back from the facade's left edge, the roof's end above it
st_img = Image.open('cut/06_station_signed.png')
SX0, SY0, SX1, SY1 = 1105, 260, 1868, 855
ssx = (SX1 - SX0) / st_img.width; ssy = (SY1 - SY0) / st_img.height
al = np.asarray(st_img.getchannel('A')) > 128
def leftmost(row):
    xs = np.where(al[row])[0]
    return int(xs.min()) if len(xs) else None
lows = [leftmost(r) for r in range(int(st_img.height * 0.6), int(st_img.height * 0.85))]
wall_x = int(np.median([v for v in lows if v is not None]))
eave = next(r for r in range(int(st_img.height * 0.85), 0, -1) if (leftmost(r) or 9999) < wall_x - 12)
roof_top = eave
while roof_top > 0 and (leftmost(roof_top - 1) or 9999) < wall_x - 4:
    roof_top -= 1
roof_left = min(leftmost(r) for r in range(roof_top, eave + 1))
rgbst = np.asarray(st_img.convert('RGB')).astype(np.float32) / 255
col = rgbst[:, wall_x + 18]
redness = (col[:, 0] - np.maximum(col[:, 1], col[:, 2]))
red_rows = [r for r in range(eave, int(st_img.height * 0.95)) if redness[r] > 0.25]
wains = (max(red_rows) + 1) if red_rows else int(st_img.height * 0.75)
DEPTH = 130.0
WPX = 0.4962                                                  # world units per frame px at z -200
side_w = int(DEPTH / WPX / ssx)                               # in station-image px (same scale as the crops)
deck_200 = deck_y(-200)
floor_row = int((deck_200 + 6 - SY0) / ssy)
red_part = tile(st_raw.crop((300, 440, 390, 760)), side_w, max(1, wains - eave))
kraft_part = tile(face, side_w, max(1, floor_row - wains))
side = Image.new('RGBA', (side_w, floor_row - eave), (0, 0, 0, 0))
side.paste(red_part, (0, 0)); side.paste(kraft_part, (0, wains - eave))
flute = st_raw.crop((250, 918, 1290, 940)).rotate(90, expand=True)
fl = Image.new('RGB', (flute.width, side.height))
for yy in range(0, side.height, flute.height):
    fl.paste(flute, (0, yy))
side.paste(fl, (side_w - flute.width, 0))                    # the fluted cut edge at the front corner
save('L06b_side', side)
L.append({'name': 'L06b_side', 'img': 'L06b_side.png', 'fold': True, 'x': SX0 + wall_x * ssx, 'y0': SY0 + eave * ssy,
          'y1': deck_200 + 6, 'toDeck': True, 'zf': -200.5, 'zb': -200.5 - DEPTH, 'z': -200.6, 'tint': [0.78, 0.72, 0.8]})
# the roof's end: a slab of board seen edge-on, the corrugated edge under white paper snow, the
# snow's top a gentle hand-cut wave (a bumpy edge squeezes into teeth when seen this obliquely)
rw = int((DEPTH + 10) / WPX / ssx)
bh = eave + 2 - roof_top
edge_h = max(6, int(bh * 0.24))
snow_tex = tile(st_raw.crop((230, 238, 500, 330)), rw, bh - edge_h)
flutes = st_raw.crop((250, 918, 1290, 940))
edge_tex = tile(flutes.resize((flutes.width, edge_h)), rw, edge_h)
roof_side = Image.new('RGBA', (rw, bh), (0, 0, 0, 0))
roof_side.paste(snow_tex, (0, 0)); roof_side.paste(edge_tex, (0, bh - edge_h))
ra = Image.new('L', (rw, bh), 0)
top = [(x, int(bh * 0.18 + 4 * math.sin(x / 61.0) + 2 * math.sin(x / 17.0))) for x in range(0, rw + 1, 4)]
ImageDraw.Draw(ra).polygon(top + [(rw, bh), (0, bh)], fill=255)
roof_side.putalpha(ra)
save('L06c_roofside', roof_side)
L.append({'name': 'L06c_roofside', 'img': 'L06c_roofside.png', 'fold': True, 'x': SX0 + roof_left * ssx + 2, 'y0': SY0 + roof_top * ssy,
          'y1': SY0 + (eave + 2) * ssy, 'zf': -196, 'zb': -196 - DEPTH - 10, 'z': -200.7, 'tint': [0.82, 0.78, 0.86]})
print('station box: wall x', SX0 + wall_x * ssx, 'eave', SY0 + eave * ssy, 'roof', SY0 + roof_top * ssy, 'wainscot', SY0 + wains * ssy)
# the train: the user's papercraft loco (assembled from its separate pieces, assemble.py) and coach
loco = Image.open('cut/loco_assembled.png')
LX0, LX1, RAIL = 590, 1262, 903
ls = (LX1 - LX0) / loco.width
LY1 = RAIL + 10 * ls
piece('L09_loco', loco, [LX0, LY1 - loco.height * ls, LX1, LY1], -110, [0.92, 0.88, 0.92], glow='loco', shadow_gap=20)
coach = Image.open('cut/u03_coach.png')
cs_ = 0.395
piece('L09c_coach', coach, [LX0 + 6 - coach.width * cs_, RAIL + 2 - coach.height * cs_, LX0 + 6, RAIL + 2], -112, [0.92, 0.88, 0.92], glow='coach', shadow_gap=20)
CHX, CHY = LX0 + 0.815 * (LX1 - LX0), LY1 - loco.height * ls
# steam: the user's cotton tufts, smallest at the chimney, each bigger as it rises and drifts back
STEAM = [(0, 0, -36, 72, False), (1, -42, -100, 108, True), (2, -118, -168, 140, False), (3, -228, -232, 180, True),
         (4, -370, -282, 212, False), (6, -535, -312, 240, True)]
for k, (i, dx, dy, w, fl) in enumerate(STEAM):
    t = Image.open('cut/cotton_%d.png' % i)
    h = w * t.height / t.width
    piece('L09b_steam_%d' % k, t, [CHX + dx - w / 2, CHY + dy - h / 2, CHX + dx + w / 2, CHY + dy + h / 2], -100 + k * 0.5,
          [0.76, 0.78, 0.92], flip=fl, shadow_gap=30)
# near snow: the user's blanket-stitched felt drifts with cotton on the crests (three, overlapping)
d0, d1, d2 = (Image.open('cut/felt_drift_%d.png' % i) for i in range(3))


def drift_rect(img, x0, top, w):
    return [x0, top, x0 + w, top + w * img.height / img.width]


# three rows of overlapping drifts (the three pieces, some flipped), back to front, so felt fills the
# ground from the rails to the bottom of the frame
DRIFTS = [  # name, piece, x0, top, width, flip, z, tint
    ('L10_snow_back', d0, -240, 906, 1500, False, 60, [0.66, 0.67, 0.86]),
    ('L10_snow_back2', d1, 1080, 912, 1500, True, 61, [0.66, 0.67, 0.86]),
    ('L10_snow_right', d2, 420, 948, 1450, False, 75, [0.72, 0.73, 0.9]),
    ('L10_snow_mid2', d0, 1500, 960, 1300, True, 76, [0.72, 0.73, 0.9]),
    ('L10_snow_front', d1, -560, 990, 1600, False, 90, [0.78, 0.79, 0.94]),
    ('L10_snow_front2', d2, 900, 1004, 1700, True, 91, [0.78, 0.79, 0.94]),
]
# felt laid flat as the ground behind the drifts: cut from the plain middle of a drift, a gently wavy top
felt_sw = d0.crop((int(d0.width * 0.42), int(d0.height * 0.62), int(d0.width * 0.62), int(d0.height * 0.95))).convert('RGB')
gw, gh = 2400, 200
ground = tile(felt_sw, gw, gh)
ga_ = Image.new('L', (gw, gh), 0)
pts = [(x, 6 + 3 * math.sin(x / 97.0) + 2 * math.sin(x / 31.0)) for x in range(0, gw + 1, 6)]
ImageDraw.Draw(ga_).polygon(pts + [(gw, gh), (0, gh)], fill=255)
ground = ground.convert('RGBA'); ground.putalpha(ga_)
piece('L10_felt_ground', ground, [-240, 928, 2160, 1128], -100, [0.6, 0.61, 0.82], shadow_gap=12)
for n, img, x0, top, w, fl, z, tint in DRIFTS:
    piece(n, img, drift_rect(img, x0, top, w), z, tint, flip=fl, shadow_gap=30)
fence = Image.open('cut/prop_fence.png')
piece('L10f_fence', fence, [150, 1072 - 470 * fence.height / fence.width, 620, 1072], 95, [0.6, 0.6, 0.76], shadow_gap=25)
bench = Image.open('cut/prop_bench.png')                 # a bench out in the snow, balancing the fence
piece('L10f_bench', bench, [1330, 1066 - 230 * bench.height / bench.width, 1560, 1066], 96, [0.6, 0.6, 0.76], shadow_gap=25)
# cotton batting laid along the top of the near drift
bank = Image.new('RGBA', (2600, 300), (0, 0, 0, 0))
rb = random.Random(9)
for k in range(150):                                   # torn batting: many overlapping pieces, one roll
    sc = rb.uniform(1.6, 2.8)
    t = tuft.resize((int(tuft.width * sc), int(tuft.height * sc))).rotate(rb.uniform(0, 360), expand=True, resample=Image.BICUBIC)
    bank.alpha_composite(t, (int(k * 17 + rb.uniform(-12, 12)), int(rb.uniform(-10, 14) + 150 - t.height / 2 + 20 * abs(math.sin(k * 0.13)))))
ba = np.asarray(bank).astype(np.float32)
fx = np.clip(np.minimum(np.arange(2600), 2600 - np.arange(2600)) / 260.0, 0, 1)   # torn off at both ends
ba[..., 3] *= fx[None, :]
bank = Image.fromarray(ba.astype(np.uint8), 'RGBA')
# (the cotton roll that stood in for felt snow is retired: the felt drifts carry their own cotton)
trees = Image.open('cut/04_trees.png')
# foreground framing: the user's stacked felt trees, close to the lens (a little soft, in shadow)
fa, fb = Image.open('cut/fg_felt_tree_a.png'), Image.open('cut/fg_felt_tree_b.png')
piece('L11_fg_tree_left', fa, [-500, 330, -500 + 900 * fa.width / fa.height, 1230], 150, [0.34, 0.4, 0.56], blur=2.0, shadow_gap=60)
piece('L11_fg_tree_right', fb, [1705, 400, 1705 + 820 * fb.width / fb.height, 1220], 150, [0.34, 0.4, 0.56], blur=2.0, shadow_gap=60)

# the people on the platform: the user's felt puppets, arms pinned at their shoulder eyelets (puppets.py)
PR = json.load(open('parts/puppets.json'))
FEET = DECK_Y


def person(name, body_cx, height, z):
    img = Image.open('cut/%s.png' % name)
    rig = PR[name]
    body_w = Image.open('parts/%s_body.png' % name).width
    sc = height / img.height
    x0 = body_cx - (rig['offset'][0] + body_w / 2) * sc
    feet = deck_y(z)
    piece('L08p_' + name, img, [x0, feet - img.height * sc, x0 + img.width * sc, feet], z, [0.92, 0.88, 0.92],
          glow='conductor' if name == 'conductor' else None, shadow_gap=38)
    L[-2 if L[-1].get('shadow') else -1]['stand'] = True


person('conductor', 1372, 245, -160)
person('child_red', 1612, 166, -159)
person('child_green', 1722, 166, -158)

# platform dressing: the user's props (lamp post, popsicle-stick bench, felt-wrapped presents)
def prop(name, f, cx, height, z, tint=(0.92, 0.88, 0.92), feet=None, glow=None, gap=24, flip=False, lift=0):
    img = Image.open('cut/%s.png' % f)
    feet = (deck_y(z) if feet is None else feet) - lift
    w = height * img.width / img.height
    piece(name, img, [cx - w / 2, feet - height, cx + w / 2, feet], z, list(tint), glow=glow, shadow_gap=gap, flip=flip)
    e = L[-2 if L[-1].get('shadow') else -1]
    e['stand'] = True
    if lift:
        e['lift'] = lift


prop('L08q_lamp', 'prop_lamp', 1532, 340, -161, glow='lamp', gap=30)
prop('L08q_gift_green', 'prop_gift_green', 1650, 46, -156, gap=10)
prop('L08q_gift_gold', 'prop_gift_gold', 1694, 48, -155.8, gap=10)
prop('L08q_gift_red', 'prop_gift_red', 1672, 50, -155.6, lift=40, gap=10)
json.dump({'layers': L}, open('layers/layout.json', 'w'), indent=1)
print(len(L), 'layer entries')

# ---------- glows: the lit vellum windows and the headlamp, as their own additive pieces ----------
def glow_mask(img, boxes=None, hue=(32, 70), smin=0.12, vmin=0.78):
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255.0
    rgb, al = a[..., :3], a[..., 3]
    mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn + 1e-6
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = d / (mx + 1e-6)
    m = (h > hue[0]) & (h < hue[1]) & (s > smin) & (mx > vmin) & (al > 0.9)
    if boxes:
        keep = np.zeros_like(m)
        H, W = m.shape
        for (x0, y0, x1, y1) in boxes:
            keep[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)] = True
        m &= keep
    mi = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    core = Image.new('RGBA', img.size, (255, 214, 140, 255)); core.putalpha(mi.filter(ImageFilter.GaussianBlur(1)))
    halo = Image.new('RGBA', img.size, (255, 170, 80, 255)); halo.putalpha(mi.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(18)))
    return core, halo, img

for e in list(L):
    if 'glow' not in e:
        continue
    art = Image.open('layers/' + e['img'])
    boxes = {'loco': [(0.08, 0.28, 0.24, 0.58), (0.9, 0.24, 0.97, 0.46)], 'coach': [(0.13, 0.22, 0.88, 0.52)], 'conductor': [tuple(PR['conductor']['lantern_box'])], 'lamp': [(0.08, 0.1, 0.92, 0.34)], 'station': [(0.16, 0.40, 0.36, 0.77), (0.41, 0.47, 0.59, 0.75), (0.65, 0.40, 0.85, 0.77)], 'village': None}[e['glow']]
    core, halo, _ = glow_mask(art, boxes, vmin=0.86 if e['glow'] in ('coach', 'loco') else 0.78)
    core.save('layers/%s_glow.png' % e['name']); halo.save('layers/%s_halo.png' % e['name'])
    go, ho = (0.42, 0.45) if e['glow'] in ('loco', 'coach') else (0.75, 0.55)   # train windows: lit, not blown out
    L.append({'name': e['name'] + '_glow', 'img': e['name'] + '_glow.png', 'rect': e['rect'], 'z': e['z'] + 0.5, 'tint': [1, 1, 1], 'add': True, 'opacity': go})
    L.append({'name': e['name'] + '_halo', 'img': e['name'] + '_halo.png', 'rect': e['rect'], 'z': e['z'] + 1.0, 'tint': [1, 1, 1], 'add': True, 'opacity': ho})
json.dump({'layers': L}, open('layers/layout.json', 'w'), indent=1)
print(len(L), 'layer entries with glows')
