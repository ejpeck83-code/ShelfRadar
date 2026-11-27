# Split the last two sheets (after key.py):
#   u74 the toy sack (closed, open) and the toys: cut/toy_sack_closed, toy_sack_open, toy_horse, toy_bear,
#     toy_drum, toy_jack, toy_doll, toy_ball, toy_boat, toy_top, toy_gift_0..5
#   u75 Santa as a puppet: parts/santa_stand_body, santa_sit_body (each with a brass stud at each
#     shoulder) and his six arms, each with its brass pin at the shoulder end (the left end):
#     santa_arm_wave, _point, _gift, _reins, _reach, _bell; parts/santa.json: the studs and pins
import json
import numpy as np
from PIL import Image
from comps import split
from puppetlib import brass, blobs, centroid_near

near = lambda pieces, at: min(pieces, key=lambda t: abs(t[1][0] - at[0]) + abs(t[1][1] - at[1]))[0]
P = split(Image.open('cut/u74_toys.png'), min_cells=60)
TOYS = {'sack_closed': (6, 9), 'sack_open': (433, 29), 'horse': (822, 5), 'bear': (1280, 21), 'drum': (5, 432), 'jack': (301, 380),
        'doll': (596, 400), 'ball': (900, 469), 'boat': (1124, 416), 'top': (1408, 452),
        'gift_0': (18, 701), 'gift_1': (349, 728), 'gift_2': (616, 776), 'gift_3': (818, 722), 'gift_4': (1078, 773), 'gift_5': (1304, 714)}
for n, at in TOYS.items():
    near(P, at).save('cut/toy_%s.png' % n)

P = split(Image.open('cut/u75_santa.png'), min_cells=60)
rig = {}


def studs(body, guess):
    """The brass shoulder studs: the round brass blob nearest each guess (fractions of the body)."""
    b = brass(body)
    H, W = b.shape
    found = blobs(b, 15)                                    # (a stud half under the beard is a small blob)
    out = []
    for gx, gy in guess:
        cx, cy, n = min(found, key=lambda t: (t[0] - gx * W) ** 2 + (t[1] - gy * H) ** 2)
        ys, xs = np.where(b)
        out.append(centroid_near(ys, xs, cy, cx, 22))
    return out


def pin(arm):
    """An arm's pin: the brass at its left end (the shoulder end of every arm on this sheet)."""
    b = brass(arm)
    H, W = b.shape
    b[:, int(W * 0.45):] = False                            # (the bell and the gift's ribbon are brass-coloured too)
    ys, xs = np.where(b)
    i = np.argmin(xs)
    return centroid_near(ys, xs, ys[i], xs[i] + 14, 0.09 * W)


for name, at, guess in (('stand', (5, 5), [(0.28, 0.35), (0.86, 0.37)]), ('sit', (438, 220), [(0.28, 0.45), (0.71, 0.465)])):
    body = near(P, at)
    body.save('parts/santa_%s_body.png' % name)
    L, R = studs(body, guess)
    rig[name] = {'L': L, 'R': R, 'size': body.size}
for name, at in (('wave', (869, 17)), ('point', (878, 269)), ('gift', (920, 552)), ('reins', (1220, 80)), ('reach', (1222, 354)), ('bell', (1277, 590))):
    arm = near(P, at)
    arm.save('parts/santa_arm_%s.png' % name)
    rig['arm_' + name] = {'pin': pin(arm), 'size': arm.size}
json.dump(rig, open('parts/santa.json', 'w'), indent=1)
for k, v in rig.items():
    print(k, {a: ([round(c) for c in b] if isinstance(b, (list, tuple)) and len(b) == 2 and not isinstance(b[0], int) else b) for a, b in v.items()})
