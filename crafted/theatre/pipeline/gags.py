# The gags (raw/u84: a felt top hat, a carrot nose, a red mitten, a snowy owl with its wings spread, a
# penguin in a conductor's cap), set into the stage (theatre/ride.js runs them):
#   the lake's snowman loses his hat (his own is taken off his picture and his head rounded off; he
#     wears the felt hat, which blows away as the train whistles past) ... and at the North Pole one of
#     Santa's caribou is wearing it;
#   the owl in the forest flies off with its wings spread when the train whistles;
#   a mitten dropped on the town's platform (it's there once the children have boarded) turns up hung
#     on the North Pole's lamp post;
#   the penguin in the conductor's cap hides in the forest some rides, instead of the elf.
# Writes layers_gags/ (and the snowman's bare picture, layers_lake/K41_snowman_bare.png).
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from comps import split
from craftlib import Layout

G = Layout('layers_gags', 'lake_skaters')
ps = split(Image.open('cut/u84_gags.png'))
owl = next(p for p, o in ps if p.width > 900)
hat = next(p for p, o in ps if o[1] < 60 and o[0] < 400)
mitt = next(p for p, o in ps if o[0] > 1000 and o[1] < 60)
peng = next(p for p, o in ps if o[0] > 1100 and o[1] > 300)
lay = lambda f: {e['name']: e for e in json.load(open(f))['layers']}


def place(img, cx, cy, w):
    h = w * img.height / img.width
    return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]


# ---- the snowman: his own hat off his picture, the top of his head rounded off in cotton ----
LL = json.load(open('layers_lake/layout.json'))
sm = next(e for e in LL['layers'] if e['name'] == 'K41_snowman')
sim = Image.open('layers_lake/K41_snowman.png').convert('RGBA')   # (always from his own picture, hat and all)
a = np.asarray(sim).astype(np.float32)
v = a[..., :3].max(-1) / 255
dark = (v < 0.32) & (a[..., 3] > 200)
red = (a[..., 0] > 110) & (a[..., 1] < 0.55 * a[..., 0]) & (a[..., 2] < 0.6 * a[..., 0]) & (a[..., 3] > 200)
# the hat: the one dark-and-red piece at the top (crown, band, brim), flooded from the crown; the eyes
# and the scarf are pieces of their own
m = Image.fromarray(((dark | red) * 255).astype(np.uint8)).copy()   # (a copy: a fill on the array's own buffer doesn't take)
tys, txs = np.where(dark[: int(0.25 * sim.height)])
cy_, cx_ = tys.mean(), txs.mean()
k_ = int(np.argmin((tys - cy_) ** 2 + (txs - cx_) ** 2))   # the dark pixel nearest the middle of the top's dark mass: the crown
seed = (int(txs[k_]), int(tys[k_]))
ImageDraw.floodfill(m, seed, 128)
hatm = np.asarray(m) == 128
hys, hxs = np.where(hatm)
hb = (int(hxs.min()), int(hys.min()), int(hxs.max()), int(hys.max()))
brim = hb[3]
bp = np.asarray(sim).copy()
# (and its white die-cut border round it, down to the brim: the dome behind fills in under the brim)
ring = np.asarray(Image.fromarray((hatm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(21))) > 0
ring &= (np.arange(sim.height)[:, None] <= brim + 3)
bp[hatm | ring, 3] = 0
bp[: max(0, brim - 8), :, 3] = 0                          # (above the brim there's only ever been hat)
# a cotton dome the width of the head, tucked behind it where the hat sat
r_ = min(sim.height - 1, brim + 8)
hx = np.where((v[r_] > 0.72) & (a[r_, :, 3] > 200))[0]
x0h, x1h = (int(hx.min()), int(hx.max())) if len(hx) else (int(0.35 * sim.width), int(0.65 * sim.width))
dome_h = int(0.42 * (x1h - x0h))
white = a[(v > 0.86) & (a[..., 3] > 200)][:, :3]
col = np.median(white, axis=0) if len(white) else np.array([236, 238, 244], np.float32)
mask = Image.new('L', (x1h - x0h, 2 * dome_h), 0)
ImageDraw.Draw(mask).ellipse((0, 0, x1h - x0h, 2 * dome_h), fill=255)
mask = mask.crop((0, 0, x1h - x0h, dome_h + 10)).filter(ImageFilter.GaussianBlur(1.2))
rng = np.random.default_rng(3)
tex = np.clip(col[None, None, :] * (0.93 + 0.1 * rng.random((mask.height, mask.width, 1))), 0, 255)
dome = Image.fromarray(tex.astype(np.uint8), 'RGB').convert('RGBA'); dome.putalpha(mask)
bare = Image.new('RGBA', sim.size, (0, 0, 0, 0))
bare.alpha_composite(dome, (x0h, max(0, r_ - dome_h)))
bare.alpha_composite(Image.fromarray(bp))
cut_y = brim
bare.save('layers_lake/K41_snowman_bare.png')
sm['img'] = 'K41_snowman_bare.png'
json.dump(LL, open('layers_lake/layout.json', 'w'), indent=1)
sx = (sm['rect'][2] - sm['rect'][0]) / sim.width; sy = (sm['rect'][3] - sm['rect'][1]) / sim.height
hcx = sm['rect'][0] + (hb[0] + hb[2]) / 2 * sx
hw = (hb[2] - hb[0]) * sx * 1.12
hcy = sm['rect'][1] + (cut_y - (hb[3] - hb[1]) * 0.5) * sy
G.set = sm['set']
G.piece('G_hat_snow', hat, place(hat, hcx, hcy, hw), sm['z'] + 0.6, (0.9, 0.9, 0.96), shadow_gap=8, shadow_parent=True,
        pivot=[hcx, hcy], gag={'kind': 'hat'})

# ---- ... and on Santa's caribou at the North Pole ----
TL = lay('layers_town/layout.json')
c0 = TL['N65_caribou_0']
cw, ch = c0['rect'][2] - c0['rect'][0], c0['rect'][3] - c0['rect'][1]
G.set = c0['set']
hx_, hy_ = c0['rect'][0] + 0.8 * cw, c0['rect'][1] + 0.1 * ch
G.piece('G_hat_caribou', hat.rotate(-12, expand=True, resample=Image.BICUBIC), place(hat, hx_, hy_, 0.34 * cw), c0['z'] + 0.7, (0.9, 0.88, 0.94),
        shadow_gap=6, shadow_parent=True, parent='N65_caribou_0')

# ---- the owl, wings out (hidden till it flies) ----
FL = lay('layers_forest/layout.json')
o = FL['F27_owl']
ocx, ocy = (o['rect'][0] + o['rect'][2]) / 2, (o['rect'][1] + o['rect'][3]) / 2
G.set = o['set']
G.piece('F27_owl_fly', owl, place(owl, ocx, ocy, 3.1 * (o['rect'][2] - o['rect'][0])), o['z'] + 0.1, (0.86, 0.86, 0.94), shadow_gap=20,
        shadow_parent=True, pivot=[ocx, ocy], gag={'kind': 'owl_fly'})

# ---- the mitten: dropped on the town's platform; hung on the North Pole's lamp post ----
G.set = 'depart'
lying = mitt.rotate(78, expand=True, resample=Image.BICUBIC)
G.piece('G_mitten_town', lying, place(lying, 560, 836, 64), -152, (0.92, 0.88, 0.92), shadow_gap=4, gag={'kind': 'mitten'}, stand=True)   # (on the planks)
G.set = 'arrive'
G.piece('G_mitten_pole', mitt.rotate(-8, expand=True, resample=Image.BICUBIC), place(mitt, 1546, 640, 46), -160.6, (0.92, 0.88, 0.92), shadow_gap=6, on='L08q_lamp',
        gag={'kind': 'mitten'})

# ---- the penguin in the conductor's cap: hides in the forest instead of the elf, some rides ----
def ground(z):
    return 540 + 363 * 910 / (800 - z)
ph_ = 140
w_ = ph_ * peng.width / peng.height
G.piece('N69_peek_penguin', peng, [960 - w_ / 2, ground(-196) + 6 - ph_, 960 + w_ / 2, ground(-196) + 6], -196, (0.86, 0.84, 0.92), shadow_gap=10,
        shadow_parent=True, row={'peek': True}, pivot=[960, ground(-196) + 6])
G.dump()
print('gags laid out; the snowman bare (brim at %d px)' % brim)
