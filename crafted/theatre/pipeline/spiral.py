# Off the lake: the spiral climb and the high bridge (raw/u83: two peaks, a snow shed, an arched stone
# bridge, a gorge wall). Two parts:
#   the wide shot (drawn by the page in the dark of a page turn, src/theatre/spiral.js): the spiral peak
#     with its painted S-track, the plain peak behind, the snow shed at the top of the track, and a tiny
#     train (our own loco and coach, small) that climbs the track and goes into the shed. Writes
#     layers_spiral/view.json (the pictures and the track's path, in the peak picture's px).
#   the bridge (a set on the line, 'gorge_bridge'): the stone bridge under the rails, the gorge's far
#     wall behind (cliffs rising either side), snowy firs and rocks hiding where the near snow stops.
# Writes layers_spiral/.
import json, os
import numpy as np
from PIL import Image
from comps import split
from craftlib import Layout
from puppetlib import hsv
from hero import XL, px_at

S = Layout('layers_spiral', 'gorge_bridge')
ps = split(Image.open('cut/u83_spiral.png'))
by_o = sorted(ps, key=lambda t: (t[1][1] > 500, t[1][0]))
peaks = next(p for p, o in ps if o[1] < 100 and p.width > 1000)
shed = next(p for p, o in ps if o[0] > 1200 and o[1] < 100)
bridge = next(p for p, o in ps if o[1] > 500 and p.width > 900)
gorge = next(p for p, o in ps if o[1] > 500 and p.width < 700)

# the two peaks touch: part them at the thinnest column between them
a = np.asarray(peaks.getchannel('A')) > 128
col = 520 + int(np.argmin(a[:, 520:820].sum(0)))
plain = peaks.crop((0, 0, col, peaks.height)); plain = plain.crop(plain.getchannel('A').getbbox())
spire = peaks.crop((col, 0, peaks.width, peaks.height)); spire = spire.crop(spire.getchannel('A').getbbox())
# (the plain peak's right slope was behind the other peak's foot on the sheet: it's made whole from its
#  own left half, turned over at the summit)
_pa = np.asarray(plain.getchannel('A')) > 128
_top = int(np.where(_pa.any(1))[0][0])
_sx = int(np.where(_pa[_top:_top + 6].any(0))[0].mean())
_left = plain.crop((0, 0, _sx, plain.height))
plain = Image.new('RGBA', (2 * _sx, plain.height), (0, 0, 0, 0))
plain.alpha_composite(_left, (0, 0)); plain.alpha_composite(_left.transpose(Image.FLIP_LEFT_RIGHT), (_sx, 0))

# the painted track on the spiral peak, from its foot (bottom left) round the two hairpins to the top:
# read off the picture by hand (the snow hides the rails at the bends, so a colour trace breaks there)
W0 = 0.751                                                  # (read at this scale)
WAY = [(5, 345), (60, 337), (120, 328), (180, 318), (240, 307), (300, 296), (350, 285), (395, 272), (425, 260), (437, 250), (428, 242),
       (405, 238), (370, 230), (330, 220), (290, 210), (250, 200), (210, 192), (180, 186), (165, 180), (170, 172), (190, 165), (230, 154),
       (270, 142), (310, 130), (340, 121), (355, 117)]
path = np.array(WAY, np.float32) / W0
k = 2                                                       # smooth, then even steps along it
path = np.array([path[max(0, i - k):i + k + 1].mean(0) for i in range(len(path))])
seg = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
steps = np.linspace(0, seg[-1], 80)
path = np.c_[np.interp(steps, seg, path[:, 0]), np.interp(steps, seg, path[:, 1])]

# the tiny train: our loco and coach, coupled, as on the stage
sc = json.load(open('../scene.json'))
rect = {p['name']: p['rect'] for p in sc['pieces'] if p['name'] in ('loco_body', 'coach_body')}
loco, coach = Image.open('cut/loco_assembled.png'), Image.open('cut/u03_coach.png')
lh = rect['loco_body'][3] - rect['loco_body'][1] if 'loco_body' in rect else 300
ch = rect['coach_body'][3] - rect['coach_body'][1] if 'coach_body' in rect else 260
H = 200
lw, cw = int(loco.width * H / loco.height), int(coach.width * H * ch / lh / coach.height)
chh = int(H * ch / lh)
tiny = Image.new('RGBA', (cw + lw - 10, H), (0, 0, 0, 0))
tiny.alpha_composite(coach.resize((cw, chh), Image.LANCZOS), (0, H - chh))
tiny.alpha_composite(loco.resize((lw, H), Image.LANCZOS), (cw - 10, 0))

os.makedirs('layers_spiral', exist_ok=True)
for n, im in (('view_spire', spire), ('view_plain', plain), ('view_shed', shed), ('view_train', tiny)):
    im.save('layers_spiral/%s.png' % n)
# the plain peak's outline, row by row (the spiral ledge is drawn round it by the page: its left and
# right edge at each height, in the plain picture's px)
pa = np.asarray(plain.getchannel('A')) > 128
outline = []
for y in range(0, plain.height, 4):
    xs_ = np.where(pa[y])[0]
    if len(xs_):
        outline.append([y, int(xs_.min()), int(xs_.max())])
json.dump({'path': path.round(1).tolist(), 'size': list(spire.size), 'plain_size': list(plain.size), 'outline': outline},
          open('layers_spiral/view.json', 'w'))

# ---- the bridge on the line: centred on the set's place (926 on the frame is that route cm at the rails) ----
GAP = 50 * 8 / 0.4677                                       # half the gorge's gap in the near snow (export BRIDGE: 50 route cm), frame px at the rails
FW = 2 * GAP + 120                                          # the bridge spans it, its rocky ends on the edges
bh = FW * bridge.height / bridge.width
S.piece('B70_bridge', bridge, [926 - FW / 2, 903 - 14, 926 + FW / 2, 903 - 14 + bh], -114.6, (0.78, 0.78, 0.86), shadow_gap=20)
# the gorge's far wall: its lowest lip on the ground line behind the bridge, the cliffs rising either side
GW = 1900
gh = GW * gorge.height / gorge.width * 0.62                 # (squashed: the cliffs rise beside the bridge, below the sky's elf flight)
ga = np.asarray(gorge.getchannel('A')) > 128
lip = max(int(np.argmax(ga[:, x])) for x in range(int(0.4 * gorge.width), int(0.6 * gorge.width)))   # the V's floor
gtop = 862 - lip * gh / gorge.height
S.piece('B71_gorge', gorge, [926 - GW / 2, gtop, 926 + GW / 2, gtop + gh], -226, (0.5, 0.54, 0.78), shadow_on=False)
# snowy firs and rocks at the gorge's edges, out in the near snow (where the near drifts stop)
fir, rock = Image.open('cut/forest_tree_snowfir.png'), Image.open('cut/forest_rock_big.png')
for sgn in (-1, 1):
    ex = 926 + sgn * GAP                                    # the cut's edge at the rails; the same line at each depth (hero.px_at)
    nx = px_at(XL + (ex - 926) * 0.4677, 96)[0]
    rx = px_at(XL + (ex - 926) * 0.4677, -96)[0]
    fw_ = 380 * fir.width / fir.height; rw_ = 150 * rock.width / rock.height
    S.piece('B72_fir_%d' % sgn, fir, [nx + sgn * 20 - fw_ / 2, 1196 - 380, nx + sgn * 20 + fw_ / 2, 1196], 98, (0.62, 0.64, 0.84), shadow_gap=24, flip=sgn < 0)
    S.piece('B72_rock_%d' % sgn, rock, [rx + sgn * 40 - rw_ / 2, 1010 - 150, rx + sgn * 40 + rw_ / 2, 1010], -96, (0.6, 0.62, 0.78), shadow_gap=14, flip=sgn < 0)
S.sets = {'gorge_bridge': 3800}
S.dump()
print('spiral: peak', spire.size, 'track points', len(path), 'gorge lip', round(gtop))
