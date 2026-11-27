# Felt snow terrain module (60 x 40 cm): how a model maker builds a snowy corner of a layout.
#  - a base of double-wall corrugated board: two liners and a real fluted core, cut edges showing
#  - hill formers (crumpled-paper lumps) under a sheet of white felt draped by cloth simulation,
#    so it settles into soft folds and droops over the board's edges
#  - a scalloped felt drift on top, blanket-stitched round its edge with embroidery thread
#  - torn cotton batting banks
# Usage: blenv/bin/python snow_module.py [--render]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, noise
from common import *

rng = random.Random(41)
reset()
sc = bpy.context.scene
W, D = 60.0, 40.0
kraft = mat_paper('kraft_liner', (0.55, 0.38, 0.22), fiber=50, rough=0.9, mottle=0.12)
kraft['craft'] = 'kraft'
flute_m = mat_paper('kraft_flute', (0.42, 0.28, 0.16), fiber=50, rough=0.95, mottle=0.1)
flute_m['craft'] = 'kraft'
felt = mat_felt('felt_snow', (0.86, 0.88, 0.92))
felt2 = mat_felt('felt_drift', (0.93, 0.94, 0.96))
thread = mat_simple('thread_blue', (0.32, 0.45, 0.66), rough=0.8, craft='thread')
cotton = mat_cotton()

# ---------- the base board: liners + a real fluted core ----------
BT = 1.2                       # board thickness: top liner, flutes, bottom liner
for z, name in ((0.0, 'liner_bottom'), (BT - 0.06, 'liner_top')):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= W; v.co.y *= D; v.co.z = v.co.z * 0.06 + z + 0.03
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new(name, me)); me.materials.append(kraft)
# the flute: a sine-wave sheet running along x, between the liners
P = 0.85                        # flute pitch (cm)
n = int(W / P * 8)
verts, faces = [], []
for i in range(n + 1):
    x = -W / 2 + W * i / n
    z = 0.06 + (BT - 0.12) * (0.5 + 0.5 * math.sin(2 * math.pi * x / P))
    verts += [(x, -D / 2, z), (x, D / 2, z)]
for i in range(n):
    a = i * 2
    faces.append((a, a + 2, a + 3, a + 1))
fl = mesh_obj('flute', verts, faces)
fl.data.materials.append(flute_m)
s = fl.modifiers.new('paper', 'SOLIDIFY'); s.thickness = 0.04

# ---------- hill formers: crumpled paper lumps the felt is draped over ----------
formers = []
for k, (x, y, r, h) in enumerate([(-14, 6, 13, 12.0), (11, 9, 11, 8.5), (21, -8, 7, 5.0), (-23, -12, 8, 6.0), (1, -6, 7, 3.5)]):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
    for v in bm.verts:
        d = v.co.normalized()
        v.co = Vector((d.x * r, d.y * r * 0.85, d.z * h)) * (1 + 0.12 * noise.noise(d * 2.3 + Vector((k, 0, 0))))
        if v.co.z < 0:
            v.co.z = 0
    me = bpy.data.meshes.new('former_%d' % k); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new('former_%d' % k, me)); ob.location = (x, y, BT)
    ob.modifiers.new('col', 'COLLISION')
    ob.collision.thickness_outer = 0.05
    formers.append(ob)
board_col = bpy.data.objects['liner_top']
board_col.modifiers.new('col', 'COLLISION')

# ---------- the felt sheet, dropped by cloth simulation ----------
FW, FD = W + 6, D + 6
bpy.ops.mesh.primitive_grid_add(x_subdivisions=110, y_subdivisions=74, size=1)
sheet = bpy.context.active_object
sheet.name = 'felt_sheet'
sheet.scale = (FW, FD, 1)
bpy.ops.object.transform_apply(scale=True)
for v in sheet.data.vertices:          # a little slack so it settles into folds
    v.co.x *= 1.0 + 0.04 * noise.noise(Vector((v.co.y * 0.1, 3, 0)))
sheet.location = (0, 0, BT + 15)
cl = sheet.modifiers.new('cloth', 'CLOTH')
cs = cl.settings
cs.quality = 6; cs.mass = 0.4; cs.tension_stiffness = 40; cs.compression_stiffness = 40
cs.shear_stiffness = 20; cs.bending_stiffness = 6; cs.air_damping = 2
cl.collision_settings.distance_min = 0.12
cl.collision_settings.use_self_collision = False
sc.frame_start, sc.frame_end = 1, 110
for f in range(1, 111):
    sc.frame_set(f)
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(sheet.evaluated_get(dg))
me.transform(sheet.matrix_world)                 # bake the sheet's placement into the mesh
felt_ob = link(bpy.data.objects.new('felt', me))
bpy.data.objects.remove(sheet)
for p in felt_ob.data.polygons:
    p.use_smooth = True
felt_ob.data.materials.append(felt)
s = felt_ob.modifiers.new('thick', 'SOLIDIFY'); s.thickness = 0.28; s.offset = 1
sub = felt_ob.modifiers.new('soft', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
for ob in formers:
    ob.hide_render = True; ob.hide_viewport = True

# ---------- a scalloped felt drift, blanket-stitched ----------
def surface_z(x, y):
    """Height of the draped felt at (x, y): cast down onto it."""
    hit, loc, nrm, idx = felt_ob.ray_cast(Vector((x, y, 40)), Vector((0, 0, -1)))
    return (loc.z if hit else BT) + 0.28, (nrm if hit else Vector((0, 0, 1)))

dg = bpy.context.evaluated_depsgraph_get()
cx, cy, rx, ry = -12.0, 7.0, 13.0, 8.0
pts = []
NS = 60
for i in range(NS):
    a = i / NS * math.tau
    sc_ = 1 + 0.07 * math.sin(a * 9) + 0.04 * math.sin(a * 23 + 1)      # scallops, cut by hand
    pts.append((cx + math.cos(a) * rx * sc_, cy + math.sin(a) * ry * sc_))
# a fan from the centre, projected onto the felt
verts = [(cx, cy, surface_z(cx, cy)[0] + 0.05)]
for (x, y) in pts:
    for k in (0.5, 1.0):
        xx, yy = cx + (x - cx) * k, cy + (y - cy) * k
        verts.append((xx, yy, surface_z(xx, yy)[0] + 0.05))
faces = []
for i in range(NS):
    a_in, a_out = 1 + 2 * i, 2 + 2 * i
    b_in, b_out = 1 + 2 * ((i + 1) % NS), 2 + 2 * ((i + 1) % NS)
    faces.append((0, a_in, b_in))
    faces.append((a_in, a_out, b_out, b_in))
drift = mesh_obj('felt_drift', verts, faces)
drift.data.materials.append(felt2)
s = drift.modifiers.new('thick', 'SOLIDIFY'); s.thickness = 0.32; s.offset = 1
sub = drift.modifiers.new('soft', 'SUBSURF'); sub.levels = 2; sub.render_levels = 2
# blanket stitch: a stitch over the edge every 0.7 cm, joined along the edge by a running thread
perim = []
for i in range(NS):
    x0, y0 = pts[i]; x1, y1 = pts[(i + 1) % NS]
    L = math.hypot(x1 - x0, y1 - y0)
    for k in range(max(1, int(L / 0.7))):
        t = k / max(1, int(L / 0.7))
        perim.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
cd = bpy.data.curves.new('stitches', 'CURVE'); cd.dimensions = '3D'
cd.bevel_depth = 0.045; cd.bevel_resolution = 2
for j, (x, y) in enumerate(perim):
    dx, dy = x - cx, y - cy
    Ln = math.hypot(dx, dy) or 1
    ix, iy = x - dx / Ln * 0.45, y - dy / Ln * 0.45            # into the felt
    zt = surface_z(x, y)[0] + 0.4
    zi = surface_z(ix, iy)[0] + 0.4
    sp = cd.splines.new('POLY'); sp.points.add(2)
    sp.points[0].co = (ix, iy, zi, 1)
    sp.points[1].co = (x + dx / Ln * 0.05, y + dy / Ln * 0.05, zt, 1)
    sp.points[2].co = (x + dx / Ln * 0.12, y + dy / Ln * 0.12, zt - 0.36, 1)
st = link(bpy.data.objects.new('stitches', cd))
cd.materials.append(thread)

# ---------- cotton batting banks ----------
for k in range(9):
    x = 4 + k * 2.6 + rng.random()
    y = -15 + math.sin(k * 0.7) * 2 + rng.random()
    z, nrm = surface_z(x, y)
    cotton_tuft('bank_%d' % k, (x, y, z + 0.3), 1.6 + rng.random() * 1.1, 300 + k, squash=0.5, mat=cotton)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', 'snow_module.blend'))
# the game gets the sheet without the subdivision (smooth normals carry it; 80k triangle budget) and
# without the hidden formers
for ob in formers:
    bpy.data.objects.remove(ob)
for ob in bpy.data.objects:
    for m in getattr(ob, 'modifiers', []):
        if m.type == 'SUBSURF':
            m.levels = 0
export_glb(os.path.join(ROOT, 'models', 'felt_snow_module.glb'))
for ob in bpy.data.objects:
    for m in getattr(ob, 'modifiers', []):
        if m.type == 'SUBSURF':
            m.levels = m.render_levels

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    cam = studio(target=(0, 0, 4), dist=100, height=0.38, focal=50, fstop=8, cam_az=-0.55, key=1.2)
    render(os.path.join(out, 'snow_module_full.png'), samples=64)
    aim(cam, (-4, -9, 4), 36, -0.35, 0.22, fstop=5.6)
    cam.data.lens = 70
    render(os.path.join(out, 'snow_module_macro.png'), samples=64)
