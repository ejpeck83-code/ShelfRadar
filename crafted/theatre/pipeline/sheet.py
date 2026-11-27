# The review sheet: composite, layer breakdown (exploded planes), source artwork, materials, parallax.
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SERIF = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
SANS = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f_title = ImageFont.truetype(SERIF, 30)
f_head = ImageFont.truetype(SERIF, 24)
f_lab = ImageFont.truetype(SANS, 17)
f_small = ImageFont.truetype(SANS, 14)
BG, INK, DIM, GOLD = (17, 18, 24), (236, 230, 216), (160, 156, 146), (214, 176, 92)
layout = json.load(open('layers/layout.json'))['layers']
byname = {l['name']: l for l in layout}
W = 1920


def card(names, size=(1920, 1080)):
    """The pieces of one depth plane, untinted, at their place in the frame."""
    c = Image.new('RGBA', size, (0, 0, 0, 0))
    for n in names:
        l = byname[n]
        im = Image.open('layers/' + l['img'])
        x0, y0, x1, y1 = l['rect']
        w, h = int(x1 - x0), int(y1 - y0)
        c.alpha_composite(im.resize((max(1, w), max(1, h))), (int(x0), int(y0))) if x0 >= 0 and y0 >= 0 else paste_clip(c, im.resize((max(1, w), max(1, h))), int(x0), int(y0))
    return c


def paste_clip(dst, im, x, y):
    cx0, cy0 = max(0, -x), max(0, -y)
    im = im.crop((cx0, cy0, im.width, im.height))
    dst.alpha_composite(im, (max(0, x), max(0, y)))


def coeffs(dst, src):
    A, B = [], []
    for (x, y), (X, Y) in zip(dst, src):
        A.append([x, y, 1, 0, 0, 0, -X * x, -X * y]); A.append([0, 0, 0, x, y, 1, -Y * x, -Y * y]); B += [X, Y]
    return np.linalg.solve(np.array(A, float), np.array(B, float)).tolist()


def skew(img, w, h, lean=0.32):
    """A card turned away to the right, like a flat standing on a stage."""
    src = [(0, 0), (img.width, 0), (img.width, img.height), (0, img.height)]
    dst = [(0, 0), (w, h * lean * 0.5), (w, h - h * lean * 0.5), (0, h)]
    return img.transform((w, h), Image.PERSPECTIVE, coeffs(dst, src), Image.BICUBIC)


def checker(size, s=16):
    c = Image.new('RGBA', size, (44, 46, 56, 255))
    d = ImageDraw.Draw(c)
    for y in range(0, size[1], s):
        for x in range(0, size[0], s):
            if (x // s + y // s) % 2:
                d.rectangle((x, y, x + s - 1, y + s - 1), fill=(58, 60, 72, 255))
    return c


sheet = Image.new('RGBA', (W, 7000), BG + (255,))
d = ImageDraw.Draw(sheet)
y = 30
d.text((40, y), 'NORTH POLE EXPRESS: art-direction frame, layered papercraft theatre (static, for review)', font=f_title, fill=INK); y += 52
comp = Image.open('out/frame_hero.png').convert('RGBA').resize((1840, 1035))
sheet.alpha_composite(comp, (40, y)); y += 1035 + 14
d.text((40, y), 'The composite: %d pieces on 8 depth planes, shot in Three.js from a camera a little above and to the left (card edges, gaps, folds show).' % len(layout), font=f_lab, fill=DIM); y += 44

# ---------- depth ----------
d.text((40, y), 'DEPTH (left: the flat version; right: cards with thickness, raking light, folded station box, deck, haze)', font=f_head, fill=GOLD); y += 44
import os
for k, f in enumerate([f_ if os.path.exists(f_) else 'out/frame_hero.png' for f_ in ['out/frame_flat.png', 'out/frame_hero.png']]):
    sheet.alpha_composite(Image.open(f).convert('RGBA').resize((910, 512)), (40 + k * 930, y))
y += 532
d.text((40, y), 'THE STAGE FROM THE WINGS (same pieces, camera moved to the side: every card stands at its own depth)', font=f_head, fill=GOLD); y += 44
sheet.alpha_composite(Image.open('out/frame_oblique.png').convert('RGBA').resize((1840, 1035)), (40, y)); y += 1035 + 30

# ---------- layer breakdown ----------
d.text((40, y), 'LAYER BREAKDOWN (each plane is its own sheet of artwork)', font=f_head, fill=GOLD); y += 44
groups = [
    ('1  Painted sky', ['L01_sky'], 'gouache on watercolour paper', -1000),
    ('2  Hanging stars', ['L02_stars', 'L02b_stars'], 'glitter cardstock on thread', -900),
    ('3  Mountains', ['L03_mountains'], 'cut construction paper', -700),
    ('4  Village + far snow', ['L04b_snow_far', 'L04_village'], 'navy cardstock, vellum windows', -500),
    ('5  Trees + snow', ['L05_trees', 'L05b_snow_mid'], 'green cardstock, paper core', -350),
    ('6  Station, people, track', ['L06_station', 'L07_platform', 'L08q_lamp', 'L08p_conductor', 'L08p_child_red', 'L08p_child_green', 'L08q_gift_green', 'L08q_gift_gold', 'L08q_gift_red', 'L08_track'], 'board, felt puppets, props', -200),
    ('7  Train + steam', ['L09c_coach', 'L09_loco'] + ['L09b_steam_%d' % k for k in range(6)], 'felt, card, brass pins, cotton', -110),
    ('8  Foreground', ['L10_felt_ground', 'L10_snow_back', 'L10_snow_back2', 'L10_snow_right', 'L10_snow_mid2', 'L10_snow_front', 'L10_snow_front2', 'L10f_fence', 'L10f_bench', 'L11_fg_tree_left', 'L11_fg_tree_right'], 'stitched felt, cotton, felt trees', 120),
]
cw, ch = 300, 169
x0 = 40
for k, (label, names, mat, z) in enumerate(groups):
    c = card(names)
    back = checker((1920, 1080), 48) if k else Image.new('RGBA', (1920, 1080), (0, 0, 0, 255))
    back.alpha_composite(c)
    small = back.resize((cw, ch))
    sk = skew(small, 200, ch + 70)
    # a thin card edge and a shadow so each reads as a separate standing sheet
    sh = Image.new('RGBA', (sk.width + 30, sk.height + 30), (0, 0, 0, 0))
    a = sk.getchannel('A').filter(ImageFilter.GaussianBlur(6))
    shadow = Image.new('RGBA', sk.size, (0, 0, 0, 150)); shadow.putalpha(a.point(lambda v: v * 0.6))
    px = x0 + k * 228
    sheet.alpha_composite(shadow, (px + 10, y + 12))
    sheet.alpha_composite(sk, (px, y))
    dist = 800 - z
    par = 1000.0 / dist
    d.text((px, y + ch + 84), label, font=f_lab, fill=INK)
    d.text((px, y + ch + 106), mat, font=f_small, fill=DIM)
    d.text((px, y + ch + 126), 'depth %d, parallax %.2f' % (z, par), font=f_small, fill=DIM)
y += ch + 170

# ---------- source artwork ----------
d.text((40, y), 'SOURCE ARTWORK (generated papercraft photographs, then cut out)', font=f_head, fill=GOLD); y += 44
srcs = [('raw/01_sky.webp', 'sky backdrop'), ('raw/02_mountains.webp', 'mountains'), ('raw/03_village.webp', 'village'), ('raw/04_trees.webp', 'trees'),
        ('raw/05_stars.webp', 'stars'), ('raw/06_station.webp', 'station'), ('raw/u01_loco_body.png', 'loco body (yours)'),
        ('raw/u02_wheels.png', 'wheels + rod (yours)'), ('raw/u03_coach.png', 'coach (yours)'), ('raw/u04_conductor.png', 'conductor (yours)'),
        ('raw/u05_children.png', 'children (yours)'), ('raw/u06_fg_trees.png', 'felt trees (yours)'), ('raw/u07_felt_drifts.png', 'felt drifts (yours)'), ('raw/u08_cotton.png', 'cotton (yours)'), ('raw/u09_props.png', 'props (yours)')]
tx = 40
for f, lab in srcs:
    im = Image.open(f).convert('RGBA')
    s = 150 / im.height
    t = im.resize((int(im.width * s), 150))
    if tx + t.width > W - 40:
        tx = 40; y += 190
    sheet.alpha_composite(t, (tx, y)); d.text((tx, y + 156), lab, font=f_small, fill=DIM)
    tx += t.width + 16
y += 200
cuts = ['L03_mountains', 'L04_village', 'L05_trees', 'L06_station', 'L09c_coach', 'L02_stars', 'L09b_steam_2', 'L10_snow_back']
tx = 40
for n in cuts:
    im = Image.open('layers/%s.png' % n)
    s = min(150 / im.height, 330 / im.width)
    t = im.resize((int(im.width * s), int(im.height * s)))
    bg = checker((t.width + 12, 162), 12); bg.alpha_composite(t, (6, 6 + (150 - t.height) // 2))
    if tx + bg.width > W - 40:
        tx = 40; y += 200
    sheet.alpha_composite(bg, (tx, y)); d.text((tx, y + 166), n.split('_', 1)[1].replace('_', ' '), font=f_small, fill=DIM)
    tx += bg.width + 16
y += 210

# ---------- the loco, in pieces ----------
d.text((40, y), 'THE LOCOMOTIVE IN PIECES (each its own sprite: wheels spin, the rod and its brass pins move)', font=f_head, fill=GOLD); y += 44
asm = Image.open('cut/loco_assembled.png')
s_ = 300 / asm.height
bg = checker((int(asm.width * s_) + 12, 312), 12); bg.alpha_composite(asm.resize((int(asm.width * s_), 300)), (6, 6))
sheet.alpha_composite(bg, (40, y)); d.text((40, y + 316), 'assembled', font=f_small, fill=DIM)
tx = 40 + bg.width + 30
for f, lab in [('parts/body.png', 'body'), ('parts/driver_1.png', 'driver x3'), ('parts/small_wheel_1.png', 'small wheel x2'), ('parts/coupling_rod.png', 'coupling rod'), ('parts/fastener.png', 'brass pin x3')]:
    im = Image.open(f)
    sc = min(150 / im.height, 300 / im.width, 1.5)
    t = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))))
    b2 = checker((t.width + 12, 162), 12); b2.alpha_composite(t, (6, 6 + (150 - t.height) // 2))
    sheet.alpha_composite(b2, (tx, y)); d.text((tx, y + 166), lab, font=f_small, fill=DIM)
    tx += b2.width + 16
y += 350

# ---------- the puppets, in pieces ----------
d.text((40, y), 'THE PUPPETS IN PIECES (arms pinned at the brass shoulder eyelets; posed by turning about the pin)', font=f_head, fill=GOLD); y += 44
tx = 40
for f, lab in [('cut/conductor.png', 'conductor, posed'), ('parts/conductor_body.png', 'body'), ('parts/conductor_arm_L.png', 'arm'), ('parts/conductor_arm_R.png', 'arm + lantern'),
               ('cut/child_red.png', 'child, posed'), ('parts/child_red_body.png', 'body'), ('parts/child_red_arm_L.png', 'arm (mirrored for the other)'), ('cut/child_green.png', 'child, posed')]:
    im = Image.open(f)
    sc = min(200 / im.height, 260 / im.width)
    t = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))))
    b2 = checker((t.width + 12, 212), 12); b2.alpha_composite(t, (6, 6 + (200 - t.height) // 2))
    if tx + b2.width > W - 40:
        tx = 40; y += 250
    sheet.alpha_composite(b2, (tx, y)); d.text((tx, y + 216), lab, font=f_small, fill=DIM)
    tx += b2.width + 16
y += 260

# ---------- materials ----------
d.text((40, y), 'MATERIALS IN THE FRAME (crops of the layers above)', font=f_head, fill=GOLD); y += 44
st = Image.open('raw/06_station_signed.png').convert('RGB')
mats = [
    ('corrugated board', st.crop((250, 860, 560, 940))),
    ('cut-paper letters on board', st.crop((560, 100, 900, 220))),
    ('red construction paper', st.crop((300, 440, 520, 600))),
    ('felt wreath', st.crop((720, 570, 840, 690))),
    ('cotton batting', st.crop((180, 190, 300, 252))),
    ('vellum window', st.crop((420, 500, 560, 640))),
    ('construction paper + torn snow', Image.open('raw/02_mountains.webp').convert('RGB').crop((950, 140, 1300, 400))),
    ('cardstock, white core', Image.open('raw/04_trees.webp').convert('RGB').crop((100, 170, 460, 420))),
    ('glitter cardstock', Image.open('raw/05_stars.webp').convert('RGB').crop((640, 400, 900, 600))),
    ('gouache on paper', Image.open('raw/01_sky.webp').convert('RGB').crop((1020, 140, 1500, 560))),
]
tx = 40
for lab, im in mats:
    t = im.resize((int(im.width * 150 / im.height), 150)) if im.width / im.height < 2.2 else im.resize((330, int(im.height * 330 / im.width)))
    t = t.crop((0, 0, min(t.width, 330), t.height))
    if tx + t.width > W - 40:
        tx = 40; y += 200
    sheet.alpha_composite(t.convert('RGBA'), (tx, y)); d.text((tx, y + t.height + 6), lab, font=f_small, fill=DIM)
    tx += t.width + 16
y += 210

# ---------- parallax ----------
d.text((40, y), 'PARALLAX (camera 150 units left / right: near planes slide, the sky and stars hardly move)', font=f_head, fill=GOLD); y += 44
for k, v in enumerate(['left', 'right']):
    im = Image.open('out/frame_%s.png' % v).convert('RGBA').resize((910, 512))
    sheet.alpha_composite(im, (40 + k * 930, y))
y += 512 + 20
sheet = sheet.crop((0, 0, W, y + 20))
sheet.convert('RGB').save('out/art_direction_sheet.png', quality=92)
print(sheet.size)
