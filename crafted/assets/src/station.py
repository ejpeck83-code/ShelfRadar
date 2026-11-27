# The station hall: an authored architectural miniature.
# Walls are real double-wall board (two liners and a fluted core); windows and the door are cut
# through all three, so the corrugation shows in every reveal. A painted sheet is glued on short of
# the edges. Cut-paper window frames, lit vellum, a furnished interior behind the glass. Roof:
# board under rows of scalloped paper shingles, masking tape on the ridge, cotton batting.
# Canopy on craft sticks with a paper valance, a hand-lettered plank sign, a craft-stick door with
# a felt wreath, a bottle-cap clock, paper-tube chimney.
# Front faces -Y (toward the line). Origin: centre of the hall's footprint, on the platform.
# Usage: blenv/bin/python station.py [--render]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix, noise
from common import *

rng = random.Random(5)
reset()
W, D, H, TH = 48.0, 18.0, 15.0, 1.0
RISE = 6.5

kraft = mat_paper('kraft_liner', (0.55, 0.38, 0.22), fiber=50, rough=0.9, mottle=0.12); kraft['craft'] = 'kraft'
flute = mat_paper('kraft_flute', (0.4, 0.27, 0.15), fiber=50, rough=0.95, mottle=0.1); flute['craft'] = 'kraft'
NP = 'np' in sys.argv[1:]          # the North Pole station at the end of the line: green, its own sign
WALL = (0.06, 0.2, 0.13) if NP else (0.46, 0.06, 0.05)
paint_red = mat_paper('paint_green' if NP else 'paint_red', WALL, fiber=35, rough=0.6, mottle=0.14); paint_red['craft'] = 'paint'
cream = mat_paper('paper_cream', (0.82, 0.74, 0.58), fiber=70);
slate = mat_paper('paper_slate', (0.12, 0.15, 0.2), fiber=60, rough=0.75)
slate2 = mat_paper('paper_slate2', (0.16, 0.19, 0.25), fiber=60, rough=0.75)
vellum = mat_simple('vellum_glow', (0.95, 0.8, 0.55), rough=0.9, emission=(1.0, 0.68, 0.32), strength=3.0, craft='vellum')
interior = mat_paper('interior_wall', (0.62, 0.38, 0.2), fiber=40)
stick = mat_wood('craft_stick', (0.8, 0.64, 0.44))
stick_dark = mat_wood('stick_stain', (0.42, 0.27, 0.16))
plank = mat_wood('plank_paint', (0.3, 0.19, 0.12), paint=(0.24, 0.13, 0.08))
tape_m = mat_paper('masking_tape', (0.82, 0.74, 0.55), fiber=90, rough=0.7); tape_m['craft'] = 'tape'
cotton = mat_cotton()
felt_green = mat_felt('felt_wreath', (0.07, 0.2, 0.12))
red_bead = mat_simple('bead_red', (0.55, 0.04, 0.04), rough=0.25, coat=1.0, craft='plastic')
brass = mat_simple('bottle_cap', (0.78, 0.6, 0.3), rough=0.3, metal=1.0, craft='metal')
white_paint = mat_simple('paint_white', (0.9, 0.88, 0.82), rough=0.6, craft='paint')


def baked(ob):
    """Apply an object's modifiers (booleans etc.) into a plain mesh."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.transform(ob.matrix_world)
    new = link(bpy.data.objects.new(ob.name, me))
    mats = list(ob.data.materials)
    bpy.data.objects.remove(ob)
    return new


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


def opening(name, x, z0, w, h, arch, depth=8):
    """A cutter prism: a rectangle, arched on top if arch."""
    pts = [(x - w / 2, z0), (x + w / 2, z0), (x + w / 2, z0 + h)]
    if arch:
        for k in range(1, 12):
            a = k / 12 * math.pi
            pts.append((x + math.cos(a) * w / 2, z0 + h + math.sin(a) * w / 2))
    pts.append((x - w / 2, z0 + h))
    verts = [(px, -depth / 2, pz) for px, pz in pts] + [(px, depth / 2, pz) for px, pz in pts]
    n = len(pts)
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    ob = mesh_obj(name, verts, faces, smooth=False)
    fix_normals(ob)
    return ob


def fix_normals(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data); bm.free()


def wall(name, w, h, profile, cutters, loc, rot_z, paint=paint_red):
    """Double-wall board: liners at +-TH/2, a vertical fluted core between, all cut by the openings,
    plus the painted sheet stopping 0.45 cm short of every edge and opening."""
    parts = []
    shape = profile                                           # list of (x, z) outline points
    def slab(nm, y, thick, mat, inset=0.0):
        # extrude the outline (shrunk by inset) through y
        cx = sum(p[0] for p in shape) / len(shape)
        pts = shape
        if inset:
            cz = sum(p[1] for p in shape) / len(shape)
            pts = []
            for (px, pz) in shape:
                dx, dz = px - cx, pz - cz
                L = math.hypot(dx, dz) or 1
                pts.append((px - dx / L * inset * 1.3, pz - dz / L * inset * 1.3))
        n = len(pts)
        verts = [(px, y - thick / 2, pz) for px, pz in pts] + [(px, y + thick / 2, pz) for px, pz in pts]
        faces = [tuple(range(n)), tuple(range(n, 2 * n))[::-1]]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, n + i, n + j, j))
        ob = mesh_obj(nm, verts, faces, smooth=False)
        fix_normals(ob)
        ob.data.materials.append(mat)
        return ob
    parts.append(slab(name + '_liner_out', -TH / 2 + 0.04, 0.08, kraft))
    parts.append(slab(name + '_liner_in', TH / 2 - 0.04, 0.08, kraft))
    # fluted core: a sine sheet across x, clipped later by a boolean with the outline prism
    P, n = 0.85, int(w / 0.85 * 8)
    verts, faces = [], []
    zmax = max(p[1] for p in shape) + 1
    for i in range(n + 1):
        x = -w / 2 + w * i / n
        y = (TH / 2 - 0.1) * math.sin(2 * math.pi * x / P)
        verts += [(x, y, -0.5), (x, y, zmax)]
    for i in range(n):
        a = i * 2
        faces.append((a, a + 2, a + 3, a + 1))
    core = mesh_obj(name + '_core', verts, faces, smooth=True)
    core.data.materials.append(flute)
    s = core.modifiers.new('t', 'SOLIDIFY'); s.thickness = 0.035
    clip = slab(name + '_clip', 0, TH * 3, kraft)
    b = core.modifiers.new('clip', 'BOOLEAN'); b.operation = 'INTERSECT'; b.object = clip; b.solver = 'EXACT'; b.use_hole_tolerant = True
    parts.append(core)
    paintL = slab(name + '_paint', -TH / 2 - 0.02, 0.03, paint, inset=0.45)
    out = []
    grown = paint_holes(cutters)                                 # the paint stops short of each opening
    for ob in parts + [paintL]:
        for c in (grown if ob is paintL else cutters):
            m = ob.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'; m.use_hole_tolerant = True
        out.append(baked(ob))
    bpy.data.objects.remove(clip)
    for g in grown:
        bpy.data.objects.remove(g)
    for ob in out:
        ob.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rot_z, 4, 'Z') @ ob.matrix_world
    return out


def paint_holes(cutters, grow=0.45):
    """Slightly bigger copies of the cutters so the paint stops short of the openings."""
    out = []
    for c in cutters:
        d = c.copy(); d.data = c.data.copy(); link(d)
        bm = bmesh.new(); bm.from_mesh(d.data)
        cen = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        for v in bm.verts:
            off = Vector((v.co.x - cen.x, 0, v.co.z - cen.z))
            if off.length:
                v.co += off.normalized() * grow
        bm.to_mesh(d.data); bm.free()
        out.append(d)
    return out


# ---------- the walls ----------
win_x = [-18, -9, 9, 18]
front_cut = [opening('win_%d' % i, x, 4.0, 3.4, 5.2, True) for i, x in enumerate(win_x)]
front_cut.append(opening('door', 0, 0.0, 5.0, 7.5, False))
front_profile = [(-W / 2, 0), (W / 2, 0), (W / 2, H), (-W / 2, H)]
fw = wall('front', W, H, front_profile, front_cut, Vector((0, -D / 2 + TH / 2, 0)), 0)
back_cut = [opening('bwin_%d' % i, x, 4.0, 3.4, 5.2, True) for i, x in enumerate([-12, 12])]
bw = wall('back', W, H, front_profile, back_cut, Vector((0, D / 2 - TH / 2, 0)), 0)
gable = [(-D / 2 + TH, 0), (D / 2 - TH, 0), (D / 2 - TH, H), (0, H + RISE), (-D / 2 + TH, H)]
for s in (-1, 1):
    gc = [opening('gwin_%d' % s, 0, 5.0, 3.0, 4.5, True)]
    wall('gable_%d' % s, D, H + RISE, gable, gc, Vector((s * (W / 2 - TH / 2), 0, 0)), math.pi / 2 * s)
for c in front_cut + back_cut:
    c.hide_render = True; c.hide_viewport = True
for ob in list(bpy.data.objects):
    if ob.name.startswith('gwin_'):
        ob.hide_render = True

# ---------- windows: vellum glow, cut-paper frames, sills with cotton ----------
for x in win_x:
    box('vellum_%d' % x, 3.8, 0.05, 8.2, (x, -D / 2 + TH + 0.35, 4.0 + 3.9), vellum)
    for dx in (-1, 1):
        box('frame_side_%d_%d' % (x, dx), 0.35, 0.1, 5.4, (x + dx * 1.62, -D / 2 - 0.06, 4.0 + 2.6), cream)
    box('frame_mull_%d' % x, 0.22, 0.1, 6.8, (x, -D / 2 - 0.06, 4.0 + 3.3), cream)
    box('frame_bar_%d' % x, 3.2, 0.1, 0.22, (x, -D / 2 - 0.06, 4.0 + 3.0), cream)
    box('sill_%d' % x, 4.4, 1.0, 0.4, (x, -D / 2 - 0.45, 3.8), cream, bevel=0.08)
    cotton_tuft('sill_snow_%d' % x, (x, -D / 2 - 0.45, 4.1), 0.9, 40 + x, squash=0.4, mat=cotton, hair=True)
# ---------- interior: warm room behind the glass ----------
box('interior_floor', W - 2.5, D - 2.5, 0.2, (0, 0, 0.1), mat_paper('interior_floor', (0.35, 0.2, 0.1), fiber=30))
box('interior_back', W - 2.5, 0.2, H - 1, (0, D / 2 - TH - 0.4, (H - 1) / 2), interior)
for x in (-14, 14):
    box('bench_%d' % x, 8, 2, 0.4, (x, D / 2 - 3.5, 2.6), stick_dark, bevel=0.05)
    for dx in (-3.5, 3.5):
        box('bench_leg_%d_%d' % (x, dx), 0.4, 1.8, 2.5, (x + dx, D / 2 - 3.5, 1.25), stick_dark)
ld = bpy.data.lights.new('interior', 'POINT'); ld.energy = 4000; ld.color = (1.0, 0.72, 0.4); ld.shadow_soft_size = 3
lo = link(bpy.data.objects.new('light_interior', ld)); lo.location = (0, 0, 9)

# ---------- door: craft-stick planks, a button knob, a felt wreath with red beads ----------
for k in range(5):
    box('door_plank_%d' % k, 0.95, 0.3, 7.4, (-2.0 + k * 1.0, -D / 2 + TH * 0.5, 3.7), plank, bevel=0.06)
box('door_brace', 4.8, 0.25, 0.9, (0, -D / 2 + TH * 0.5 - 0.25, 3.7), plank, rot=(0, 0.35, 0), bevel=0.05)
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.35, radius2=0.35, depth=0.2)
me = bpy.data.meshes.new('knob'); bm.to_mesh(me); bm.free()
kn = link(bpy.data.objects.new('knob', me)); kn.location = (1.6, -D / 2 - 0.3, 3.5); kn.rotation_euler = (math.pi / 2, 0, 0); me.materials.append(brass)
bpy.ops.mesh.primitive_torus_add(major_radius=1.6, minor_radius=0.5, major_segments=32, minor_segments=12)
wr = bpy.context.active_object; wr.name = 'wreath'; wr.location = (0, -D / 2 - 0.6, 10.2); wr.rotation_euler = (math.pi / 2, 0, 0)
wr.data.materials.append(felt_green)
for k in range(8):
    a = k / 8 * math.tau
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.25, location=(math.cos(a) * 1.6, -D / 2 - 1.05, 10.2 + math.sin(a) * 1.6))
    bpy.context.active_object.data.materials.append(red_bead)

# ---------- the roof: board under scalloped paper shingles, tape on the ridge, cotton ----------
# (cardkit builds the scalloped strips as columns: as one long concave outline they triangulated into
# a flat band, so v1 of this roof showed no scallops at all)
from cardkit import shingled_roof
pitch = math.atan(RISE / (D / 2)); OV = 2.0
slope = (D / 2 + OV) / math.cos(pitch); L = W + 2 * OV
shingled_roof('roof', L, slope, pitch, H + RISE + 0.5, TH, kraft, [slate, slate2], rows=7, sc_w=2.0,
              cotton=cotton, tape=tape_m, rng=rng, cotton_n=9, cotton_r=2.1)

# ---------- chimney: a paper tube, a cotton wisp ----------
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=1.0, radius2=1.0, depth=7)
me = bpy.data.meshes.new('chimney'); bm.to_mesh(me); bm.free()
ch = link(bpy.data.objects.new('chimney', me)); ch.location = (14, 3.5, H + RISE - 0.5)
me.materials.append(mat_paper('paper_brick', (0.38, 0.1, 0.06), fiber=40))
so = ch.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.12
for p in me.polygons:
    p.use_smooth = True

# ---------- clock: a bottle cap with a paper face ----------
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=21, radius1=2.0, radius2=2.0, depth=0.6)
for v in bm.verts:                                    # crimped edge of a bottle cap
    a = math.atan2(v.co.y, v.co.x); r = math.hypot(v.co.x, v.co.y)
    if r > 1.9:
        k = 1 + 0.05 * math.cos(a * 21)
        v.co.x *= k; v.co.y *= k
me = bpy.data.meshes.new('clock_cap'); bm.to_mesh(me); bm.free()
cc = link(bpy.data.objects.new('clock_cap', me)); cc.location = (0, -D / 2 - 0.3, H + 3.2); cc.rotation_euler = (math.pi / 2, 0, 0)
me.materials.append(brass)
box('clock_face', 3.2, 0.05, 3.2, (0, -D / 2 - 0.62, H + 3.2), cream)
box('hand_h', 0.25, 0.05, 1.1, (0.2, -D / 2 - 0.68, H + 3.6), mat_simple('ink', (0.05, 0.05, 0.06), craft='paint'), rot=(0, -0.6, 0))
box('hand_m', 0.18, 0.05, 1.5, (-0.1, -D / 2 - 0.7, H + 3.8), mat_simple('ink2', (0.05, 0.05, 0.06), craft='paint'), rot=(0, 0.2, 0))

# ---------- canopy: craft-stick posts and brackets, board roof, scalloped valance, cotton ----------
CZ0, CY = -D / 2 - 11, 12.0
for x in (-22, -7.5, 7.5, 22):
    box('post_%d' % x, 0.95, 0.25, CY, (x, CZ0 + 0.6, CY / 2), stick, bevel=0.05)
    box('bracket_%d' % x, 0.95, 11, 0.22, (x, CZ0 + 5.6, CY - 1.3), stick, rot=(0.12, 0, 0), bevel=0.04)
cr = box('canopy_board', 50, 12, 0.6, (0, CZ0 + 5.2, CY + 0.6), kraft, rot=(0.1, 0, 0))
cp = box('canopy_paint', 49.2, 11.2, 0.05, (0, CZ0 + 5.2, CY + 0.93), slate, rot=(0.1, 0, 0))
# valance: hand-cut scallops in two layers of paper (cream in front, red behind, offset half a scallop).
# Built as columns from the straight top edge down to the cut edge (a big concave ngon triangulates badly).
def valance(name, mat, y, x0, x1, pitch, top, depth, drop, phase=0.0):
    cols = []
    n = int((x1 - x0) / pitch * 8)
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        t = ((x - x0) / pitch + phase) % 1.0
        z = -drop - math.sin(t * math.pi) * depth * (1 + 0.06 * math.sin(i * 1.7))   # cut by hand: not quite even
        cols.append((x, z))
    verts, faces = [], []
    for (x, z) in cols:
        verts += [(x, 0, top), (x, 0, z)]
    for i in range(len(cols) - 1):
        a = 2 * i
        faces.append((a, a + 1, a + 3, a + 2))
    ob = mesh_obj(name, verts, faces, smooth=False)
    ob.location = (0, y, CY - 0.1)
    ob.data.materials.append(mat)
    so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.06
    return ob
red_paper = mat_paper('paper_red', (0.5, 0.05, 0.05), fiber=70)
valance('valance_back', red_paper, CZ0 - 0.62, -25, 25, 2.0, 0.9, 1.2, 0.5, phase=0.5)
valance('valance', cream, CZ0 - 0.75, -25, 25, 2.0, 0.9, 1.0, 0.35)
for k in range(26):                               # a brass brad at each point where two scallops meet
    cyl_ = bpy.data.meshes.new('brad_%d' % k)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=0.16); bm.to_mesh(cyl_); bm.free()
    for p_ in cyl_.polygons:
        p_.use_smooth = True
    bo = link(bpy.data.objects.new('brad_%d' % k, cyl_)); bo.location = (-25 + k * 2, CZ0 - 0.82, CY + 0.25); bo.scale = (1, 0.45, 1)
    cyl_.materials.append(brass)
for k in range(12):
    cotton_tuft('canopy_snow_%d' % k, (-23 + k * 4.2 + rng.random(), CZ0 + 3 + rng.random() * 5, CY + 1.0 + 0.1 * (k % 3)), 1.6 + rng.random() * 0.8, 120 + k, squash=0.32, mat=cotton, hair=True)

# ---------- the name board: a stained plank, painted letters ----------
box('sign_plank', 32, 0.6, 4.4, (0, CZ0 + 1.0, CY + 3.4), plank, bevel=0.1)
for x in (-13, 13):
    box('sign_leg_%d' % x, 0.95, 0.25, 3.4, (x, CZ0 + 1.4, CY + 1.6), stick, bevel=0.04)
letters = mat_paper('paper_letters', (0.86, 0.8, 0.66), fiber=70)       # cut from cream paper, glued on
tc = bpy.data.curves.new('sign_text', 'FONT'); tc.body = 'NORTH POLE' if NP else 'NORTH POLE EXPRESS'; tc.size = 2.6 if NP else 2.3; tc.extrude = 0.012
tc.align_x = 'CENTER'; tc.align_y = 'CENTER'
tx = link(bpy.data.objects.new('sign_text', tc)); tx.location = (0, CZ0 + 0.66, CY + 3.4); tx.rotation_euler = (math.pi / 2, 0, 0)
tc.materials.append(letters)
for x in (-14, 14):
    box('sign_tape_%d' % x, 1.4, 0.04, 3.0, (x, CZ0 + 0.68, CY + 2.0), tape_m, rot=(0, 0.2 * (1 if x > 0 else -1), 0))

# ---------- tape at the front corners ----------
for x in (-W / 2 + 0.9, W / 2 - 0.9):
    for z in (4.0, 11.0):
        box('corner_tape_%d_%d' % (x, z), 1.5, 0.04, 5.0, (x, -D / 2 - 0.1, z + rng.random()), tape_m, rot=(0, (rng.random() - 0.5) * 0.3, 0))

for ob in list(bpy.data.objects):
    if ob.name.startswith(('win_', 'door', 'bwin_', 'gwin_')) and ob.type == 'MESH' and not ob.data.materials:
        bpy.data.objects.remove(ob)
# text to mesh for export
dg = bpy.context.evaluated_depsgraph_get()
tme = bpy.data.meshes.new_from_object(tx.evaluated_get(dg)); tme.transform(tx.matrix_world)
txm = link(bpy.data.objects.new('sign_text_mesh', tme)); bpy.data.objects.remove(tx)
txm.data.materials.clear(); txm.data.materials.append(letters)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', 'station_np.blend' if NP else 'station.blend'))
export_glb(os.path.join(ROOT, 'models', 'station_np.glb' if NP else 'station.glb'))

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    cam = studio(target=(0, -8, 9), dist=110, height=0.22, focal=50, fstop=8, cam_az=-0.5, key=1.0)
    render(os.path.join(out, 'station_np_full.png' if NP else 'station_full.png'), samples=64)
    aim(cam, (-12, -D / 2, 7), 34, -0.42, 0.12, fstop=5.6)
    cam.data.lens = 60
    render(os.path.join(out, 'station_np_macro.png' if NP else 'station_macro.png'), samples=64)
