# Split the climb's sheets (after key.py / softkey_m.py): cut/ice_rock_0..7 (the rocks with frozen
# faces), cut/icicles_a / _b (soft-keyed cellophane strips), cut/peak_0..2 (cardboard peaks), cut/range
# (felt range), cut/flag, cut/portal (+ parts/portal_hole.png, the arch's opening), cut/sign_thin_ice
# (the snowy signpost, lettered), cut/plunge_trestle (the sloped trestle mirrored, to carry the line
# down off the crest) + parts/climb.json (its rail line and feet line).
import json
import numpy as np
from PIL import Image
from comps import split
from cardletters import letter

save = lambda img, n: img.save('cut/%s.png' % n)

# ---- rocks (the strips are the widest pieces; the soft key has them) ----
k = 0
for sheet in ('u30_ice_rocks_a', 'u31_ice_rocks_b'):
    for p, o in split(Image.open('cut/%s.png' % sheet)):
        if p.width > 1000 or p.height < 200:
            continue
        save(p, 'ice_rock_%d' % k); k += 1
for n in ('icicles_a', 'icicles_b'):
    save(max(split(Image.open('cut/%s.png' % n), min_cells=50), key=lambda t: t[0].width)[0], n)

# ---- peaks, range, flag, portal, sign ----
for i, (p, o) in enumerate(split(Image.open('cut/u32_peaks.png'))):
    save(p, 'peak_%d' % i)
rt = {(5, 5): 'range', (61, 398): 'flag', (365, 352): 'portal', (1245, 380): 'sign2'}
got = {}
for p, o in split(Image.open('cut/u33_range_tunnel.png')):
    got[rt[min(rt, key=lambda q: abs(q[0] - o[0]) + abs(q[1] - o[1]))]] = p
for n in ('range', 'flag', 'portal'):
    save(got[n], n)
save(letter(got['sign2'].convert('RGBA'), 'THIN ICE', 200, 112, 40, 31), 'sign_thin_ice')
# the portal's opening: clear pixels with stone to the left, to the right and above
pa = np.asarray(got['portal'].getchannel('A')) > 128
H, W = pa.shape
left = np.maximum.accumulate(pa, axis=1)
right = np.maximum.accumulate(pa[:, ::-1], axis=1)[:, ::-1]
above = np.maximum.accumulate(pa, axis=0)
hole = (~pa) & left & right & above
from collections import deque                              # keep the opening under the arch (not the notches by the ledges)
seed = (H - 3, W // 2)
keep = np.zeros_like(hole); dq = deque([seed]); keep[seed] = True
while dq:
    y, x = dq.popleft()
    for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
        if 0 <= ny < H and 0 <= nx < W and hole[ny, nx] and not keep[ny, nx]:
            keep[ny, nx] = True; dq.append((ny, nx))
hole = keep
row = int(H * 0.6)                                         # between the pillars, at the arch's middle height
xl = W // 2
while xl > 0 and not pa[row, xl - 1]: xl -= 1
xr = W // 2
while xr < W - 1 and not pa[row, xr + 1]: xr += 1
hole[:, :xl] = False; hole[:, xr + 1:] = False             # (the fill can leak out under a pillar's foot)
ys, xs = np.where(hole)
hole_img = Image.fromarray((hole * 255).astype(np.uint8))
hole_img.save('parts/portal_hole.png')
print('portal', got['portal'].size, 'opening x', xs.min(), xs.max(), 'top', ys.min())

# ---- the sloped trestle, mirrored to run down the plunge: its rail line and its feet line ----
tr = Image.open('cut/u34_slope_trestle.png').convert('RGBA').transpose(Image.FLIP_LEFT_RIGHT)
al = np.asarray(tr.getchannel('A')) > 128
H, W = al.shape
cols = np.arange(W)
top = np.array([np.argmax(al[:, x]) if al[:, x].any() else -1 for x in range(W)], np.float32)
mid = (cols > W * 0.08) & (cols < W * 0.92) & (top >= 0)
db, da = np.polyfit(cols[mid], top[mid], 1)                # deck top: y = da + db x (db > 0: falls to the right)
bottom = np.array([H - 1 - np.argmax(al[::-1, x]) if al[:, x].any() else 0 for x in range(W)], np.float32)
deck_y = da + db * cols
legs = bottom > deck_y + 90                                 # the legs' feet: columns reaching well below the deck
fb, fa = np.polyfit(cols[legs], bottom[legs], 1)
save(tr, 'plunge_trestle')
json.dump({'size': tr.size, 'rail': [da + 12, db], 'feet': [fa, fb]}, open('parts/climb.json', 'w'))
print('plunge trestle', tr.size, 'rail y = %.1f + %.3f x' % (da + 12, db), 'feet y = %.1f + %.3f x' % (fa, fb), 'ice rocks', k)
