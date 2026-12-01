# The climb (route CLIMB..CREST) and the plunge off its top. Writes layers_climb/.
#   rows:   the felt range far behind; cardboard peaks behind the line; rocks with frozen faces near
#           and behind it
#   tunnel: a cardboard peak the line runs through. Its two stone portals are each cut down the middle
#           of the arch: at the entry the left half stands behind the train and the right half in
#           front, so the train passes in through the arch (and the other way round at the exit); the
#           opening is dark felt behind the train; the peak has the portals cut out of it; icicles hang
#           from each portal's brow
#   summit: the red felt flag at the crest
#   plunge: over the edge the line runs down the sloped trestle into a gorge: the trestle bends to the
#           curving drop (stage.js bendSet), the gorge floor runs along its feet, the far wall of the
#           gorge has icicles along its rim, rocks hide where the ground is cut away
# Pieces on the slope are lifted by the rise of the line from their set's point (rise()).
import json
import numpy as np
from PIL import Image, ImageFilter
from comps import split
from craftlib import Layout
from climbspec import TUNNEL, PLUNGE, PX_PER_CM, rail_top
from hero import XL, px_at

C = Layout('layers_climb', 'climb')
cut = lambda n: Image.open('cut/%s.png' % n)
ROCK_T, PEAK_T, FAR_T = (0.64, 0.66, 0.84), (0.52, 0.57, 0.8), (0.44, 0.48, 0.72)
CLIMBING = {'from': ['CLIMB', 10], 'to': ['CREST', -30]}


def ground(z):
    return 540 + 363 * 910 / (800 - z)


def at_h(img, cx, bottom, h):
    w = h * img.width / img.height
    return [cx - w / 2, bottom - h, cx + w / 2, bottom]


def rise(r, r0):
    """How far (frame px, up) the line at r is above the line at the set's point r0."""
    return (rail_top(r) - rail_top(r0)) * 8 / 0.4677


def felt(w, h, tint=None):
    """Felt laid flat, tiled (from the North Pole frame's felt ground, below its wavy top)."""
    g = Image.open('layers/L10_felt_ground.png').convert('RGBA')
    g = g.crop((0, 30, g.width, g.height))
    out = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height - 2):
        for x in range(0, w, g.width - 2):
            out.alpha_composite(g if (x // g.width + y // g.height) % 2 == 0 else g.transpose(Image.FLIP_LEFT_RIGHT), (x, y))
    return out


# ---- rows along the climb ----
rng_ = cut('range')
C.piece('C40_range', rng_, [-300, ground(-470) + 10 - 2400 * rng_.height / rng_.width, 2100, ground(-470) + 10], -470, FAR_T, shadow_gap=30,
        row={'id': 'C40_range', 'fy': 0.92, 'mirror': True, 'trim': [0.03, 0.03], 'whole': True, 'from': ['CLIMB', -300], 'to': ['EDGE', 200]})
# (the cardboard peaks were cut with straight sides at the bottom; they stand sunk into the stage floor
#  by that much, a little taller, so only their slopes show)
for name, piece, cx, h, k, sink in (('C41_peak_a', 'peak_0', 500, 880, 1.9, 190), ('C41_peak_b', 'peak_2', 1500, 680, 2.7, 80)):
    img = cut(piece)
    C.piece(name, img, at_h(img, cx, ground(-330) + 12 + sink, h), -330, PEAK_T, shadow_gap=26,
            row=dict(CLIMBING, id=name, fy=0.97, whole=True, overlap=-k))


def near(name, img, cx, h, z, k):
    C.piece(name, img, at_h(img, cx, 1012 + (z - 62) * 1.2, h), z, ROCK_T, shadow_gap=18, row=dict(CLIMBING, id=name, fy=1, whole=True, overlap=-k))


def back(name, img, cx, h, z, k):
    C.piece(name, img, at_h(img, cx, ground(z) + 10, h), z, ROCK_T, shadow_gap=14, row=dict(CLIMBING, id=name, fy=1, whole=True, overlap=-k))


rocks = [cut('ice_rock_%d' % i) for i in range(8)]
near('C42_rock_0', rocks[0], 380, 150, 70, 5.3)
near('C42_rock_3', rocks[3], 1250, 96, 64, 7.1)
near('C42_rock_5', rocks[5], 820, 110, 66, 9.7)
back('C42_rock_1', rocks[1], 1500, 120, -150, 4.1)
back('C42_rock_4', rocks[4], 700, 100, -146, 6.3)
back('C42_rock_6', rocks[6], 200, 130, -160, 8.3)
back('C42_rock_2', rocks[2], 1100, 150, -176, 11.7)


def deepen(img, px):
    """A strip of felt carried on down by px: each column's lowest opaque run continued with the felt
    above it (mirrored), so the strip has no bottom edge to show."""
    a = np.asarray(img.convert('RGBA'))
    H, W = a.shape[:2]
    out = np.zeros((H + px, W, 4), np.uint8); out[:H] = a
    op = a[..., 3] > 200
    for x in range(W):
        ys = np.where(op[:, x])[0]
        if not len(ys) or ys.max() < H - 3:
            continue
        top = ys.min(); band = a[top:H, x]
        reps = np.concatenate([band[::-1], band] * (px // max(1, 2 * len(band)) + 1))[:px]
        out[H:, x] = reps; out[H:, x, 3] = a[H - 1, x, 3]
    return Image.fromarray(out)

# ---- the tunnel ----
C.set = 'tunnel'
portal, hole = cut('portal'), Image.open('parts/portal_hole.png')
SC = 400 / (portal.height - 172)                       # the opening (from its top at 172 down) a little taller than the loco
PW, PH = portal.width * SC, portal.height * SC
D = (TUNNEL[1] - TUNNEL[0]) * PX_PER_CM                # entry to exit, frame px
up = rise(TUNNEL[1], TUNNEL[0])
hx = np.where(np.asarray(hole) > 0)[1]
split_x = int((hx.min() + hx.max()) / 2)               # down the middle of the arch
dark = felt(portal.width, portal.height)
dk = np.asarray(dark).copy(); dk[..., 3] = np.asarray(hole.filter(ImageFilter.MaxFilter(7)))
dark = Image.fromarray(dk)


def portal_at(tag, cx, bottom, flip):
    img, d = (portal.transpose(Image.FLIP_LEFT_RIGHT), dark.transpose(Image.FLIP_LEFT_RIGHT)) if flip else (portal, dark)
    sx = portal.width - split_x if flip else split_x
    x0, y0 = cx - PW / 2, bottom - PH
    lft, rgt = img.crop((0, 0, sx, img.height)), img.crop((sx, 0, img.width, img.height))
    # the train runs in front of the near pier (the one it comes from), into the dark of the opening,
    # and behind the far pier into the mountain: the near pier stands behind the rails, the far one in
    # front of the train. Way in: the near pier is the left one; way out (flipped): the right one.
    zl, zr = (-105, -114.5) if flip else (-114.5, -105)
    C.piece('P40_%s_l' % tag, lft, [x0, y0, x0 + sx * SC, bottom], zl, ROCK_T, shadow_gap=10)
    C.piece('P40_%s_r' % tag, rgt, [x0 + sx * SC, y0, x0 + PW, bottom], zr, ROCK_T, shadow_gap=10)
    C.piece('P40_%s_dark' % tag, d, [x0, y0, x0 + PW, bottom], -116, (0.16, 0.17, 0.28), shadow_on=False)
    C.piece('P40_%s_shade' % tag, d, [x0, y0, x0 + PW, bottom], -107.5, (0.1, 0.11, 0.2), shadow_on=False, opacity=0.82)
    ic = cut('icicles_b')
    iw = PW * 0.86
    C.piece('P40_%s_icicles' % tag, ic, [cx - iw / 2, y0 + 26, cx + iw / 2, y0 + 26 + iw * ic.height / ic.width], -104.9, (0.86, 0.9, 1.0), shadow_gap=8)
    return [x0, y0, x0 + PW, bottom], img, (hole.transpose(Image.FLIP_LEFT_RIGHT) if flip else hole)


ent, ent_img, ent_hole = portal_at('in', 926, 922, False)
ext, ext_img, ext_hole = portal_at('out', 926 + D, 922 - up, True)
# the peak the line runs through, with both portals cut out of it
pk = cut('peak_1').convert('RGBA')
MW = D + PW * 0.75
MH = MW * pk.height / pk.width
mrect = [926 - PW * 0.38, 980 - up / 2 - MH, 926 - PW * 0.38 + MW, 980 - up / 2]
mk = Image.new('L', pk.size, 255)
for rect, img, hl in ((ent, ent_img, ent_hole), (ext, ext_img, ext_hole)):
    sil = Image.fromarray(np.maximum(np.asarray(img.getchannel('A')), np.asarray(hl))).filter(ImageFilter.MinFilter(5))   # its stone and its opening
    w_ = int((rect[2] - rect[0]) / MW * pk.width); h_ = int((rect[3] - rect[1]) / MH * pk.height)
    sil = sil.resize((w_, h_))
    ox = int((rect[0] - mrect[0]) / MW * pk.width); oy = int((rect[1] - mrect[1]) / MH * pk.height)
    cutout = Image.new('L', pk.size, 0); cutout.paste(sil, (ox, oy))
    mk = Image.fromarray(np.minimum(np.asarray(mk), 255 - np.asarray(cutout)).astype(np.uint8))
pa = np.asarray(pk).copy(); pa[..., 3] = np.minimum(pa[..., 3], np.asarray(mk))
# only the part that is ever on screen: a piece is cast from the hero camera at its middle row, and the
# camera's slight tilt shifts a very tall piece's foot sideways (away from the portals cut out of it)
top = -300
ty = int((top - mrect[1]) / MH * pk.height)
mtn = Image.fromarray(pa).crop((0, ty, pk.width, pk.height))
# behind the peak, in front of the train: felt over the train's whole band between the two openings,
# rising with the line, so no notch in the peak's outline lets the train show through
ow = (hx.max() - hx.min()) * SC / 2
fl0, fl1 = 926 + ow, 926 + D - ow
C.piece('P41_fill', felt(int(fl1 - fl0), 560), [fl0, 400, fl1, 960], -106.5, (0.34, 0.38, 0.6), shadow_on=False, bend={'slope': 0})
C.piece('P41_mountain', mtn, [mrect[0], mrect[1] + ty * MH / pk.height, mrect[2], mrect[3]], -106, PEAK_T, shadow_gap=12)

# ---- the summit: the red felt flag ----
C.set = 'summit_flag'
fl = cut('flag')
mound = cut('forest_rock_big2')                       # planted in a snowy rock by the line, at the top
mr = at_h(mound, 1560, 1078, 150)
C.piece('C43_flag_rock', mound, mr, 78, ROCK_T, shadow_gap=18)
fr = at_h(fl, 1530, mr[1] + 40, 360)
C.piece('C43_flag', fl, fr, 77, (0.86, 0.82, 0.9), shadow_gap=16, shadow_parent=True,
        pivot=[fr[0] + 0.1 * (fr[2] - fr[0]), fr[3]], anim={'sway': {'phase': 0.7}})

# ---- the plunge: the sloped trestle down off the crest, its gorge ----
C.set = 'plunge'
rc = (PLUNGE[0] + PLUNGE[1]) / 2
CJ = json.load(open('parts/climb.json'))
tr = cut('plunge_trestle')
TW, TH = tr.size
Wf = (PLUNGE[1] - PLUNGE[0]) * PX_PER_CM + 30
sc = Wf / TW
rail0, slope = CJ['rail']
fa, fb = CJ['feet']
x0 = 926 - Wf / 2
y0 = 903 - (rail0 + slope * TW / 2) * sc
BEND = {'slope': -slope}                                # the line it was drawn along: down to the right at its own slope
C.piece('P42_trestle', tr, [x0, y0, x0 + Wf, y0 + TH * sc], -113.6, (0.78, 0.74, 0.82), shadow_gap=18, bend=BEND)
# the gorge floor along its feet, felt with cotton heaped on the edge
FX0, FX1 = x0 - 120, x0 + Wf + 120
fw, fh = int(FX1 - FX0), 900
floor = felt(fw, fh)
m = np.zeros((fh, fw), np.uint8)
for x in range(fw):
    xi = (FX0 + x - x0) / sc
    m[max(0, int(y0 + (fa + fb * xi) * sc - (y0 + fa * sc - 160)) + 4):, x] = 255     # top: the feet line
ftop = y0 + fa * sc - 160
ends = np.clip(np.minimum(np.arange(fw), fw - 1 - np.arange(fw)) / 110.0, 0, 1)      # feathered ends, no square cut
m = (m.astype(np.float32) * ends[None, :]).astype(np.uint8)
fl_ = np.asarray(floor).copy(); fl_[..., 3] = np.minimum(fl_[..., 3], m); floor = Image.fromarray(fl_)
puffs = [Image.open('cut/cotton_%d.png' % i) for i in (2, 3, 4, 5)]
for i, x in enumerate(range(0, fw, 46)):
    xi = (FX0 + x - x0) / sc
    yy = int(y0 + (fa + fb * xi) * sc - ftop)
    p = puffs[i % 4]; p = p.resize((90, int(90 * p.height / p.width)))
    floor.alpha_composite(p, (max(0, x - 45), max(0, yy - p.height // 2 - 6)))
C.piece('P43_gorge_floor', floor, [FX0, ftop, FX1, ftop + fh], -99, (0.4, 0.43, 0.68), shadow_on=False, bend=BEND)   # the gorge's floor, in shadow
# the far wall of the gorge (the ground behind it follows the line), icicles along its rim
WX0, WX1 = x0 - 320, x0 + Wf + 320
rim = ground(-200) + 36                                  # the far rim follows the line, a little below the deck
wall = felt(int(WX1 - WX0), 1300)
C.piece('P43_gorge_wall', wall, [WX0, rim, WX1, rim + 1300], -200, (0.5, 0.53, 0.78), shadow_on=False, bend={'slope': 0})
ic = cut('icicles_a')
C.piece('P43_gorge_icicles', ic, [WX0 + 60, rim - 18, WX1 - 60, rim - 18 + (WX1 - WX0 - 120) * ic.height / ic.width], -199,
        (0.9, 0.94, 1.0), shadow_gap=10, bend={'slope': 0})
# the banks: where the ground is cut away, rocks with frozen faces and a snowbound fir hide the cut
snowfir = cut('forest_tree_snowfir')
for sgn, r_edge, big in ((-1, PLUNGE[0], cut('forest_rock_big2')), (1, PLUNGE[1], cut('forest_rock_mid2'))):
    ex = 926 + (r_edge - rc) * PX_PER_CM
    lift = rise(r_edge, rc)
    deep = (fa + fb * ((ex - x0) / sc)) * sc + y0 - 903     # the gorge's depth there
    C.piece('P44_bank_rock_%d' % sgn, big, at_h(big, ex + sgn * 30, 903 - lift + deep + 30, deep + 120), -96, ROCK_T, shadow_gap=14, flip=sgn > 0)
    nx = px_at(XL + (ex - 926) * 0.4677, 96)[0]
    C.piece('P44_bank_fir_%d' % sgn, snowfir, at_h(snowfir, nx + sgn * 40, 1330 - lift * 1.15, 520), 98, (0.62, 0.64, 0.84), shadow_gap=24, flip=sgn < 0)
    dr = deepen(cut('felt_drift_%d' % (2 if sgn < 0 else 1)), 260)   # a felt drift close to the lens over the cut snow
    dw = 760                                                          # (its felt carried on down past the frame's foot)
    C.piece('P44_bank_drift_%d' % sgn, dr, [nx - dw / 2 + sgn * 120, 1010 - lift * 1.1, nx + dw / 2 + sgn * 120, 1010 - lift * 1.1 + dw * dr.height / dr.width],
            100, (0.74, 0.75, 0.92), shadow_gap=26, flip=sgn > 0)
    C.piece('P44_bank_rock2_%d' % sgn, cut('forest_rock_small2'), at_h(cut('forest_rock_small2'), px_at(XL + (ex - 926) * 0.4677, 40)[0] + sgn * 30, 1060 - lift * 1.08, 110), 40,
            ROCK_T, shadow_gap=16, flip=sgn > 0)

C.sets = {'tunnel': TUNNEL[0], 'summit_flag': 'CREST', 'plunge': rc}
C.dump()
