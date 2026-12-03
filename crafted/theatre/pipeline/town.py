# The North Pole town (route CITY..STOP), the last stretch before the station. Three sets, all far
# enough back along the line to stay out of the approved arrival frame:
#   np_town      the town's four houses and the big decorated tree, lit windows and bulbs
#   np_workshop  Santa's workshop (its board lettered by lettering.py), four elves on the snow in
#                front of it who wave and hop as the train goes by, the signpost and the candy-cane
#                fence in the near snow
#   np_pole      the striped North Pole marker close to the lens, as the caption says so
# Writes layers_town/.
import json, os
import numpy as np
from PIL import Image
from comps import split
from craftlib import Layout

N = Layout('layers_town', 'np_town')
cut = lambda n: Image.open('cut/%s.png' % n)
SNOW_T, HOUSE_T, PEOPLE_T = (0.62, 0.62, 0.8), (0.58, 0.58, 0.8), (0.92, 0.88, 0.92)


def at_h(img, cx, bottom, h):
    w = h * img.width / img.height
    return [cx - w / 2, bottom - h, cx + w / 2, bottom]


def ground(z):
    """The snow at rail height on the hero frame at depth z (the track's ground plane)."""
    return 540 + 363 * 910 / (800 - z)


# ---- the town: four houses and the tree ----
houses = [p for p, o in split(cut('u60_np_houses'))]
for i, (cx, h, z) in enumerate(((470, 430, -342), (820, 420, -346), (1170, 424, -350), (1530, 480, -354))):
    N.piece('N60_house_%d' % i, houses[i], at_h(houses[i], cx, 908, h), z, HOUSE_T, core=(200, 180, 150), glow='house', shadow_gap=26)
tree = cut('u64_np_tree')
N.piece('N64_tree', tree, at_h(tree, 1840, ground(-300) + 10, 520), -300, (0.8, 0.8, 0.9), glow='bulbs', shadow_gap=24)

# ---- the workshop, its elves, the signpost and the fence ----
N.set = 'np_workshop'
ws = cut('u61_workshop')
WSB = ground(-270) + 2                                    # (its cardboard base on the snow: lower, the floor cut off its doors)
N.piece('N61_workshop', ws, [1080, WSB - 800 * ws.height / ws.width, 1880, WSB], -270, (0.82, 0.78, 0.86), core=(170, 120, 80),
        glow='workshop', shadow_gap=30)
EL = json.load(open('parts/elves.json'))


def elf(who, cx, height, z):
    img = cut(who)
    rig = EL[who]
    bw = Image.open('parts/%s_body.png' % who).width
    sc = height / img.height
    x0 = cx - (rig['offset'][0] + bw / 2) * sc
    feet = ground(z) + 4
    N.piece('N62p_' + who, img, [x0, feet - img.height * sc, x0 + img.width * sc, feet], z, PEOPLE_T, shadow_gap=24)


elf('elf_wink', 1250, 196, -172)
elf('elf_jolly', 1430, 204, -170)
elf('elf_girl', 1610, 206, -168)
elf('elf_dreamy', 1790, 192, -166)
post, sign, fence = [p for p, o in split(cut('u63_np_props'))]
N.piece('N63_signpost', sign, at_h(sign, 560, 1094, 330), 98, SNOW_T, shadow_gap=26)
N.piece('N63_fence', fence, at_h(fence, 1470, 1088, 240), 94, SNOW_T, shadow_gap=24)

# ---- the North Pole itself ----
N.set = 'np_pole'
N.piece('N63_pole', post, at_h(post, 1640, 1140, 600), 118, (0.72, 0.7, 0.86), shadow_gap=40)

# ---- the end of the line: past the station, the buffer, the giant tree, the town's elves around it
#      (all off the approved frame to the right; the camera finds them when the town celebrates) ----
N.set = 'np_finale'
N.piece('N64_giant_tree', tree, at_h(tree, 2560, ground(-420) + 2, 1500), -420, (0.84, 0.84, 0.94), glow='bulbs', shadow_on=False)   # no shadow thrown on the sky
N.piece('N63_buffer', fence, at_h(fence, 2140, ground(-112) + 26, 170), -111, SNOW_T, shadow_gap=16)   # the end of the line
# (the elves stand either side of Santa's sleigh, which waits under the tree with its team harnessed)
for i, (who, cx, z) in enumerate((('elf_girl', 1965, -150), ('elf_jolly', 2115, -146), ('elf_dreamy', 3175, -148), ('elf_wink', 3340, -144))):
    img = cut(who)
    rig = EL[who]
    bw = Image.open('parts/%s_body.png' % who).width
    h = 214
    sc = h / img.height
    x0 = cx - (rig['offset'][0] + bw / 2) * sc
    feet = ground(z) + 4
    N.piece('N62f_' + who, img, [x0, feet - img.height * sc, x0 + img.width * sc, feet], z, PEOPLE_T, shadow_gap=24)

# ---- Santa's sleigh, waiting under the giant tree with two caribou harnessed to it (raw/u73) ----
#   the body, its runners underneath, the tufted seat back behind (Santa will sit between), the lantern on
#   the front; each caribou with a band of bells round its middle, a trace from the sleigh to the near
#   one, a rein from the seat to its head
import math
SL = {}
for p, o in split(cut('u73_sleigh'), min_cells=60):
    SL[min({'body': (5, 108), 'runners': (18, 689), 'seatback': (324, 8), 'lantern': (772, 5), 'collar': (1160, 17), 'band': (1118, 237),
            'rein': (1010, 456), 'rein2': (1016, 529), 'trace': (1016, 617), 'trace2': (1016, 694), 'bells': (1010, 793)}.items(),
           key=lambda kv: abs(kv[1][0] - o[0]) + abs(kv[1][1] - o[1]))[0]] = p
SLEIGH_T = (0.86, 0.84, 0.92)
sz = -205
body, run = SL['body'], SL['runners']
k = 330 / body.width                                       # the sleigh's body 330 frame px long
bx0, bfoot = 2330, ground(sz) + 2
rh = run.height * k
by1 = bfoot - rh * 0.62                                   # the body sits on the runners' struts
B = [bx0, by1 - body.height * k, bx0 + body.width * k, by1]
SLEIGH = {'parent': 'N65_sleigh'}                           # (everything in the sleigh and its team flies with it)
N.piece('N65_seatback', SL['seatback'], [bx0 + body.width * k * 0.25, B[1] + body.height * k * 0.02, bx0 + body.width * k * 0.25 + SL['seatback'].width * k * 0.9,
        B[1] + body.height * k * 0.02 + SL['seatback'].height * k * 0.9], sz - 3, SLEIGH_T, shadow_gap=10, **SLEIGH)
N.piece('N65_runners', run, [bx0 + 4, bfoot - rh, bx0 + 4 + run.width * k, bfoot], sz - 0.5, SLEIGH_T, shadow_gap=14, **SLEIGH)
N.piece('N65_sleigh', body, B, sz, SLEIGH_T, shadow_gap=16)
ln = SL['lantern']
lk = body.height * k * 0.62 / ln.height
lx, ly = B[2] - body.width * k * 0.12, B[1] + body.height * k * 0.38    # its bracket on the sleigh's front curl
N.piece('N65_lantern', ln, [lx - ln.width * lk * 0.1, ly - ln.height * lk * 0.55, lx + ln.width * lk * 0.9, ly + ln.height * lk * 0.45], sz + 1, SLEIGH_T,
        glow='lantern', shadow_gap=10, **SLEIGH)
# the team: two caribou side by side, the far one a little behind and up
_folk = split(cut('u53_tundra_folk'))                        # the tundra's caribou (tundra.py's deer 0 and 1)
car = [_folk[0][0], _folk[2][0]]
for i, (cx, cz, img) in enumerate(((2860, sz + 4, car[0]), (2905, sz - 14, car[1]))):
    if img is None:
        continue
    h = 205 if i == 0 else 196
    r = at_h(img, cx, ground(cz) + 4, h)
    name = 'N65_caribou_%d' % i
    N.piece(name, img, r, cz, (0.86, 0.84, 0.9), shadow_gap=18, anim={'bob': {'phase': 0.8 + i * 1.9}}, **SLEIGH)
    # a band of bells round its middle (five of the strip's bells, stood upright)
    bells = SL['bells'].crop((0, 0, round(SL['bells'].width * 0.43), SL['bells'].height)).rotate(90, expand=True, resample=Image.BICUBIC)
    bh = (r[3] - r[1]) * 0.36
    bw = bh * bells.width / bells.height
    gx = r[0] + (r[2] - r[0]) * 0.44
    gy = r[1] + (r[3] - r[1]) * 0.36
    N.piece('N65_bells_%d' % i, bells, [gx - bw / 2, gy, gx + bw / 2, gy + bh], cz + 0.5, (0.9, 0.88, 0.9), shadow_gap=6, parent=name)
    if i == 0:
        NEAR = (r, gx, gy, bh)


def strap(name, img, p0, p1, thick, z):
    """A strap or rein laid from p0 to p1 (frame px): the strip scaled to the distance and turned."""
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    im = img.resize((max(4, round(L)), max(3, round(thick))), Image.LANCZOS)
    ang = -math.degrees(math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
    im = im.rotate(ang, expand=True, resample=Image.BICUBIC)
    cx, cy = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    N.piece(name, im, [cx - im.width / 2, cy - im.height / 2, cx + im.width / 2, cy + im.height / 2], z, SLEIGH_T, shadow_gap=8, **SLEIGH)


if car[0] is not None:
    r, gx, gy, bh = NEAR
    strap('N65_trace', SL['trace'], (B[2] - 18, B[1] + (B[3] - B[1]) * 0.66), (gx - 4, gy + bh * 0.62), 9, sz + 3)
    strap('N65_rein', SL['rein'], (B[0] + (B[2] - B[0]) * 0.42, B[1] + (B[3] - B[1]) * 0.28), (r[0] + (r[2] - r[0]) * 0.86, r[1] + (r[3] - r[1]) * 0.33), 7, sz + 6)

# ---- Santa: standing by his sleigh's front, waving; and (hidden till he hops in) sitting in it with the
#      reins and his bell. His sack waits open behind the seat; the elves' toys in a pile by them. ----
SJ = json.load(open('parts/santa.json'))
KS = 290 / SJ['stand']['size'][1]                          # Santa stands 290 frame px tall
SANTA_T = (0.92, 0.88, 0.92)
Bw, Bh = B[2] - B[0], B[3] - B[1]


def santa_arm(name, which, body_rect, stud, z, parent, hidden=False, rest=0):
    img = Image.open('parts/santa_arm_%s.png' % which)
    p = SJ['arm_' + which]['pin']
    sx, sy = body_rect[0] + stud[0] * KS, body_rect[1] + stud[1] * KS
    ax, ay = sx - p[0] * KS, sy - p[1] * KS
    N.piece(name, img, [ax, ay, ax + img.width * KS, ay + img.height * KS], z, SANTA_T, shadow_gap=6, shadow_parent=True, parent=parent,
            pivot=[sx, sy], santa={'arm': which, 'hidden': hidden, 'rest': rest})


st = Image.open('parts/santa_stand_body.png')
sfeet, scx, szs = ground(-190) + 4, 2702, -190
SR = [scx - st.width * KS / 2, sfeet - st.height * KS, scx + st.width * KS / 2, sfeet]
N.piece('N66_santa_stand', st, SR, szs, SANTA_T, shadow_gap=20, shadow_parent=True, pivot=[scx, sfeet], santa={'pose': 'stand'})
santa_arm('N66_santa_stand_reach', 'reach', SR, SJ['stand']['L'], szs + 0.02, 'N66_santa_stand', rest=-8)
santa_arm('N66_santa_stand_wave', 'wave', SR, SJ['stand']['R'], szs + 0.03, 'N66_santa_stand')
sit = Image.open('parts/santa_sit_body.png')
sw_, sh_ = sit.width * KS, sit.height * KS
belt = B[1] + 0.34 * Bh                                  # (high enough that his arms, the reins and the bell clear the side)
TR = [B[0] + 0.56 * Bw - 0.42 * sw_, belt - 0.49 * sh_, 0, 0]
TR[2], TR[3] = TR[0] + sw_, TR[1] + sh_
N.piece('N66_santa_sit', sit, TR, sz - 1.2, SANTA_T, shadow_gap=6, shadow_parent=True, parent='N65_sleigh', pivot=[(TR[0] + TR[2]) / 2, TR[3]],
        santa={'pose': 'sit'})
santa_arm('N66_santa_sit_reins', 'reins', TR, SJ['sit']['L'], sz - 1.1, 'N66_santa_sit')
santa_arm('N66_santa_sit_bell', 'bell', TR, SJ['sit']['R'], sz - 1.05, 'N66_santa_sit', rest=-10)
santa_arm('N66_santa_sit_wave', 'wave', TR, SJ['sit']['R'], sz - 1.04, 'N66_santa_sit', hidden=True)
for n in ('open', 'closed'):
    sk = cut('toy_sack_' + n)
    w = 128
    h = w * sk.height / sk.width
    cx, bot = B[0] + 0.35 * Bw, B[1] + 0.63 * Bh
    N.piece('N66_sack_' + n, sk, [cx - w / 2, bot - h, cx + w / 2, bot], sz - 1.5 - (0.05 if n == 'open' else 0), (0.9, 0.86, 0.86), shadow_gap=6,
            shadow_parent=True, parent='N65_sleigh', santa={'sack': n})
# the toys, in a pile on the snow between the elves and the sleigh (each tossed into the sack in turn)
TOYS = [('horse', 2232, 100, -150), ('bear', 2318, 100, -150), ('gift_0', 2396, 70, -150),
        ('drum', 2196, 70, -142), ('doll', 2270, 90, -142), ('jack', 2350, 90, -142),
        ('ball', 2180, 60, -134), ('gift_1', 2238, 58, -134), ('top', 2296, 66, -134), ('boat', 2360, 70, -134), ('gift_4', 2424, 52, -134)]
for i, (n, cx, h, z) in enumerate(TOYS):
    img = cut('toy_' + n)
    # (on the snow at their own depth: src/theatre/stage.js heights())
    N.piece('N67_toy_' + n, img, at_h(img, cx, ground(z) + 1, h), z + i * 0.01, (0.9, 0.88, 0.92), shadow_gap=8, shadow_parent=True,
            santa={'toy': i})

# ---- the surprise on the tundra: an elf taking Santa's sleigh out for a test flight (before Santa needs
#      it: it's parked under the giant tree when the train gets in). The same pieces as the sleigh
#      above, with the jolly elf in Santa's seat and no sack, glued into one small card; it flies in
#      front of the far mountains (its shadow on them), behind the trees and the hills, and the ride
#      flies it across, loop-the-loop and all (theatre/ride.js skyRide). It follows the camera, like
#      the aurora. ----
FLYBY = ['N65_caribou_1', 'N65_bells_1', 'N65_seatback', 'elf', 'N65_runners', 'N65_sleigh', 'N65_lantern', 'N65_trace', 'N65_caribou_0',
         'N65_bells_0', 'N65_rein']
_e = {e['name']: e for e in N.L}
FW = 460                                                   # 460 frame px across, up in the sky (its path: ride.js)
for _who in ('elf_jolly', 'elf_wink', 'elf_girl', 'elf_dreamy'):   # a different elf at the reins each ride
    _elf = Image.open('cut/%s.png' % _who)
    _eh = (TR[3] - TR[1]) * 0.98                               # in Santa's seat, sat down behind the sleigh's side
    _ew = _eh * _elf.width / _elf.height
    _ecx = (TR[0] + TR[2]) / 2
    _e['elf'] = {'name': 'elf', 'im': _elf, 'rect': [_ecx - _ew / 2, belt + 0.46 * Bh - _eh, _ecx + _ew / 2, belt + 0.46 * Bh], 'z': sz - 1.2, 'tint': list(SANTA_T)}
    _parts = sorted((_e[n] for n in FLYBY if n in _e), key=lambda e: (e['z'], FLYBY.index(e['name'])))
    _x0 = min(e['rect'][0] for e in _parts); _y0 = min(e['rect'][1] for e in _parts)
    _x1 = max(e['rect'][2] for e in _parts); _y1 = max(e['rect'][3] for e in _parts)
    comp = Image.new('RGBA', (int(_x1 - _x0) + 8, int(_y1 - _y0) + 8), (0, 0, 0, 0))
    for e in _parts:
        im = (e['im'] if e.get('im') else Image.open(os.path.join(N.dir, e['img']))).convert('RGBA')
        r = e['rect']
        im = im.resize((max(1, round(r[2] - r[0])), max(1, round(r[3] - r[1]))), Image.LANCZOS)
        t = np.array(e['tint'], np.float32) / np.array(SLEIGH_T, np.float32)   # (each piece's own tint, relative to the card's)
        a = np.asarray(im).astype(np.float32); a[..., :3] *= t
        comp.alpha_composite(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'), (round(r[0] - _x0) + 4, round(r[1] - _y0) + 4))
    comp = comp.crop(comp.getchannel('A').getbbox())
    FH = FW * comp.height / comp.width
    N.piece('N68_sky_sleigh_' + _who[4:], comp, [960 - FW / 2, 300 - FH / 2, 960 + FW / 2, 300 + FH / 2], -600, SLEIGH_T, shadow_gap=30, shadow_parent=True,
            row={'ax': 1, 'ay': 1, 'flyby': True}, pivot=[960, 300])

# ---- the hidden elf: each ride he hides behind a different tree in the forest, peeking out now and
#      then; a tap finds him (theatre/ride.js peekElf). Laid out at the frame's middle; the ride puts
#      him behind a tree of the forest's F21_fir row ----
_pk = Image.open('cut/elf_wink.png')
_ph = 150
N.piece('N69_peek_elf', _pk, at_h(_pk, 960, ground(-196) + 6, _ph), -196, (0.86, 0.84, 0.92), shadow_gap=10, shadow_parent=True,
        row={'peek': True}, pivot=[960, ground(-196) + 6])

N.glows({'lantern': [(0.45, 0.3, 0.95, 0.95)], 'house': None, 'bulbs': [(0.1, 0.12, 0.9, 0.78)],
         'workshop': [(0.142, 0.658, 0.281, 0.827), (0.721, 0.658, 0.85, 0.827), (0.433, 0.17, 0.569, 0.357)]},
        vmin={'house': 0.9, 'bulbs': 0.85, 'workshop': 0.86, 'lantern': 0.85}, gmin={'house': 0.7, 'bulbs': 0.6, 'workshop': 0.6, 'lantern': 0.6},
        smin={'house': 0.35})            # lit vellum is a saturated yellow; cream walls and icing are not
N.sets = {'np_town': ['CITY', 30], 'np_workshop': ['CITY', 140], 'np_pole': ['CITY', 168], 'np_finale': 'STOP'}
N.dump()
