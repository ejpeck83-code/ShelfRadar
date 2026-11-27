# The frozen lake (route R.BOTTOM..R.ICE_END: the loco has lost the rails and slides across it), and
# the felt hills that run on across the tundra. Rows: the ice in front of the train (the snowbank
# torn off), the whole strip behind it (the far shore's snowbank on top), the hills. Sets along the
# lake: the shore (a red shed with a lit window, the dock, cattails and rocks in the near snow), the
# skaters and the snowman, the polar bear and the seals. Route positions are written as
# [name in src/world/route.js R, cm after it]. Writes layers_lake/.
from PIL import Image
from comps import split
from craftlib import Layout

K = Layout('layers_lake', 'lake')
cut = lambda n: Image.open('cut/%s.png' % n)
ICE_T, BANK_T, SNOW_T = (0.74, 0.8, 0.98), (0.64, 0.67, 0.9), (0.6, 0.6, 0.78)
LAKE = {'fy': 1, 'mirror': True, 'from': ['BOTTOM', -4], 'to': ['ICE_END', 4]}


def rect_w(img, x0, bottom, w):
    return [x0, bottom - w * img.height / img.width, x0 + w, bottom]


def rect_h(img, cx, bottom, h):
    w = h * img.width / img.height
    return [cx - w / 2, bottom - h, cx + w / 2, bottom]


# ---- rows: the ice, near and far; the hills ----
ice = cut('u40_ice_strip')
near = ice.crop((0, 92, ice.width, ice.height))
K.piece('K40_ice_near', near, rect_w(near, -240, 903 + 2400 * near.height / near.width, 2400), -100, ICE_T, shadow_on=False,
        row=dict(LAKE, id='K40_ice_near', trim=[0.008, 0.008]))
K.piece('K40_ice_far', ice, rect_w(ice, -340, 952, 2600), -262, BANK_T, core=(220, 228, 245), shadow_gap=20,
        row=dict(LAKE, id='K40_ice_far', trim=[0.055, 0.037]))
hills = split(cut('u43_hills_moon'))[0][0]
K.piece('K43_hills', hills, rect_w(hills, -390, 822, 2700), -440, (0.3, 0.34, 0.6), core=(220, 228, 245), shadow_gap=40,
        row={'id': 'K43_hills', 'fy': 0.85, 'mirror': True, 'trim': [0.025, 0.025], 'whole': True, 'from': ['BOTTOM', -120], 'to': ['CITY', 220]})

folk = split(cut('u41_lake_folk'))          # skater red, skater yellow, seal, bear, little seal, snowman
skater_r, skater_y, seal, bear, seal_s, snowman = [p for p, o in folk]
props = split(cut('u42_lake_props'))        # cattails, dock, shed, rocks
cattails, dock, shed, rocks = [p for p, o in props]

# ---- the shore: the shed on the far bank, its dock, cattails and rocks in the near snow ----
K.set = 'lake_shore'
K.piece('K42_shed', shed, rect_h(shed, 1260, 668, 270), -292, (0.62, 0.6, 0.8), core=(170, 60, 50), glow='shed', shadow_gap=24)
K.piece('K42_dock', dock, rect_w(dock, 1480, 884, 330), -150, (0.66, 0.62, 0.78), shadow_gap=16)
K.piece('K42_cattails', cattails, rect_h(cattails, 230, 1112, 270), 112, SNOW_T, shadow_gap=30)
K.piece('K42_rocks', rocks, rect_h(rocks, 1720, 1118, 200), 104, SNOW_T, shadow_gap=30)

# ---- out on the ice: two skaters gliding, the snowman on the far bank ----
K.set = 'lake_skaters'
K.piece('K41_skater_red', skater_r, rect_h(skater_r, 720, 872, 220), -200, (0.86, 0.82, 0.9), shadow_gap=22, shadow_parent=True,
        anim={'skate': {'amp': 150, 'speed': 0.55, 'phase': 0}})
K.piece('K41_skater_yellow', skater_y, rect_h(skater_y, 1120, 874, 226), -204, (0.86, 0.82, 0.9), shadow_gap=22, shadow_parent=True,
        anim={'skate': {'amp': 170, 'speed': 0.47, 'phase': 2.2}})
K.piece('K41_snowman', snowman, rect_h(snowman, 1560, 662, 210), -284, (0.7, 0.72, 0.9), shadow_gap=20)

# ---- further on: the polar bear plodding along, two seals on the near ice ----
K.set = 'lake_bear'
K.piece('K41_bear', bear, rect_w(bear, 1060, 864, 330), -230, (0.8, 0.82, 0.96), shadow_gap=20, shadow_parent=True,
        anim={'walk': {'span': 240, 'speed': 22}})
K.piece('K41_seal', seal, rect_w(seal, 420, 930, 210), -60, (0.8, 0.8, 0.94), shadow_gap=12, shadow_parent=True,
        anim={'bob': {'phase': 0}})
K.piece('K41_seal_small', seal_s, rect_w(seal_s, 690, 930, 150), -58, (0.8, 0.8, 0.94), shadow_gap=12, shadow_parent=True,
        anim={'bob': {'phase': 1.6}})
K.piece('K42_rocks_b', rocks, rect_h(rocks, 1620, 1118, 170), 104, SNOW_T, shadow_gap=30, flip=True)

# ---- the shores: where the drop runs out onto the ice, and where the line comes back up out of it.
#      The snow rows, the rails and the ice rows change over there; a felt tree, snow-capped rocks,
#      cattails, a felt drift close to the lens and cotton heaped on the rails' end hide the joins.
#      (hero.py finds where the change-over falls on the frame at each depth) ----
from hero import XL, px_at
lay = lambda n: Image.open('layers/%s.png' % n)
ftree, drift0, drift2 = lay('L11_fg_tree_left'), cut('felt_drift_0'), cut('felt_drift_2')
heap = cut('cotton_7')


def shore(set_name, sgn):
    K.set = set_name
    x = XL - 20 * sgn                              # just on the land side of the change-over
    cx = lambda z: px_at(x, z)[0]
    K.piece(set_name + '_tree', ftree, rect_h(ftree, cx(-246) - 60 * sgn, 880, 560), -246, (0.32, 0.38, 0.54), shadow_gap=30, flip=sgn < 0)
    K.piece(set_name + '_rocks', rocks, rect_h(rocks, cx(-232) + 40 * sgn, 884, 190), -232, SNOW_T, shadow_gap=20, flip=sgn < 0)
    K.piece(set_name + '_cover', drift2, rect_h(drift2, cx(-96), 1060, 190), -96, (0.62, 0.63, 0.84), shadow_gap=12, flip=sgn < 0)
    K.piece(set_name + '_heap', heap, rect_h(heap, px_at(XL + 112 * sgn, -107)[0], 918, 92), -107, (0.78, 0.8, 0.94), shadow_gap=8)
    K.piece(set_name + '_cattails', cattails, rect_h(cattails, cx(-80) + 150 * sgn, 990, 210), -80, SNOW_T, shadow_gap=18, flip=sgn < 0)
    if sgn > 0:                                    # at the lake's edge: a warning
        th = cut('sign_thin_ice')
        K.piece(set_name + '_sign', th, rect_h(th, cx(-250) + 640, 540 + 363 * 910 / 1050 - 30, 250), -250, SNOW_T, shadow_gap=14)   # in the far bank, ahead
    K.piece(set_name + '_drift', drift0, rect_h(drift0, cx(104), 1196, 330), 104, (0.74, 0.75, 0.92), shadow_gap=26, flip=sgn < 0)


shore('lake_edge', 1)
shore('lake_end', -1)

# ---- the ice giving way: cracks (jagged strips of white paper) and floes (pieces cut from the ice
#      itself, their cut edges white), for the ride to throw down under and behind the sliding loco ----
import math, random
from PIL import ImageDraw
paper = Image.open('raw/06_station.webp').convert('RGB').crop((230, 238, 500, 330))
rr = random.Random(41)
iceface = near.crop((40, 22, near.width - 40, near.height - 8)).convert('RGBA')
fxs = {'cracks': [], 'floes': []}
for k in range(4):
    W_, H_ = 900, 150
    m = Image.new('L', (W_, H_), 0); d = ImageDraw.Draw(m)
    def jag(x0, y0, ang, n, step, width):
        pts = [(x0, y0)]
        a0 = ang
        for _ in range(n):                           # sharp zig-zags about the crack's way
            ang = a0 + rr.uniform(-0.95, 0.95)
            s_ = step * rr.uniform(0.5, 1.2)
            x0 += math.cos(ang) * s_; y0 += math.sin(ang) * s_ * 0.6
            pts.append((x0, y0))
        d.line(pts, fill=255, width=width)
        return pts
    main = jag(10, H_ / 2, rr.uniform(-0.1, 0.1), 44, 21, 11)
    for _ in range(4):                               # branches
        bx, by = main[rr.randrange(3, len(main) - 3)]
        jag(bx, by, rr.choice([-1, 1]) * rr.uniform(0.6, 1.3), rr.randint(4, 9), 16, 6)
    tex = Image.new('RGB', (W_, H_))
    for tx in range(0, W_, paper.width):
        for ty in range(0, H_, paper.height):
            tex.paste(paper, (tx, ty))
    from PIL import ImageFilter as _IF
    img = tex.convert('RGBA'); img.putalpha(m.filter(_IF.GaussianBlur(0.6)))
    dark = Image.new('RGBA', (W_, H_), (10, 22, 60, 255)); dark.putalpha(m.filter(_IF.MaxFilter(5)).filter(_IF.GaussianBlur(1.5)).point(lambda v: int(v * 0.85)))
    dark.alpha_composite(img); img = dark                   # a dark split under the white paper edge
    fxs['cracks'].append(K.save('fx_crack_%d' % k, img))
for k in range(4):
    w_, h_ = rr.randint(200, 290), rr.randint(84, 120)
    ox, oy = rr.randint(0, iceface.width - w_), rr.randint(0, iceface.height - h_)
    pts = []
    for i in range(9):                               # an irregular broken floe
        a = i / 9 * 2 * math.pi
        pts.append((w_ / 2 + math.cos(a) * w_ / 2 * rr.uniform(0.72, 1.0), h_ / 2 + math.sin(a) * h_ / 2 * rr.uniform(0.7, 1.0)))
    m = Image.new('L', (w_, h_), 0); ImageDraw.Draw(m).polygon(pts, fill=255)
    fl = iceface.crop((ox, oy, ox + w_, oy + h_)); fl.putalpha(m)
    from craftlib import thickness
    fl, _ = thickness(fl, (228, 238, 250), px=5, dx=0, dy=6)
    fxs['floes'].append(K.save('fx_floe_%d' % k, fl))
K.fx = fxs

K.glows({'shed': None}, vmin={'shed': 0.9}, gmin={'shed': 0.7})
K.sets = {'lake_shore': ['BOTTOM', 70], 'lake_skaters': ['BOTTOM', 300], 'lake_bear': ['BOTTOM', 540],
          'lake_edge': 'BOTTOM', 'lake_end': 'ICE_END'}
K.dump()
import json
json.dump(K.fx, open('layers_lake/fx.json', 'w'))
