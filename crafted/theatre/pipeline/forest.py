# The forest (route START..CLIMB): the felt treeline behind the line; single trees between it and the
# rails and, now and then, one close to the lens; logs, stumps, rocks in the snow; the North Pole
# sign; the woodland animals in their places; the first creek crossed on the popsicle-stick trestle;
# the second creek crossed by the corkscrew, which twists over the same trestle without its rails.
# Rows repeat along the line with their own long periods (so the forest never lines up the same way
# twice); sets stand at one point of it. hero.py finds where the line falls on the frame.
# Writes layers_forest/ (+ twist.json for the corkscrew and the creeks).
import json
import numpy as np
from PIL import Image
from comps import split
from craftlib import Layout
from hero import XL, px_at

F = Layout('layers_forest', 'forest')
cut = lambda n: Image.open('cut/%s.png' % n)
FJ = json.load(open('parts/forest.json'))
FOREST = {'from': ['START', 150], 'to': ['CLIMB', 60]}
CREEK1, CREEK2 = 880, 1250                         # route.js CREEKS
TW0, TW1, TWR = 1180, 1320, 72                     # the corkscrew: from / to (route cm), its radius (scene units)
GAP1, GAP2 = [CREEK1 - 46, CREEK1 + 46], [TW0 - 8, TW1 + 8]
TREE_T, NEAR_T, PROP_T, WOOD_T = (0.5, 0.56, 0.74), (0.34, 0.4, 0.56), (0.64, 0.64, 0.8), (0.82, 0.8, 0.92)


def ground(z):
    """The snow at rail height on the hero frame at depth z."""
    return 540 + 363 * 910 / (800 - z)


def at_h(img, cx, bottom, h):
    w = h * img.width / img.height
    return [cx - w / 2, bottom - h, cx + w / 2, bottom]


OWL_GAP = [1490, 1640]                     # (route cm, as the rows count it) clear in front of the owl's pine
COCOA_GAP = [640, 880]                     # nothing near the lens while the coach is open for the cocoa (rideSim.COCOA_R)


def scatter(name, img, cx, h, z, tint, k, gap, **kw):
    """A row of one piece every so often along the forest: period = (1 + k) x its width."""
    F.piece(name, img, at_h(img, cx, ground(z) + 10, h), z, tint, shadow_gap=gap,
            row=dict(FOREST, id=name, fy=1, whole=True, overlap=-k, gaps=[GAP1, GAP2, OWL_GAP]), **kw)


# ---- the treeline behind the line ----
tl = cut('u20_treeline')
F.piece('F20_treeline', tl, [-300, ground(-236) + 8 - 2300 * tl.height / tl.width, 2000, ground(-236) + 8], -236, (0.42, 0.48, 0.68),
        shadow_gap=24, row=dict(FOREST, id='F20_treeline', fy=0.97, mirror=True, trim=[0.012, 0.012], whole=True, to=['CLIMB', 420]))   # into the climb's foot

# ---- single trees between the treeline and the rails, and now and then one close to the lens ----
scatter('F21_fir', cut('forest_tree_fir'), 420, 360, -186, TREE_T, 3.1, 20)
scatter('F21_birch', cut('forest_tree_birch'), 1320, 400, -178, (0.62, 0.64, 0.8), 4.7, 20)
scatter('F21_pine', cut('forest_tree_pine'), 760, 470, -192, TREE_T, 5.3, 20)
scatter('F21_little', cut('forest_tree_little'), 1640, 190, -170, TREE_T, 6.9, 16)
scatter('F21_snowfir', cut('forest_tree_snowfir'), 980, 200, -160, TREE_T, 4.1, 16)
sp, pn = cut('forest_tree_spruce'), cut('forest_tree_pine')
F.piece('F22_near_spruce', sp, at_h(sp, 300, 1270, 1000), 160, NEAR_T, blur=2.0, shadow_gap=60,
        row=dict(FOREST, id='F22_near_spruce', fy=1, whole=True, overlap=-13.7, gaps=[GAP1, GAP2, COCOA_GAP]))
F.piece('F22_near_pine', pn, at_h(pn, 1500, 1260, 940), 150, NEAR_T, blur=2.0, shadow_gap=60,
        row=dict(FOREST, id='F22_near_pine', fy=1, whole=True, overlap=-17.9, gaps=[GAP1, GAP2, COCOA_GAP]))


# ---- logs, stumps and rocks in the near snow (low, so they only lap the wheels), and behind the line ----
def near(name, img, cx, h, z, k):
    F.piece(name, img, at_h(img, cx, 1012 + (z - 62) * 1.2, h), z, PROP_T, shadow_gap=18,
            row=dict(FOREST, id=name, fy=1, whole=True, overlap=-k, gaps=[GAP1, GAP2, COCOA_GAP]))


near('F23_rock_big', cut('forest_rock_big'), 300, 120, 66, 9.3)
near('F23_rock_small', cut('forest_rock_small'), 1300, 82, 64, 7.7)
near('F23_stump', cut('forest_stump_small'), 820, 108, 68, 11.9)
scatter('F23_log', cut('forest_log'), 1180, 120, -150, PROP_T, 8.6, 14)
scatter('F23_stump_back', cut('forest_stump_big'), 300, 110, -146, PROP_T, 10.7, 14)
scatter('F23_rock_mid', cut('forest_rock_mid'), 1750, 92, -142, PROP_T, 6.3, 14)
# (the second sheet: the same things with cotton heaped at their feet, for variety)
near('F23_log2', cut('forest_log2'), 1120, 96, 70, 14.3)
near('F23_rock2', cut('forest_rock_mid2'), 560, 78, 64, 10.1)
scatter('F23_stump2', cut('forest_stump_big2'), 1500, 92, -148, PROP_T, 12.7, 14)
scatter('F23_rock_small2', cut('forest_rock_small2'), 900, 60, -140, PROP_T, 9.7, 12)

# ---- the climb (CLIMB..CREST): the forest thins out up the mountain; stumps and a log along the line,
#      a few little pines; the SUMMIT sign just before the crest (climb.py has the rocks, peaks, tunnel) ----
CLIMBING = {'from': ['CLIMB', 20], 'to': ['CREST', -40]}


def climb_row(name, img, cx, bottom, h, z, tint, k, gap):
    F.piece(name, img, at_h(img, cx, bottom, h), z, tint, shadow_gap=gap, row=dict(CLIMBING, id=name, fy=1, whole=True, overlap=-k))


climb_row('C30_stump', cut('forest_stump_small2'), 1650, ground(-146) + 10, 80, -146, PROP_T, 8.9, 14)
climb_row('C30_log', cut('forest_log2'), 200, ground(-160) + 10, 100, -160, PROP_T, 11.3, 14)
climb_row('C31_little', cut('forest_tree_little'), 1200, ground(-180) + 10, 220, -180, TREE_T, 5.7, 16)
climb_row('C31_snowfir', cut('forest_tree_snowfir'), 600, ground(-190) + 10, 240, -190, TREE_T, 7.3, 16)
F.set = 'summit_sign'
ss = cut('forest_sign_summit')
F.piece('C32_summit_sign', ss, at_h(ss, 1850, ground(-170) + 14, 250), -170, PROP_T, shadow_gap=14)   # behind the line

# ---- the woodland: the sign at the forest's edge; a deer and a hopping rabbit in a glade; a fox by a
#      stump and a squirrel on a log; an owl on its branch, up in a pine ----
F.set = 'forest_sign'
sg = cut('forest_sign')
F.piece('F24_sign', sg, at_h(sg, 1460, ground(-60) + 12, 230), -60, PROP_T, shadow_gap=14)
F.set = 'forest_glade'
F.piece('F25_deer', cut('wood_deer'), at_h(cut('wood_deer'), 1780, ground(-200) + 8, 300), -200, WOOD_T, shadow_gap=18, shadow_parent=True,
        anim={'graze': {'phase': 0.4}})
F.piece('F25_rabbit', cut('wood_rabbit'), at_h(cut('wood_rabbit'), 1350, ground(-50) + 6, 120), -50, WOOD_T, shadow_gap=10, shadow_parent=True,
        anim={'hop': {'span': 260, 'speed': 0.55}})
F.set = 'forest_stump'
st = cut('forest_stump_big')
F.piece('F26_stump', st, at_h(st, 1900, ground(-170) + 10, 130), -170, PROP_T, shadow_gap=14)
F.piece('F26_fox', cut('wood_fox'), at_h(cut('wood_fox'), 1730, ground(-168) + 10, 170), -168, WOOD_T, shadow_gap=14, shadow_parent=True,
        anim={'bob': {'phase': 0.9}})
lg = cut('forest_log')
F.piece('F26_log', lg, at_h(lg, 1500, 1036, 120), 70, PROP_T, shadow_gap=18)
F.piece('F26_squirrel', cut('wood_squirrel'), at_h(cut('wood_squirrel'), 1450, 958, 96), 72, WOOD_T, shadow_gap=8, shadow_parent=True,
        anim={'bob': {'phase': 2.2}})
F.set = 'forest_owl'
pi = cut('forest_tree_pine')                                      # a dark pine: the white owl shows against it
F.piece('F27_pine', pi, at_h(pi, 1560, ground(-210) + 10, 560), -210, TREE_T, shadow_gap=20)
F.piece('F27_owl', cut('wood_owl'), at_h(cut('wood_owl'), 1590, ground(-210) + 10 - 300, 140), -208, (0.9, 0.88, 0.96), shadow_gap=12, shadow_parent=True,
        anim={'bob': {'phase': 1.4}})

# ---- a creek's gorge and banks: the far side of the gorge (felt laid down the bank, darker), seen
#      between the trestle's legs; at each edge of the cut-away ground, a snowbound fir and rocks to
#      hide where the snow rows stop ----
felt = Image.open('layers/L10_felt_ground.png').convert('RGBA')
felt = felt.crop((0, 30, felt.width, felt.height))
snowfir, rock_b, rock_s = cut('forest_tree_snowfir'), cut('forest_rock_big'), cut('forest_rock_mid')


def gorge_and_banks(set_name, span_px):
    W = span_px * 1.5
    tiled = Image.new('RGBA', (felt.width, felt.height * 4))
    for i in range(4):
        tiled.alpha_composite(felt.transpose(Image.FLIP_TOP_BOTTOM) if i % 2 else felt, (0, i * felt.height - 2 * i))
    # (its lip on the ground line at its depth, where the stage floor behind it stops; in front of the
    #  tree line, so the tree line's foot is behind the lip)
    F.piece(set_name + '_gorge', tiled, [926 - W / 2, 858, 926 + W / 2, 1700], -226, (0.36, 0.38, 0.6), shadow_on=False)
    for sgn in (-1, 1):
        ex = 926 + sgn * span_px / 2                                  # the edge of the cut, on the frame at the rail depth
        nx = px_at(XL + (ex - 926) * 0.4677, 96)[0]                   # the same line at the near drifts' depth
        F.piece('%s_fir_%d' % (set_name, sgn), snowfir, at_h(snowfir, nx + sgn * 20, 1196, 380), 98, (0.62, 0.64, 0.84), shadow_gap=24, flip=sgn < 0)
        F.piece('%s_rock_%d' % (set_name, sgn), rock_b, at_h(rock_b, px_at(XL + (ex - 926) * 0.4677, -96)[0] + sgn * 40, 1010, 150), -96,
                PROP_T, shadow_gap=14, flip=sgn < 0)
        F.piece('%s_rock2_%d' % (set_name, sgn), rock_s, at_h(rock_s, px_at(XL + (ex - 926) * 0.4677, 40)[0] + sgn * 30, 1060, 120), 40,
                PROP_T, shadow_gap=16, flip=sgn > 0)


# ---- the first creek and its trestle: the trestle carries its own rails (the track row stops either
#      side), its rail on the line; the creek runs under it, the ground cut away there ----
tr, fr, ck = cut('forest_trestle'), cut('forest_trestle_frame'), cut('forest_creek')
F.set = 'creek1'
TWID = (GAP1[1] - GAP1[0]) * 8 / 0.4677 + 60                     # route cm -> frame px at the trestle's depth, a little over
sc = TWID / tr.width
rail_top = 903
F.piece('F28_trestle', tr, [926 - TWID / 2, rail_top - FJ['trestle_rail_y'] * sc, 926 + TWID / 2, rail_top + (tr.height - FJ['trestle_rail_y']) * sc],
        -113.6, (0.78, 0.74, 0.82), shadow_gap=18)
CW = TWID * 1.32
F.piece('F28_creek', ck, [926 - CW / 2, 1100, 926 + CW / 2, 1100 + 1.7 * CW * ck.height / ck.width], -99.5, (0.72, 0.78, 0.98), shadow_gap=10)
gorge_and_banks('creek1', TWID)

# ---- the corkscrew over the second creek: the trestle without its rails, the twisted track over it,
#      popsicle-stick stilts (cut from the North Pole signpost's stick) from the deck up to the track ----
F.set = 'corkscrew'
SPAN = (TW1 - TW0) * 8 / 0.4677
FW = SPAN + 120
fsc = FW / fr.width
deck = 934
F.piece('F29_trestle', fr, [926 - FW / 2, deck, 926 + FW / 2, deck + fr.height * fsc], -116, (0.78, 0.74, 0.82), shadow_gap=18)
CW2 = FW * 1.22
F.piece('F29_creek', ck, [926 - CW2 / 2, deck + fr.height * fsc - 70, 926 + CW2 / 2, deck + fr.height * fsc - 70 + 1.5 * CW2 * ck.height / ck.width],
        -99.5, (0.72, 0.78, 0.98), shadow_gap=10)
gorge_and_banks('corkscrew', FW)
sign = [p for p, o in split(Image.open('cut/u63_np_props.png'))][1]
stick = sign.crop((0, int(sign.height * 0.77), sign.width, sign.height))
stick = stick.crop(stick.getchannel('A').getbbox())
n = 12
for i in range(n):
    d = (TW0 - 1250 + (i + 0.5) * (TW1 - TW0) / n) * 8                 # scene x from the loco's middle
    z = -118
    x, top = px_at(XL + d, z)[0], px_at(XL + d, z, yw=-160.93 + 2 * TWR + 6)[1]
    w = 22
    F.piece('F20_stilt_%d' % i, stick.resize((max(8, int(stick.width * 0.4)), stick.height)), [x - w / 2, top, x + w / 2, deck + 4], z,
            (0.66, 0.62, 0.74), shadow_gap=10, shadow_parent=True, pivot=[x, deck + 4], stilt={'base': deck + 4, 'top': top})

F.sets = {'forest_sign': ['START', 190], 'summit_sign': ['CREST', -30], 'forest_glade': 420, 'forest_stump': 640, 'forest_owl': 1480,
          'creek1': CREEK1, 'corkscrew': CREEK2}
F.twist = {'from': TW0, 'to': TW1, 'R': TWR}
F.dump()
json.dump(dict(F.twist, creeks=[GAP1, GAP2]), open('layers_forest/twist.json', 'w'))
