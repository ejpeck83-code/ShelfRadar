# The tundra (route TUNDRA..CITY), "under the northern lights". The painted aurora is torn into a
# backdrop that flies in from above as the train comes off the lake and flies out before the North
# Pole town; the cellophane ribbons hang from the fly in front of it, swaying and turning. The felt
# and paper snow hills run across the tundra; an igloo and an inukshuk stand in the snow; reindeer
# graze along, an arctic fox trots by the line, a second polar bear plods close to the lens.
# Writes layers_tundra/.
import math, random
from PIL import Image, ImageDraw
from comps import split
from craftlib import Layout

T = Layout('layers_tundra', 'tundra')
cut = lambda n: Image.open('cut/%s.png' % n)
FLY_IN = {'in': ['TUNDRA', -70], 'out': ['CITY', 30]}       # where the aurora is flown in / out

# ---- the aurora: the painting, its bottom and sides torn by hand ----
paint = Image.open('raw/u50_aurora.png').convert('RGBA')
W, H = paint.size
rr = random.Random(50)
mask = Image.new('L', (W, H), 0)
pts = []
for x in range(0, W + 1, 7):                                  # the torn bottom: long waves, small tears
    y = H * 0.86 + 26 * math.sin(x / 233.0 + 0.6) + 12 * math.sin(x / 71.0) + rr.uniform(-4, 4)
    pts.append((x, y))
side = lambda x0, sgn: [(x0 + sgn * (6 + 5 * math.sin(y / 37.0) + rr.uniform(-2, 2)), y) for y in range(int(H * 0.86), -1, -9)]
ImageDraw.Draw(mask).polygon([(8, 0), (W - 8, 0)] + side(W - 1, -1)[::-1] + pts[::-1] + side(0, 1), fill=255)
paint.putalpha(mask)
T.piece('T50_aurora', paint, [-330, -150, 2250, -150 + 2580 * H / W], -985, (0.84, 0.88, 1.0), shadow_on=False,
        row={'ax': 1, 'ay': 1, 'fly': FLY_IN})

# ---- the cellophane ribbons on their threads (behind the hanging stars) ----
ribbons = split(cut('u51_ribbons'), min_cells=100)
for i, ((rb, o), x, top, h, z) in enumerate(zip(ribbons, (210, 610, 1000, 1380, 1760), (-70, -110, -50, -120, -80),
                                               (520, 600, 470, 580, 540), (-930, -934, -932, -936, -931))):
    w = h * rb.width / rb.height
    T.piece('T51_ribbon_%d' % i, rb, [x - w / 2, top, x + w / 2, top + h], z, (0.92, 0.94, 1.0), shadow_gap=50,
            shadow_parent=True, row={'ax': 1, 'ay': 1, 'fly': FLY_IN}, pivot=[x, top], ribbon={'phase': i * 1.3})

# ---- the snow hills: the white felt strip nearer, the blue paper strip beyond ----
hw, hb = [p for p, o in sorted(split(cut('u52_snow_hills')), key=lambda t: t[1][1])]
SPAN = {'from': ['TUNDRA', -40], 'to': ['CITY', -110], 'whole': True}   # whole strips end before the town
T.piece('T52_hills_white', hw, [-260, 840 - 2400 * hw.height / hw.width, 2140, 840], -326, (0.6, 0.62, 0.84), shadow_gap=26,
        row=dict(SPAN, id='T52_hills_white', fy=0.94, overlap=0.1))
T.piece('T52_hills_blue', hb, [-320, 812 - 2560 * hb.height / hb.width, 2240, 812], -392, (0.5, 0.54, 0.78), shadow_gap=30,
        row=dict(SPAN, id='T52_hills_blue', fy=0.88, overlap=0.12))

folk = split(cut('u53_tundra_folk'))                         # left to right
deer = [folk[0][0], folk[2][0], folk[4][0]]
bear, fox, igloo, inuk = folk[1][0], folk[3][0], folk[5][0], folk[6][0]


def at_w(img, x0, bottom, w):
    return [x0, bottom - w * img.height / img.width, x0 + w, bottom]


def at_h(img, cx, bottom, h):
    w = h * img.width / img.height
    return [cx - w / 2, bottom - h, cx + w / 2, bottom]


FOLK_T = (0.82, 0.82, 0.94)
# ---- the camp: an igloo on the snow beyond the line, an inukshuk and a fox by it ----
T.set = 'tundra_camp'
T.piece('T53_igloo', igloo, at_w(igloo, 1420, 835, 270), -296, (0.7, 0.72, 0.9), shadow_gap=20)
T.piece('T53_inukshuk', inuk, at_h(inuk, 1880, 958, 200), -44, FOLK_T, shadow_gap=14)
T.piece('T53_fox', fox, at_w(fox, 700, 952, 230), -48, FOLK_T, shadow_gap=12, shadow_parent=True,
        anim={'walk': {'span': 320, 'speed': 70}})
# ---- the crossing: a herd of caribou on the far side of the line, where the train stops for them
#      (the set stands at rideSim.js's CARIBOU_R: the loco waits at its authored place, the herd just
#      ahead of its nose). They walk across the line toward the lens while the train waits. ----
T.set = 'tundra_crossing'
HERD = [  # piece, x, width, flip, start order, where it ends up (depth, frame x there: on screen, nearer)
    (0, 1330, 214, False, 0, 24, 1300), (1, 1530, 200, False, 2, 34, 1560), (2, 1740, 220, False, 4, 18, 1760),
    (1, 1430, 188, True, 1, 40, 1420), (2, 1640, 206, True, 3, 28, 1660), (0, 1850, 196, True, 5, 30, 1880),
]
for i, (d, x, w, fl, k, z1, dx) in enumerate(HERD):
    z = -248 - (i % 3) * 3
    T.piece('T53_caribou_%d' % i, deer[d], at_w(deer[d], x, 856, w), z, FOLK_T, shadow_gap=18, shadow_parent=True, flip=fl,
            herd={'k': k, 'z1': z1, 'px1': dx})
# ---- the bear: close to the lens, plodding along the near snow ----
T.set = 'tundra_bear'
T.piece('T53_bear', bear, at_w(bear, 1180, 962, 380), -40, FOLK_T, shadow_gap=12, shadow_parent=True,
        anim={'walk': {'span': 220, 'speed': 26}})

T.sets = {'tundra_camp': ['TUNDRA', 160], 'tundra_crossing': ['TUNDRA', 520], 'tundra_bear': ['TUNDRA', 760]}
T.dump()
