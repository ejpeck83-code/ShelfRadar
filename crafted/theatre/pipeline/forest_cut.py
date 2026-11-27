# Split the forest sheets (after key.py) into their pieces: cut/forest_tree_*.png (the single trees),
# cut/forest_*.png (log, stumps, rocks, the sign, lettered here), cut/forest_trestle.png and
# cut/forest_trestle_frame.png (the same bridge without its rails, for the corkscrew to twist over),
# cut/forest_creek.png, cut/wood_*.png (the woodland animals). The green key shows through the gap
# between the trestle's deck and its top beam: anything still green there goes.
import json, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from comps import split

save = lambda img, n: img.save('cut/%s.png' % n)
by_x = lambda sheet: [p for p, o in split(Image.open('cut/%s.png' % sheet))]

# ---- the single trees: spruce, fir, snowbound fir, birch, little pine, tall pine ----
trees = split(Image.open('cut/u21_trees.png'))
names = {(5, 16): 'spruce', (352, 5): 'fir', (396, 568): 'snowfir', (848, 8): 'birch', (937, 608): 'little', (1180, 112): 'pine'}
for p, o in trees:
    key = min(names, key=lambda k: abs(k[0] - o[0]) + abs(k[1] - o[1]))
    save(p, 'forest_tree_' + names[key])

# ---- log, rocks, stumps, the sign ----
props = split(Image.open('cut/u22_forest_props.png'))
pn = {(5, 5): 'log', (14, 449): 'rock_big', (546, 520): 'rock_mid', (982, 577): 'rock_small', (990, 40): 'stump_big',
      (1297, 364): 'sign', (1384, 68): 'stump_small'}
pieces = {}
for p, o in props:
    key = min(pn, key=lambda k: abs(k[0] - o[0]) + abs(k[1] - o[1]))
    pieces[pn[key]] = p
for n, p in pieces.items():
    if n != 'sign':
        save(p, 'forest_' + n)

from cardletters import letter
sign = letter(pieces['sign'].convert('RGBA'), 'NORTH POLE', 189, 148, 36, 22)
save(sign, 'forest_sign')

# ---- the second props sheet: snowbound log, stumps, rocks (cotton heaped at their feet), and a signpost
#      with snow on its board, lettered SUMMIT for the top of the climb ----
p2 = split(Image.open('cut/u25_forest_props2.png'))
n2 = {(5, 606): 'rock_big2', (32, 5): 'log2', (77, 352): 'stump_big2', (684, 664): 'rock_mid2', (748, 396): 'stump_small2',
      (1196, 701): 'rock_small2', (1248, 33): 'sign2'}
for p, o in p2:
    key = min(n2, key=lambda k: abs(k[0] - o[0]) + abs(k[1] - o[1]))
    if n2[key] == 'sign2':
        save(letter(p.convert('RGBA'), 'SUMMIT', 214, 214, 44, 25), 'forest_sign_summit')
    else:
        save(p, 'forest_' + n2[key])

# ---- the trestle and the creek ----
creek, trestle = [p for p, o in sorted(split(Image.open('cut/u23_trestle_creek.png')), key=lambda t: -t[1][1])]
a = np.asarray(trestle.convert('RGBA')).astype(np.float32) / 255
green = (a[..., 1] > np.maximum(a[..., 0], a[..., 2]) * 1.15) & (a[..., 1] > 0.18)
al = np.where(green, 0, a[..., 3])
al = np.asarray(Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))).astype(np.float32) / 255
a[..., 3] = np.minimum(a[..., 3], al)
trestle = Image.fromarray((a * 255).astype(np.uint8), 'RGBA')
save(trestle, 'forest_trestle')
lum = (a[..., :3] @ [0.3, 0.55, 0.15]) * (a[..., 3] > 0.5)
rail = int(np.argmin([lum[y][a[y, :, 3] > 0.5].mean() if (a[y, :, 3] > 0.5).mean() > 0.6 else 9 for y in range(80)]))   # the darkest row near the top: the rails
deck = 80                                                       # below the sleepers: the corrugated deck and the bracing
frame = trestle.crop((0, deck, trestle.width, trestle.height))
save(frame, 'forest_trestle_frame')
save(creek, 'forest_creek')
json.dump({'trestle_rail_y': rail - 3, 'trestle_size': trestle.size, 'frame_size': frame.size}, open('parts/forest.json', 'w'))
print('trestle', trestle.size, 'rail row', rail, 'frame', frame.size, 'creek', creek.size)

# ---- the woodland animals ----
wood = split(Image.open('cut/u24_woodland.png'))
wn = {(5, 34): 'deer', (476, 352): 'fox', (698, 5): 'owl', (997, 377): 'rabbit', (1256, 204): 'squirrel'}
for p, o in wood:
    key = min(wn, key=lambda k: abs(k[0] - o[0]) + abs(k[1] - o[1]))
    save(p, 'wood_' + wn[key])
print('split: forest trees, props, sign, trestle, creek, woodland')
