# Pin the puppets together: each arm's brass pin goes on the body's brass shoulder eyelet, posed by
# rotating the arm about that pin (helpers in puppetlib.py).
import json
import numpy as np
from PIL import Image
from comps import split
from puppetlib import hsv, pin, assemble

rigs = {}
# ---- the conductor: open hand toward the train (raised a little), lantern hanging ----
c = split(Image.open('cut/u04_conductor.png'))
armL, body, armR = c[0][0], c[1][0], c[2][0]
canvas, rig = assemble('conductor', body, {'L': (armL, pin(armL, 'right')), 'R': (armR, pin(armR, 'left'))}, {'L': -14, 'R': 0})
h, s, v, a = hsv(canvas)
lamp = (h > 35) & (h < 65) & (s > 0.35) & (v > 0.85) & (a > 0.9)
lamp[:, :int(canvas.width * 0.6)] = False
lamp[:int(canvas.height * 0.5)] = False
ys, xs = np.where(lamp)
rig['lantern_box'] = [float(xs.min() / canvas.width), float(ys.min() / canvas.height), float(xs.max() / canvas.width), float(ys.max() / canvas.height)]
rigs['conductor'] = rig
# ---- the children: each waves with both arms (the second arm is the first, mirrored) ----
k = split(Image.open('cut/u05_children.png'))
for name, (arm, bod, arm_side) in {'child_red': (k[0][0], k[1][0], 'L'), 'child_green': (k[3][0], k[2][0], 'R')}.items():
    inner = 'right' if arm_side == 'L' else 'left'
    if name == 'child_red':                                  # a blue fleck from the source picture on the sleeve
        h, s_, v, a = hsv(arm)
        bad = (h > 170) & (h < 260) & (s_ > 0.2)
        aa = np.asarray(arm.getchannel('A')).copy(); aa[bad] = 0
        arm.putalpha(Image.fromarray(aa))
    p = pin(arm, inner)
    mirrored = arm.transpose(Image.FLIP_LEFT_RIGHT)
    pm = (arm.width - 1 - p[0], p[1])
    other = 'R' if arm_side == 'L' else 'L'
    poses = {arm_side: 0, other: 6 if other == 'R' else -6}
    canvas, rig = assemble(name, bod, {arm_side: (arm, p), other: (mirrored, pm)}, poses)
    rigs[name] = rig
json.dump(rigs, open('parts/puppets.json', 'w'), indent=1, default=float)
for n, r in rigs.items():
    print(n, r['size'], 'eyelets', [[round(v) for v in e] for e in r['eyelets'].values()])
# ---- the foreground felt trees ----
t = split(Image.open('cut/u06_fg_trees.png'))
t[0][0].save('cut/fg_felt_tree_a.png'); t[1][0].save('cut/fg_felt_tree_b.png')
