# The passenger coach: built the way a model maker builds one from card and found parts.
#  - sides of card faced with painted paper, windows cut through both (real openings), cut-paper
#    window frames, a cream letterboard and a gold pin line glued on
#  - lit tracing paper inside each window with paper passenger silhouettes
#  - a curved card roof with a clerestory, paper seam strips across it, torn cotton snow along the top
#  - pleated black paper gangway bellows at both ends
#  - card bogies with coiled-wire springs and brass axle boxes; 4-hole buttons for wheels, tied on
#  - craft-stick underframe with wire truss rods and a matchbox battery box
#  - an observation platform (brass wire railing, red bead tail lamp) under one named node, which the
#    game keeps only on the last coach
# X along the car, Y lateral, Z up; rail top z = 0. Animated parts: wheel_1..8 (origin at the axle).
# Usage: blenv/bin/python coach.py [--render]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector
from common import *

rng = random.Random(1225)
reset()

L, CW = 13.2, 3.85                 # half length, half width of the body (matches the game's coach)
FLOOR = 2.85                        # top of the floor
SIDE_TOP = 10.6
RC, RR = 6.4, 5.6                   # roof arc: centre height, radius
GAUGE = 2.1

green = mat_paper('paint_green', (0.04, 0.13, 0.09), fiber=35, rough=0.6, mottle=0.12); green['craft'] = 'paint'
kraft = mat_paper('kraft_liner', (0.55, 0.38, 0.22), fiber=50, rough=0.9, mottle=0.12); kraft['craft'] = 'kraft'
cream = mat_paper('paper_cream', (0.82, 0.74, 0.58), fiber=70)
gold = mat_simple('gold_paper', (0.78, 0.56, 0.2), rough=0.35, metal=0.8, craft='metal')
black = mat_simple('paint_black', (0.025, 0.025, 0.03), rough=0.45, coat=0.3, craft='paint')
black_paper = mat_paper('paper_black', (0.03, 0.03, 0.035), fiber=50, rough=0.85)
slate = mat_paper('paper_slate', (0.1, 0.12, 0.16), fiber=60, rough=0.75)
silhouette = mat_paper('paper_silhouette', (0.06, 0.045, 0.05), fiber=40)
vellum = mat_simple('vellum_glow', (0.95, 0.8, 0.55), rough=0.9, emission=(1.0, 0.68, 0.32), strength=3.0, craft='vellum')
steel = mat_simple('steel_wire', (0.56, 0.57, 0.6), rough=0.35, metal=1.0, craft='metal')
brass = mat_simple('brass', (0.8, 0.58, 0.26), rough=0.28, metal=1.0, craft='metal')
button = mat_simple('button_navy', (0.04, 0.06, 0.12), rough=0.25, coat=0.8, craft='plastic')
thread = mat_simple('thread_red', (0.5, 0.06, 0.05), rough=0.8, craft='thread')
stick = mat_wood('craft_stick_black', (0.6, 0.45, 0.3), paint=(0.03, 0.03, 0.035))
raw_stick = mat_wood('craft_stick', (0.78, 0.6, 0.4))
label = mat_paper('matchbox_label', (0.6, 0.12, 0.08), fiber=40)
bead_red = mat_simple('tail_lamp', (0.6, 0.05, 0.03), rough=0.2, emission=(1.0, 0.12, 0.05), strength=8, craft='bulb')
cotton = mat_cotton()


def box(name, sx, sy, sz, loc, mat, rot=(0, 0, 0), bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new(name, me)); ob.location = loc; ob.rotation_euler = rot
    me.materials.append(mat)
    if bevel:
        b = ob.modifiers.new('bev', 'BEVEL'); b.width = bevel; b.segments = 2
    return ob


def cyl(name, r, length, loc, mat, axis='X', segs=32, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = link(bpy.data.objects.new(name, me))
    ob.rotation_euler = {'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0), 'Z': (0, 0, 0)}[axis]
    ob.location = loc
    me.materials.append(mat)
    return ob


def prism(name, pts, y0, y1, mat):
    """A flat outline [(x, z), ...] (convex) extruded across y0..y1."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y0, z)) for x, z in pts]
    b = [bm.verts.new((x, y1, z)) for x, z in pts]
    bm.faces.new(a[::-1]); bm.faces.new(b)
    n = len(pts)
    for i in range(n):
        bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new(name, me))
    me.materials.append(mat)
    return ob


def fix_normals(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data); bm.free()


def bake(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = me
    return ob


def window_outline(x, z0, w, h, r=0.55, seg=5):
    """A window with rounded top corners, cut by hand (corners not quite equal)."""
    pts = [(x - w / 2, z0), (x + w / 2, z0)]
    for cx, a0 in ((x + w / 2 - r, 0.0), (x - w / 2 + r, math.pi / 2)):
        for k in range(seg + 1):
            a = a0 + k / seg * math.pi / 2
            pts.append((cx + math.cos(a) * r, z0 + h - r + math.sin(a) * r))
    return pts


def cut(ob, cutters):
    fix_normals(ob)
    for c in cutters:
        fix_normals(c)
        m = ob.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
        m.use_hole_tolerant = True
    bake(ob)


# ---------- floor and underframe ----------
box('floor', 2 * L + 0.4, 2 * CW + 0.3, 0.9, (0, 0, FLOOR - 0.45), stick, bevel=0.06)
for s in (-1, 1):
    box('solebar_%d' % s, 2 * L, 0.25, 0.95, (0, s * (CW - 0.5), FLOOR - 1.3), stick, bevel=0.04)
# wire truss rods: a V under each side, hung from two queen posts
for s in (-1, 1):
    y = s * (CW - 1.1)
    pts = [(-6.5, FLOOR - 1.0), (-2.6, FLOOR - 2.3), (2.6, FLOOR - 2.3), (6.5, FLOOR - 1.0)]
    cd = bpy.data.curves.new('truss_%d' % s, 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.07; cd.bevel_resolution = 2
    sp = cd.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, (x, z) in enumerate(pts):
        sp.points[i].co = (x, y, z, 1)
    tr = link(bpy.data.objects.new('truss_%d' % s, cd)); cd.materials.append(steel)
    for x in (-2.6, 2.6):
        box('queen_post_%d_%d' % (s, x), 0.18, 0.18, 1.3, (x, y, FLOOR - 1.65), stick)
# a matchbox battery box under the floor: kraft tray, red printed label
box('matchbox', 3.6, 2.2, 1.1, (0, 0, FLOOR - 1.5), kraft, bevel=0.05)
box('matchbox_label', 2.6, 0.02, 0.8, (0, -1.11, FLOOR - 1.5), label)

# ---------- the sides: card + painted paper, windows cut through ----------
XS = [-L + 2.6 + i * ((2 * L - 5.2) / 6) for i in range(7)]
WZ0, WH, WW = 5.4, 3.3, 2.3
for s in (-1, 1):
    y = s * CW
    side = box('side_card_%d' % s, 2 * L, 0.26, SIDE_TOP - FLOOR, (0, y, (FLOOR + SIDE_TOP) / 2), kraft)
    face = box('side_paint_%d' % s, 2 * L - 0.28, 0.05, SIDE_TOP - FLOOR - 0.28, (0, y + s * 0.155, (FLOOR + SIDE_TOP) / 2 + 0.03), green)
    cutters = []
    for i, x in enumerate(XS):
        jx = (rng.random() - 0.5) * 0.08
        cutters.append(prism('cutter_%d_%d' % (s, i), window_outline(x + jx, WZ0, WW, WH), y - 1, y + 1, kraft))
    cut(side, cutters)
    paint_cutters = []
    for i, x in enumerate(XS):
        paint_cutters.append(prism('pcutter_%d_%d' % (s, i), window_outline(x, WZ0 - 0.12, WW + 0.24, WH + 0.24, r=0.66), y - 1, y + 1, kraft))
    cut(face, paint_cutters)
    for c in cutters + paint_cutters:
        bpy.data.objects.remove(c)
    # cut-paper window frames: four strips each, cream, standing proud of the paint
    yo = y + s * 0.2
    for i, x in enumerate(XS):
        box('frame_sill_%d_%d' % (s, i), WW + 0.7, 0.06, 0.32, (x, yo, WZ0 - 0.14), cream, rot=(0, (rng.random() - 0.5) * 0.03, 0))
        for sx in (-1, 1):
            box('frame_jamb_%d_%d_%d' % (s, i, sx), 0.26, 0.06, WH - 0.4, (x + sx * (WW / 2 + 0.13), yo, WZ0 + (WH - 0.4) / 2), cream)
        box('frame_head_%d_%d' % (s, i), WW + 0.5, 0.06, 0.26, (x, yo, WZ0 + WH + 0.1), cream)
    # letterboard band above the windows, gold pin line below them
    box('letterboard_%d' % s, 2 * L - 1.2, 0.06, 0.7, (0, y + s * 0.2, 9.55), cream)
    box('pinline_%d' % s, 2 * L - 1.2, 0.05, 0.14, (0, y + s * 0.2, 4.6), gold)
    box('waistband_%d' % s, 2 * L - 1.2, 0.05, 0.1, (0, y + s * 0.2, 4.25), gold)
    # lit vellum inside, with paper passengers in front of it
    box('vellum_%d' % s, 2 * L - 1.0, 0.05, WH + 0.8, (0, y - s * 0.55, WZ0 + WH / 2), vellum)
    for i, x in enumerate(XS):
        if rng.random() < 0.3:
            continue
        hx = x + (rng.random() - 0.5) * 0.7
        kid = rng.random() < 0.25
        sc_ = 0.72 if kid else 0.9 + rng.random() * 0.2          # grown-ups and children, big and small
        hz = (5.4 if kid else 5.75 + rng.random() * 0.3)
        hy = y - s * 0.42
        hr = 0.5 * sc_ * (0.95 + rng.random() * 0.15)
        shw = (0.85 + rng.random() * 0.35) * sc_
        hxo = hx + (rng.random() - 0.5) * 0.25                     # heads turned, leaning
        outline = []
        def ring_pts(cx, cz, rx, rz, a0, a1, n):
            return [(cx + math.cos(a0 + (a1 - a0) * k / n) * rx, cz + math.sin(a0 + (a1 - a0) * k / n) * rz) for k in range(n + 1)]
        pieces = [ring_pts(hx, hz - 0.3, shw, 0.9 * sc_, 0, math.pi, 12)]      # shoulders
        pieces.append(ring_pts(hxo, hz + 0.75 * sc_ + hr * 0.6, hr, hr * 1.1, 0, math.tau, 16)[:-1])  # head
        hat = rng.choice(['none', 'none', 'top', 'bobble', 'bun', 'cap'])
        top = hz + 0.75 * sc_ + hr * 1.7
        if hat == 'top':
            pieces.append([(hxo - hr * 0.75, top - 0.15), (hxo + hr * 0.75, top - 0.15), (hxo + hr * 0.7, top + 0.75), (hxo - hr * 0.7, top + 0.75)])
            pieces.append([(hxo - hr * 1.2, top - 0.25), (hxo + hr * 1.2, top - 0.25), (hxo + hr * 1.2, top - 0.08), (hxo - hr * 1.2, top - 0.08)])
        elif hat == 'bobble':
            pieces.append(ring_pts(hxo, top - 0.25, hr * 1.02, hr * 0.7, 0, math.pi, 10))
            pieces.append(ring_pts(hxo + 0.05, top + 0.42, 0.2, 0.2, 0, math.tau, 10)[:-1])
        elif hat == 'bun':
            pieces.append(ring_pts(hxo + hr * 0.3, top - 0.05, 0.28, 0.25, 0, math.tau, 10)[:-1])
        elif hat == 'cap':
            pieces.append(ring_pts(hxo, top - 0.3, hr * 1.0, hr * 0.55, 0, math.pi, 10))
            pieces.append([(hxo, top - 0.32), (hxo + hr * 1.6, top - 0.32), (hxo + hr * 1.6, top - 0.2), (hxo, top - 0.2)])
        bm = bmesh.new()
        for pc in pieces:                                  # each piece of the paper cut-out, convex
            bm.faces.new([bm.verts.new((px, hy, pz)) for px, pz in pc])
        me = bpy.data.meshes.new('passenger_%d_%d' % (s, i)); bm.to_mesh(me); bm.free()
        po = link(bpy.data.objects.new('passenger_%d_%d' % (s, i), me)); me.materials.append(silhouette)
        so = po.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.04
    # the name on the letterboard: gold paper letters
    tc = bpy.data.curves.new('name_%d' % s, 'FONT'); tc.body = 'NORTH POLE EXPRESS'; tc.size = 0.55; tc.extrude = 0.015
    tc.align_x = 'CENTER'; tc.align_y = 'CENTER'
    tx = link(bpy.data.objects.new('name_%d' % s, tc)); tx.location = (0, y + s * 0.25, 9.55)
    tx.rotation_euler = (math.pi / 2, 0, 0 if s < 0 else math.pi)
    tc.materials.append(gold)

# ---------- the ends: card with a door, the door window lit ----------
for s in (-1, 1):
    x = s * L
    pts = [(-CW, FLOOR), (CW, FLOOR)]
    for k in range(13):
        yy = CW - 2 * CW * k / 12
        pts.append((yy, RC + math.sqrt(max(0.0, RR * RR - yy * yy)) - 0.15))
    bm = bmesh.new()
    a = [bm.verts.new((x - 0.13, yy, z)) for yy, z in pts]
    b = [bm.verts.new((x + 0.13, yy, z)) for yy, z in pts]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)):
        bm.faces.new((a[i], b[i], b[(i + 1) % len(pts)], a[(i + 1) % len(pts)]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new('end_%d' % s); bm.to_mesh(me); bm.free()
    end = link(bpy.data.objects.new('end_%d' % s, me)); me.materials.append(kraft)
    door = prism('door_cut_%d' % s, [(-1.1, FLOOR + 0.05), (1.1, FLOOR + 0.05), (1.1, 8.0), (-1.1, 8.0)], -1, 1, kraft)
    door.rotation_euler = (0, 0, math.pi / 2); door.location = (x, 0, 0)
    cut(end, [door]); bpy.data.objects.remove(door)
    # the painted paper face on the end, stopping short of the edges and the door
    cy0, cz0 = 0.0, (FLOOR + RC + RR) / 2
    bm = bmesh.new()
    xo = x + s * 0.155
    ring_ = [bm.verts.new((xo + d, cy0 + (yy - cy0) * 0.95, cz0 + (z - cz0) * 0.95)) for d in (-0.025, 0.025) for yy, z in pts]
    n_ = len(pts)
    a_, b_ = ring_[:n_], ring_[n_:]
    bm.faces.new(a_); bm.faces.new(b_[::-1])
    for i in range(n_):
        bm.faces.new((a_[i], b_[i], b_[(i + 1) % n_], a_[(i + 1) % n_]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new('end_paint_%d' % s); bm.to_mesh(me); bm.free()
    ep = link(bpy.data.objects.new('end_paint_%d' % s, me)); me.materials.append(green)
    door2 = prism('door_pcut_%d' % s, [(-1.3, FLOOR - 0.5), (1.3, FLOOR - 0.5), (1.3, 8.2), (-1.3, 8.2)], -1, 1, kraft)
    door2.rotation_euler = (0, 0, math.pi / 2); door2.location = (x, 0, 0)
    cut(ep, [door2]); bpy.data.objects.remove(door2)
    for yy in (-1.25, 1.25):                                   # cut-paper door frame
        box('door_jamb_%d_%d' % (s, yy > 0), 0.06, 0.26, 5.3, (x + s * 0.2, yy, FLOOR + 2.65), cream)
    box('door_head_%d' % s, 0.06, 2.8, 0.3, (x + s * 0.2, 0, 8.15), cream)
    box('end_vellum_%d' % s, 0.05, 2.2, 5.0, (x - s * 0.5, 0, 5.4), vellum)
    box('end_rail_%d' % s, 0.06, 0.2, 5.2, (x + s * 0.16, 1.25, 5.4), brass)
    # gangway bellows: a strip of black paper folded into pleats, wrapped round
    NP, BW, BH = 7, 5.6, 6.6
    verts, faces = [], []
    for k in range(NP * 2 + 1):
        t = k / (NP * 2)
        inset = 0.0 if k % 2 == 0 else 0.32
        xx = x + s * (0.15 + t * 1.25)
        hw, hh = BW / 2 - inset, BH / 2 - inset
        zc = 6.1
        loop = [(-hw, zc - hh), (hw, zc - hh), (hw, zc + hh), (-hw, zc + hh)]
        for (yy, zz) in loop:
            verts.append((xx, yy, zz))
    for k in range(NP * 2):
        for j in range(4):
            a0, a1 = k * 4 + j, k * 4 + (j + 1) % 4
            faces.append((a0, a1, a1 + 4, a0 + 4))
    bel = mesh_obj('bellows_%d' % s, verts, faces, smooth=False)
    bel.data.materials.append(black_paper)
    so = bel.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.05
    if s < 0:                                   # the rear gangway: the game drops it on the last coach
        g_ = link(bpy.data.objects.new('gangway_rear', None))
        bel.parent = g_
    # craft-stick steps under the door
    box('step_%d' % s, 0.95, 2.6, 0.2, (x + s * 0.4, 0, FLOOR - 1.1), raw_stick, bevel=0.03)

# ---------- roof: curved card, painted, a clerestory, seam strips, cotton snow ----------
A0 = 0.86
verts, faces = [], []
NA, NL = 24, 2
for i in range(NL + 1):
    xx = -L - 0.6 + (2 * L + 1.2) * i / NL
    for j in range(NA + 1):
        a = -A0 + 2 * A0 * j / NA
        verts.append((xx, math.sin(a) * RR, RC + math.cos(a) * RR))
for i in range(NL):
    for j in range(NA):
        a0 = i * (NA + 1) + j
        faces.append((a0, a0 + NA + 1, a0 + NA + 2, a0 + 1))      # wound so the painted face is outside
roof = mesh_obj('roof', verts, faces, smooth=True)
roof.data.materials.append(slate); roof.data.materials.append(kraft)
so = roof.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.28; so.material_offset = 1; so.use_rim = True; so.material_offset_rim = 1
# the clerestory: a raised card box along the middle with little lit windows
CL = 2 * L - 4
ct = RC + RR + 0.1
box('clerestory', CL, 2.8, 1.3, (0, 0, ct + 0.55), slate, bevel=0.04)
box('clerestory_roof', CL + 0.6, 3.4, 0.22, (0, 0, ct + 1.3), slate, bevel=0.05)
for s in (-1, 1):
    for k in range(10):
        xx = -CL / 2 + 1.2 + k * (CL - 2.4) / 9
        box('clere_win_%d_%d' % (s, k), 0.8, 0.04, 0.55, (xx, s * 1.42, ct + 0.6), vellum)
# paper seam strips across the roof
for k in range(9):
    xx = -L + 1.2 + k * (2 * L - 2.4) / 8
    verts, faces = [], []
    for j in range(NA + 1):
        a = -A0 + 2 * A0 * j / NA
        for d in (-0.2, 0.2):
            verts.append((xx + d, math.sin(a) * (RR + 0.3), RC + math.cos(a) * (RR + 0.3)))
    for j in range(NA):
        faces.append((2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2))
    st = mesh_obj('seam_%d' % k, verts, faces, smooth=True); st.data.materials.append(black_paper)
for k in range(10):
    xx = -L + 1.5 + k * (2 * L - 3) / 9 + (rng.random() - 0.5) * 1.2
    yy = (rng.random() - 0.5) * 3.0
    a = math.asin(max(-0.9, min(0.9, yy / RR)))
    cotton_tuft('roof_snow_%d' % k, (xx, yy, RC + math.cos(a) * RR + 0.4 + (1.0 if abs(yy) < 1.7 and abs(xx) < CL / 2 else 0)), 0.8 + rng.random() * 0.45, 900 + k, squash=0.35, mat=cotton)

# ---------- bogies: card frames, coiled-wire springs, brass axle boxes ----------
def spring(name, loc, r=0.28, h=0.9, turns=5):
    cd = bpy.data.curves.new(name, 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.055; cd.bevel_resolution = 2
    sp = cd.splines.new('POLY'); n = turns * 10
    sp.points.add(n)
    for k in range(n + 1):
        a = k / 10 * math.tau
        sp.points[k].co = (loc[0] + math.cos(a) * r, loc[1] + math.sin(a) * r, loc[2] + h * k / n, 1)
    ob = link(bpy.data.objects.new(name, cd)); cd.materials.append(steel)
    return ob

for bx in (-9.0, 9.0):
    box('bogie_bolster_%d' % bx, 2.0, 5.2, 0.6, (bx, 0, 1.9), black, bevel=0.04)
    for s in (-1, 1):
        y = s * (GAUGE + 0.95)
        # side frame: a card cut-out, two axle boxes and a spring between
        pts = [(-3.9, 0.9), (3.9, 0.9), (3.5, 2.0), (-3.5, 2.0)]          # a convex cut-out (fills cleanly)
        fr = prism('bogie_frame_%d_%d' % (bx, s), [(bx + px, pz) for px, pz in pts], y - 0.13, y + 0.13, black)
        box('bogie_hump_%d_%d' % (bx, s), 2.2, 0.26, 0.5, (bx, y, 2.2), black, bevel=0.04)
        for ax in (-1.6, 1.6):
            box('axlebox_%d_%d_%d' % (bx, s, ax), 0.9, 0.35, 0.8, (bx + ax, y + s * 0.2, 1.3), brass, bevel=0.06)
        for sx in (-0.45, 0.45):
            spring('spring_%d_%d_%d' % (bx, s, sx), (bx + sx, y + s * 0.05, 1.1), h=1.0)

# ---------- wheels: 4-hole buttons, tied on with red thread ----------
def button_wheel(name, loc, side, r=1.2):
    prof = [(0.001, -0.22), (r * 0.86, -0.22), (r, -0.12), (r, 0.12), (r * 0.86, 0.22), (r * 0.7, 0.13), (r * 0.5, 0.1), (0.001, 0.1)]
    bm = bmesh.new()
    vs = [bm.verts.new((rr, 0, z)) for rr, z in prof]
    for a, b in zip(vs, vs[1:]):
        bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=40, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.002)
    me = bpy.data.meshes.new(name + '_body'); bm.to_mesh(me); bm.free()
    body = link(bpy.data.objects.new(name + '_body', me)); me.materials.append(button)
    for p in me.polygons:
        p.use_smooth = True
    holes = []
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        h = cyl(name + '_hole_%d' % k, 0.13, 1.0, (math.cos(a) * r * 0.3, math.sin(a) * r * 0.3, 0), button, axis='Z', segs=12)
        holes.append(h)
    cut(body, holes)
    for h in holes:
        bpy.data.objects.remove(h)
    # thread: two crossed stitches through the holes, standing proud of the face
    parts = [body]
    for k in (0, 1):
        a0 = k * math.pi / 2 + math.pi / 4
        p0 = Vector((math.cos(a0) * r * 0.3, math.sin(a0) * r * 0.3, 0.16))
        p1 = Vector((math.cos(a0 + math.pi) * r * 0.3, math.sin(a0 + math.pi) * r * 0.3, 0.16))
        mid = (p0 + p1) / 2 + Vector((0, 0, 0.06 * (1 + k)))
        cd = bpy.data.curves.new(name + '_thread_%d' % k, 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.05; cd.bevel_resolution = 2
        sp = cd.splines.new('POLY'); sp.points.add(2)
        for i, p in enumerate((p0, mid, p1)):
            sp.points[i].co = (*p, 1)
        th = link(bpy.data.objects.new(name + '_thread_%d' % k, cd)); cd.materials.append(thread)
        parts.append(th)
    # bake to one mesh, origin at the axle; the button's face (z+) turned outward (to the side)
    dg = bpy.context.evaluated_depsgraph_get()
    bmo = bmesh.new(); mats = []
    for p in parts:
        me = bpy.data.meshes.new_from_object(p.evaluated_get(dg)); me.transform(p.matrix_world)
        mi = p.data.materials[0]
        if mi not in mats:
            mats.append(mi)
        for poly in me.polygons:
            poly.material_index = mats.index(mi)
        bmo.from_mesh(me); bpy.data.meshes.remove(me)
    out = bpy.data.meshes.new(name); bmo.to_mesh(out); bmo.free()
    for m_ in mats:
        out.materials.append(m_)
    for p in parts:
        bpy.data.objects.remove(p)
    ob = link(bpy.data.objects.new(name, out))
    ob.location = loc
    ob.rotation_euler = (-side * math.pi / 2, 0, 0)        # z+ face -> +y (side 1) / -y (side -1)
    return ob

wk = 0
for s in (-1, 1):
    for x in (-10.6, -7.4, 7.4, 10.6):
        wk += 1
        button_wheel('wheel_%d' % wk, (x, s * (GAUGE + 0.3), 1.2), s)

# ---------- the observation platform (kept only on the last coach) ----------
obs = link(bpy.data.objects.new('observation', None)); obs.location = (0, 0, 0)
parts = [box('obs_deck', 3.2, 7.4, 0.5, (-L - 1.8, 0, FLOOR - 0.25), stick, bevel=0.05)]
for k in range(5):
    parts.append(box('obs_plank_%d' % k, 3.2, 0.95, 0.08, (-L - 1.8, -3.0 + k * 1.5, FLOOR + 0.04), raw_stick))
rail = [(-L - 0.4, -3.6, 6.2), (-L - 3.3, -3.4, 6.2), (-L - 3.3, 3.4, 6.2), (-L - 0.4, 3.6, 6.2)]
cd = bpy.data.curves.new('obs_rail', 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.1; cd.bevel_resolution = 2
sp = cd.splines.new('POLY'); sp.points.add(len(rail) - 1)
for i, p in enumerate(rail):
    sp.points[i].co = (*p, 1)
parts.append(link(bpy.data.objects.new('obs_rail', cd))); cd.materials.append(brass)
for z in (-3.4, -1.7, 0, 1.7, 3.4):
    parts.append(cyl('obs_post_%d' % int(z * 10), 0.07, 3.3, (-L - 3.3, z, FLOOR + 1.65), brass, axis='Z', segs=8))
bead = bpy.data.meshes.new('tail_lamp')
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.45); bm.to_mesh(bead); bm.free()
for p in bead.polygons:
    p.use_smooth = True
parts.append(link(bpy.data.objects.new('tail_lamp', bead))); parts[-1].location = (-L - 3.4, 2.6, 7.0); bead.materials.append(bead_red)
for p in parts:
    p.parent = obs

# ---------- bake curves and fonts to meshes for export ----------
dg = bpy.context.evaluated_depsgraph_get()
for ob in list(bpy.data.objects):
    if ob.type in ('CURVE', 'FONT'):
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        nm, par, mw = ob.name, ob.parent, ob.matrix_world.copy()
        mats = list(ob.data.materials)
        bpy.data.objects.remove(ob)
        me.transform(mw)
        new = link(bpy.data.objects.new(nm, me))
        if par:
            new.parent = par
            new.matrix_parent_inverse = par.matrix_world.inverted()
        if not me.materials:
            for m_ in mats:
                me.materials.append(m_)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', 'coach.blend'))
export_glb(os.path.join(ROOT, 'models', 'coach.glb'))

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    for s in (-1, 1):
        box('rail_%d' % s, 60, 0.34, 0.5, (0, s * 2.1, -0.25), steel)
    for k in range(-14, 15):
        box('tie_%d' % k, 0.95, 8.6, 0.25, (k * 2.1, 0, -0.62), mat_wood('tie', (0.6, 0.46, 0.32)))
    cam = studio(target=(0, 0, 6), dist=66, height=0.22, focal=50, fstop=8, cam_az=-0.95, key=1.0)
    render(os.path.join(out, 'coach_full.png'), samples=64)
    aim(cam, (-8.5, -3.5, 3.5), 20, -0.35, 0.12, fstop=5.6)
    cam.data.lens = 55
    render(os.path.join(out, 'coach_macro.png'), samples=64)
