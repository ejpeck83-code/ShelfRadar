# The hero camera in Python (as src/theatre/stage.js): from (-160, 100, 800) looking at (0, 0, -200),
# 30 degree vertical field on a 1920x1080 frame. project(): a scene point -> frame px;
# world(): a frame px at depth z -> scene x, y. For laying out pieces against things the scene fixes
# (where a world x falls on the frame at some depth, e.g. the lake's edge).
import math
import numpy as np

POS = np.array([-160.0, 100.0, 800.0]); AIM = np.array([0.0, 0.0, -200.0])
F = 1080 / 2 / math.tan(math.radians(15)); W, H = 1920, 1080
_f = AIM - POS; _f /= np.linalg.norm(_f)
_r = np.cross(_f, [0, 1, 0]); _r /= np.linalg.norm(_r)
_u = np.cross(_r, _f)


def project(x, y, z):
    d = np.array([x, y, z]) - POS
    cz = d @ _f
    return W / 2 + F * (d @ _r) / cz, H / 2 - F * (d @ _u) / cz


def world(px, py, z):
    ray = _f * F + _r * (px - W / 2) - _u * (py - H / 2)
    t = (z - POS[2]) / ray[2]
    p = POS + ray * t
    return p[0], p[1]


XL = world(926, 903, -110)[0]          # the loco's middle: where a set's own route point falls
RAIL_Y = world(926, 903, -110)[1]


def px_at(xw, z, yw=None):
    """frame px of scene x xw at depth z (on the rail height unless yw)."""
    return project(xw, RAIL_Y if yw is None else yw, z)
