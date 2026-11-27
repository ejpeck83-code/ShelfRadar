# Fringe-cut paper tiers (shared by the pines and the great tree): a ring of strips cut into a
# sheet of construction paper, each strip creased down its middle, drooping and curling a little
# differently, keeping its paper width (gaps open toward the tips) and ending in a slanted snip.
# Solidified with a lighter cut-edge core (rim) and a different paper on the back.
import math
import bpy
from common import *


def fringe_tier(name, R, z0, droop, mats, rng, SEGS=9, LOD=False, rim=True):
    N = max(10, int(8 + R * 0.9)) if LOD else max(12, int(10 + R * 1.25))
    r_hole, r_cut = 0.4, max(1.0, R * 0.42)
    a0 = rng.random() * math.tau
    S = SEGS
    verts, faces = [], []
    # inner and outer rings: 2N vertices each (strip edge, strip centre, ...)
    ang = []
    for i in range(N):
        ang += [a0 + math.tau * (i - 0.5) / N, a0 + math.tau * i / N + (rng.random() - 0.5) * 0.06]
    cone = 0.1
    for a in ang:
        verts.append((r_hole * math.cos(a), r_hole * math.sin(a), z0))
    for a in ang:
        verts.append((r_cut * math.cos(a), r_cut * math.sin(a), z0 - (r_cut - r_hole) * cone))
    M = 2 * N
    for k in range(M):
        faces.append((k, M + k, M + (k + 1) % M, (k + 1) % M))
    # strips
    for i in range(N):
        L = (R - r_cut) * (0.82 + 0.3 * rng.random())
        bend = (rng.random() - 0.5) * 0.2
        twist = (rng.random() - 0.5) * 0.5          # strips turn a little as they curl
        dr = droop * (0.75 + 0.5 * rng.random())
        flick = 0.25 * rng.random() if rng.random() < 0.4 else 0
        hw0 = math.pi / N * 0.97
        ac = ang[2 * i + 1]
        Lb, Cb, Rb = M + 2 * i, M + 2 * i + 1, M + (2 * i + 2) % M
        prevL, prevC, prevR = Lb, Cb, Rb
        # a strip of paper keeps its width (gaps open between strips toward the tips), narrowing a
        # little where the scissors wandered, and ends in a slanted snip
        half = r_cut * hw0 * 0.9                   # half the strip's width (cm)
        snip = (rng.random() - 0.5) * 1.2          # the slant of the end cut
        for s in range(1, S + 1):
            t = s / S
            r = r_cut + L * t
            a = ac + bend * t * t
            z = z0 - (r_cut - r_hole) * cone - dr * L * t ** 1.6 + flick * L * t ** 5
            hc = half * (1 - 0.22 * t) * (1 + 0.1 * math.sin(t * 9 + i))
            w = hc / r
            fold = 0.3 * hc                        # each strip creased along its middle
            tw = twist * t * hc
            dL = dR = 0.0
            if s == S:
                dL, dR = -snip * hc, snip * hc     # the snip: one corner longer than the other
            def at(rr, aa):
                return (rr * math.cos(aa), rr * math.sin(aa))
            xL, yL = at(r + dL, a - w); xC, yC = at(r, a); xR, yR = at(r + dR, a + w)
            iL = len(verts); verts.append((xL, yL, z + tw))
            iC = len(verts); verts.append((xC, yC, z + fold))
            iR = len(verts); verts.append((xR, yR, z - tw))
            faces.append((prevL, iL, iC, prevC))
            faces.append((prevC, iC, iR, prevR))
            prevL, prevC, prevR = iL, iC, iR
    ob = mesh_obj(name, verts, faces, smooth=False)
    for m in mats:
        ob.data.materials.append(m)
    sol = ob.modifiers.new('paper', 'SOLIDIFY')
    sol.thickness = 0.07; sol.offset = -1; sol.use_rim = rim and not LOD
    sol.material_offset = 1; sol.material_offset_rim = 2
    ob.rotation_euler = ((rng.random() - 0.5) * 0.05, (rng.random() - 0.5) * 0.05, 0)
    # a strip's surface height near its base, for placing snow
    return ob, r_cut, N


