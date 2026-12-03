# The departure set: the town's station on the hero frame, as the ride's first scene. The train stands
# where it stands in the North Pole frame (same rects), so the set is that frame's mirror at the start
# of the line: the felt station with its name board behind the platform, the town's houses beyond,
# the three travellers by the door with their luggage, a clock post, a post box in the snow.
# Writes layers_depart/ (run after prep.py: it borrows the platform, deck, fence and felt trees).
import json
from PIL import Image
from craftlib import Layout, deck_y, DECK_Y, DECK_Z

D = Layout('layers_depart', 'depart')
cut = lambda n: Image.open('cut/%s.png' % n)
lay = lambda n: Image.open('layers/%s.png' % n)
PEOPLE_TINT = (0.92, 0.88, 0.92)

# ---- the town beyond: four houses at the forest's edge, their roofs above the train ----
HOUSES = [(0, 18, 548, -330), (1, 250, 572, -334), (2, 506, 540, -338), (3, 742, 556, -342)]   # piece, x0, height, z
for i, x0, h, z in HOUSES:
    img = cut('house_%d' % i)
    w = h * img.width / img.height
    D.piece('D04_house_%d' % i, img, [x0, 905 - h, x0 + w, 905], z, (0.5, 0.52, 0.74), core=(210, 196, 170), glow='house', shadow_gap=26)

# ---- the station: the felt station with the name board, its base on the deck ----
st = cut('u10_depart_station')
SX0, SX1 = 1004, 1892
SB = deck_y(-200) + 3                                   # its foot on the platform deck at its own depth (it was 858, under the deck: the wall showed below the planks from a low camera)
sh = (SX1 - SX0) * st.height / st.width
e = D.piece('D06_station', st, [SX0, SB - sh, SX1, SB], -200, (0.86, 0.8, 0.86), core=(160, 120, 80), glow='station', shadow_gap=40)
e['stand'] = True                                       # (the page sets its foot on the deck itself, so the two can't drift apart)

# ---- the platform: the North Pole's corrugated strip, run the length of the train, and its deck ----
plat = lay('L07_platform')
D.piece('D07_platform_a', plat, [-140, DECK_Y, 900, 931], DECK_Z, (0.74, 0.66, 0.7), shadow_on=False)
D.piece('D07_platform_b', plat, [880, DECK_Y, 1960, 931], DECK_Z - 0.01, (0.74, 0.66, 0.7), shadow_on=False, flip=True)
D.entry({'name': 'D07b_deck', 'img': D.save('D07b_deck', lay('L07b_deck')), 'floor': True, 'x0': -140, 'x1': 1960,
         'y': DECK_Y, 'xa': 1450, 'zf': DECK_Z, 'zb': -212, 'z': -199, 'tint': [0.7, 0.62, 0.66]})

# ---- the travellers by the station door, waiting with their luggage ----
TR = json.load(open('parts/travellers.json'))


def traveller(who, cx, height, z):
    img = cut(who)
    rig = TR[who]
    body_w = Image.open('parts/%s_body.png' % who).width
    sc = height / img.height
    x0 = cx - (rig['offset'][0] + body_w / 2) * sc
    feet = deck_y(z)
    e = D.piece('D08p_' + who, img, [x0, feet - img.height * sc, x0 + img.width * sc, feet], z, PEOPLE_TINT, shadow_gap=38)
    e['stand'] = True


# (only kids ride this train, so no grown-ups on the platform: the 4 children are laid out by export,
#  right of the name board. traveller() stays for the pictures' rigs.)
D.stand('D08q_clock', cut('dprop_clock'), 1222, 334, -161, gap=30)
# the luggage trolley and the little tree under the name board (it's 1327-1574 on the frame, its foot at
# 666): short enough to clear it, and set back by the station wall so the camera's moves don't slide them
# up over it
D.stand('D08q_trolley', cut('dprop_trolley'), 1405, 118, -187, gap=14)
D.stand('D08q_tree', cut('dprop_xmas_tree'), 1505, 118, -188, gap=16, glow='bulbs')

# ---- the near snow: a post box out in the drifts, the fence, the felt trees framing the scene ----
pb = cut('dprop_postbox')
D.piece('D10f_postbox', pb, [1520, 1082 - 218, 1520 + 218 * pb.width / pb.height, 1082], 93, (0.66, 0.62, 0.78), shadow_gap=25)
fence = lay('L10f_fence')
D.piece('D10f_fence', fence, [240, 1072 - 470 * fence.height / fence.width, 710, 1072], 95, (0.6, 0.6, 0.76), shadow_gap=25, flip=True)
fa, fb = lay('L11_fg_tree_left'), lay('L11_fg_tree_right')
D.piece('D11_fg_tree_left', fa, [-560, 330, -560 + 900 * fa.width / fa.height, 1230], 150, (0.34, 0.4, 0.56), shadow_gap=60)
D.piece('D11_fg_tree_right', fb, [1930, 420, 1930 + 800 * fb.width / fb.height, 1220], 150, (0.34, 0.4, 0.56), shadow_gap=60)

D.glows({
    'house': None,
    'station': [(0.15, 0.6, 0.28, 0.88), (0.72, 0.6, 0.85, 0.88), (0.22, 0.32, 0.30, 0.47), (0.71, 0.32, 0.79, 0.47)],
    'bulbs': [(0.05, 0.1, 0.95, 0.75)],
}, vmin={'house': 0.94, 'bulbs': 0.9}, smin={'house': 0.3}, gmin={'house': 0.72})
D.dump()
