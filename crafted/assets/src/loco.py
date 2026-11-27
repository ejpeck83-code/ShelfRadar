# The locomotive: a master model maker's Christmas engine.
# X forward, Y left, Z up; rail top at z = 0, track centre y = 0. Animated parts are separate
# named objects with their origins where the game turns them:
#   driver_L1..3 / driver_R1..3, pilot_L/R, trailing_L/R  (origin at the axle, spin about Y here,
#   which is local Z in three.js), coupling_rod_L/R, main_rod_L/R, crosshead_L/R,
#   empties: headlamp, chimney, firebox.
# Usage: blenv/bin/python loco.py [--render]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
from common import *

rng = random.Random(24)
reset()

red = mat_wood('paint_red', (0.6, 0.45, 0.3), paint=(0.42, 0.04, 0.03))
green = mat_wood('paint_green', (0.6, 0.45, 0.3), paint=(0.05, 0.16, 0.1))
black = mat_simple('paint_black', (0.025, 0.025, 0.03), rough=0.42, coat=0.3, craft='paint')
brass = mat_simple('brass', (0.8, 0.58, 0.26), rough=0.28, metal=1.0, craft='metal')
steel = mat_simple('steel', (0.56, 0.57, 0.6), rough=0.35, metal=1.0, craft='metal')
cream = mat_wood('paint_cream', (0.6, 0.45, 0.3), paint=(0.8, 0.7, 0.52))
for m_ in (red, green, cream):
    m_['finish'] = 'gloss'                      # turned and sanded, enamel laid smooth (the game: gloss)
button = mat_simple('button_plastic', (0.06, 0.07, 0.09), rough=0.25, coat=0.8, craft='plastic')
glass = mat_simple('lamp_glass', (1.0, 0.95, 0.85), rough=0.05, transmission=0.9, craft='glass')
glow = mat_simple('lamp_glow', (1.0, 0.85, 0.6), emission=(1.0, 0.82, 0.5), strength=40, craft='bulb')
fire = mat_simple('firebox_glow', (0.3, 0.12, 0.05), emission=(1.0, 0.42, 0.1), strength=2.5, craft='bulb')
stick = mat_wood('craft_stick_red', (0.6, 0.45, 0.3), paint=(0.3, 0.04, 0.03))
cotton = mat_cotton()


def cyl(name, r, length, loc, mat, axis='X', segs=40, bevel=0.06, r2=None, cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = link(bpy.data.objects.new(name, me))
    ob.rotation_euler = {'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0), 'Z': (0, 0, 0)}[axis]
    ob.location = loc
    me.materials.append(mat)
    if bevel:
        b = ob.modifiers.new('bev', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'
    return ob


def ring(name, R, r, loc, mat, axis='X', segs=48):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=segs, minor_segments=10, location=loc)
    ob = bpy.context.active_object; ob.name = name
    ob.rotation_euler = {'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0), 'Z': (0, 0, 0)}[axis]
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def spun(name, prof, loc, mat, segs=40, thick=0.0):
    """A turned part: profile [(r, z), ...] spun about Z."""
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in prof]
    for a, b in zip(vs, vs[1:]):
        bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segs, use_merge=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = link(bpy.data.objects.new(name, me)); ob.location = loc
    me.materials.append(mat)
    if thick:
        s = ob.modifiers.new('t', 'SOLIDIFY'); s.thickness = thick
    return ob


def box(name, sx, sy, sz, loc, mat, rot=(0, 0, 0), bevel=0.05):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new(name, me)); ob.location = loc; ob.rotation_euler = rot
    me.materials.append(mat)
    if bevel:
        b = ob.modifiers.new('bev', 'BEVEL'); b.width = bevel; b.segments = 2
    return ob


def empty(name, loc):
    e = link(bpy.data.objects.new(name, None)); e.location = loc; e.empty_display_size = 1
    return e


# ---------- frame, running boards, buffer beam, cowcatcher ----------
box('frame', 21, 4.4, 1.4, (-0.5, 0, 2.6), black)
for s in (-1, 1):
    box('running_board_%d' % s, 17.5, 1.5, 0.28, (0.6, s * 3.3, 3.62), black)
    box('board_edge_%d' % s, 17.5, 0.14, 0.32, (0.6, s * 4.06, 3.5), red, bevel=0.03)
box('buffer_beam', 1.2, 8.2, 1.6, (11.3, 0, 2.4), red)
for s in (-1, 1):
    cyl('buffer_%d' % s, 0.35, 1.0, (12.3, s * 3.0, 2.5), steel, axis='X', segs=20, bevel=0.03)
    cyl('buffer_head_%d' % s, 0.65, 0.2, (12.85, s * 3.0, 2.5), steel, axis='X', segs=24, bevel=0.04)
for k in range(9):                                      # the cowcatcher: a fan of painted craft sticks
    yk = -3.4 + k * 0.85
    L = 4.4 - abs(yk) * 0.32
    st = box('cowcatcher_%d' % k, L, 0.8, 0.2, (0, 0, 0), stick, bevel=0.08)
    st.rotation_euler = (0, 0.62, -yk * 0.2)
    st.location = (11.6 + L / 2 * math.cos(0.62) * 0.9, yk * 0.9, 1.2)

# ---------- boiler, smokebox, button door ----------
cyl('boiler', 2.9, 13, (1.3, 0, 6.1), red, segs=48)
for x in (-3.6, 1.0, 5.4):
    ring('band_%d' % int(x * 10), 2.93, 0.13, (x, 0, 6.1), brass)
    for k in range(18):                                 # rivets along each band
        a = k / 18 * math.tau
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.09, segments=8, ring_count=6, location=(x + 0.3, math.cos(a) * 2.95, 6.1 + math.sin(a) * 2.95))
        bpy.context.active_object.data.materials.append(brass)
cyl('smokebox', 3.05, 2.8, (9.2, 0, 6.1), black, segs=48)
cyl('door_button', 2.45, 0.5, (10.85, 0, 6.1), button, segs=48, bevel=0.18)
ring('door_lip', 2.3, 0.18, (11.1, 0, 6.1), button)
for k in range(4):                                      # a sewing button's four holes, sunk in
    a = k * math.pi / 2 + math.pi / 4
    cyl('door_hole_%d' % k, 0.3, 0.4, (11.08, math.cos(a) * 0.75, 6.1 + math.sin(a) * 0.75), mat_simple('hole_%d' % k, (0.0, 0.0, 0.0), rough=0.9, craft='paint'), segs=16, bevel=0.03)
ring('door_hinge_ring', 3.06, 0.1, (10.62, 0, 6.1), brass)

# ---------- chimney, domes, bell, whistle ----------
spun('chimney_stack', [(1.0, 0), (0.95, 2.0), (1.0, 2.6), (1.25, 3.2), (1.5, 3.8), (1.55, 4.1)], (9.0, 0, 8.4), black, thick=0.12)
ring('chimney_cap', 1.55, 0.16, (9.0, 0, 12.5), brass, axis='Z')
empty('chimney', (9.0, 0, 12.7))
spun('steam_dome', [(1.6, 0), (1.55, 0.5)] + [(1.45 * math.cos(a), 0.5 + 1.45 * math.sin(a)) for a in [i / 10 * math.pi / 2 for i in range(11)]], (3.2, 0, 8.3), brass)
spun('sand_dome', [(1.15, 0), (1.1, 0.35)] + [(1.05 * math.cos(a), 0.35 + 1.05 * math.sin(a)) for a in [i / 10 * math.pi / 2 for i in range(11)]], (-0.8, 0, 8.55), red)
spun('bell', [(0.95, 0), (0.88, 0.15), (0.62, 0.7), (0.45, 1.3), (0.32, 1.5), (0.0, 1.55)], (6.4, 0, 9.0), brass)
for s in (-1, 1):
    box('bell_yoke_%d' % s, 0.25, 0.2, 1.6, (6.4, s * 1.05, 9.6), black, bevel=0.03)
box('bell_yoke_top', 0.25, 2.3, 0.22, (6.4, 0, 10.4), black, bevel=0.03)
cyl('whistle', 0.22, 1.3, (-3.9, 0, 9.4), brass, axis='Z', segs=16, bevel=0.03, r2=0.3)

# ---------- headlamp ----------
box('lamp_housing', 2.0, 2.0, 2.0, (10.3, 0, 9.8), black, bevel=0.15)
box('lamp_hood', 2.4, 2.4, 0.3, (10.3, 0, 10.95), black, bevel=0.06)
ring('lamp_rim', 0.9, 0.12, (11.32, 0, 9.8), brass)
cyl('lamp_glass', 0.82, 0.12, (11.32, 0, 9.8), glass, segs=32, bevel=0.03)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, location=(10.9, 0, 9.8)); bpy.context.active_object.name = 'lamp_bulb'
bpy.context.active_object.data.materials.append(glow)
empty('headlamp', (11.45, 0, 9.8))

# ---------- handrails on brass stanchions ----------
for s in (-1, 1):
    cd = bpy.data.curves.new('handrail_%d' % s, 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.08; cd.bevel_resolution = 3
    sp = cd.splines.new('NURBS'); pts = [(-4.8, s * 3.15, 7.7), (0, s * 3.17, 7.75), (5, s * 3.17, 7.72), (9.6, s * 3.25, 7.6)]
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    sp.use_endpoint_u = True
    cd.materials.append(brass)
    link(bpy.data.objects.new('handrail_%d' % s, cd))
    for x in (-3.5, 0.6, 4.6, 8.4):
        cyl('stanchion_%d_%d' % (s, int(x * 10)), 0.07, 0.9, (x, s * 3.05, 7.3), brass, axis='Z', segs=8, bevel=0)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.16, segments=12, ring_count=8, location=(x, s * 3.13, 7.72))
        bpy.context.active_object.data.materials.append(brass)

# ---------- cylinders and slide bars ----------
for s in (-1, 1):
    cyl('cylinder_%d' % s, 1.15, 3.6, (6.6, s * 3.45, 2.7), black, segs=32)
    for x in (4.9, 8.3):
        ring('cyl_band_%d_%d' % (s, int(x * 10)), 1.16, 0.1, (x, s * 3.45, 2.7), brass)
    for dz in (-0.28, 0.28):
        box('slide_bar_%d_%d' % (s, int(dz * 10)), 5.2, 0.18, 0.12, (2.5, s * 3.55, 2.75 + dz), steel, bevel=0.02)

# ---------- the cab: wood panels, an arched window cut, portholes, curved roof ----------
cx0, cx1, cw = -11.6, -4.9, 3.7
for s in (-1, 1):
    side = box('cab_side_%d' % s, cx1 - cx0, 0.35, 8.6, ((cx0 + cx1) / 2, s * cw, 7.7), green, bevel=0.05)
    cut = box('cab_win_cut_%d' % s, 3.4, 4, 3.0, ((cx0 + cx1) / 2 + 0.3, s * cw, 9.0), black, bevel=0)
    arc = cyl('cab_win_arc_%d' % s, 1.7, 4, ((cx0 + cx1) / 2 + 0.3, s * cw, 10.5), black, axis='Y', segs=24, bevel=0)
    for c in (cut, arc):
        m = side.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
        c.hide_render = True; c.hide_viewport = True
    box('cab_trim_%d' % s, cx1 - cx0 + 0.4, 0.14, 0.45, ((cx0 + cx1) / 2, s * (cw + 0.2), 7.4), cream, bevel=0.03)
    # brass number plate
    cyl('plate_%d' % s, 1.0, 0.12, ((cx0 + cx1) / 2 + 0.3, s * (cw + 0.24), 5.6), brass, axis='Y', segs=32, bevel=0.02).scale = (1.4, 1, 1)
    tc = bpy.data.curves.new('num_%d' % s, 'FONT'); tc.body = '24'; tc.size = 1.1; tc.extrude = 0.03; tc.align_x = 'CENTER'; tc.align_y = 'CENTER'
    t = link(bpy.data.objects.new('num_%d' % s, tc)); t.location = ((cx0 + cx1) / 2 + 0.3, s * (cw + 0.33), 5.6)
    t.rotation_euler = (math.pi / 2, 0, 0 if s < 0 else math.pi); tc.materials.append(black)
front = box('cab_front', 0.35, 2 * cw, 8.6, (cx1, 0, 7.7), green, bevel=0.05)
for s in (-1, 1):
    pc = cyl('porthole_cut_%d' % s, 0.85, 3, (cx1, s * 2.0, 10.1), black, axis='X', segs=24, bevel=0)
    m = front.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = pc; m.solver = 'EXACT'
    pc.hide_render = True; pc.hide_viewport = True
    ring('porthole_rim_%d' % s, 0.92, 0.12, (cx1 + 0.2, s * 2.0, 10.1), brass)
# curved roof: an arc of board, overhanging, cotton snow on top
prof = [(4.9 * math.cos(a), 4.9 * math.sin(a)) for a in [math.pi / 2 - 1.1 + i * 2.2 / 20 for i in range(21)]]
verts = [(cx0 - 1.1, y, 8.8 + z - 0.0) for (y, z) in [(p[0], p[1]) for p in prof]] + [(cx1 + 1.1, y, 8.8 + z) for (y, z) in [(p[0], p[1]) for p in prof]]
verts = [(x, y, z) for (x, y, z) in verts]
n = len(prof)
faces = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
roof = mesh_obj('cab_roof', verts, faces)
roof.data.materials.append(black)
so = roof.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.3
box('firebox_back', 0.4, 4.6, 5.0, (cx0 + 0.9, 0, 6.0), black)
box('firebox', 0.25, 1.4, 1.0, (cx0 + 1.15, 0, 4.9), fire, bevel=0.05)          # the fire door's glow
empty('firebox_light', (cx0 + 2.0, 0, 6.0))
for k in range(4):
    cotton_tuft('cab_snow_%d' % k, ((cx0 + cx1) / 2 - 2 + k * 1.4, (rng.random() - 0.5) * 2, 13.5), 0.9, 500 + k, squash=0.4, mat=cotton)

# ---------- wheels: painted wooden centres, twelve spokes, steel tyres, crank pins ----------
def wheel(name, r, loc, side, pin=True):
    parts = []
    cy = loc[1]
    tyre = cyl(name + '_tyre', r, 0.55, (0, 0, 0), steel, axis='Y', segs=48, bevel=0.05)
    inner = cyl(name + '_tyre_cut', r * 0.86, 2, (0, 0, 0), steel, axis='Y', segs=48, bevel=0)
    m = tyre.modifiers.new('c', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = inner; m.solver = 'EXACT'
    inner.hide_render = True; inner.hide_viewport = True
    parts.append(tyre)
    flange = ring(name + '_flange', r * 1.0, r * 0.07, (0, -side * 0.24, 0), steel, axis='Y')
    parts.append(flange)
    rim = ring(name + '_rim', r * 0.84, r * 0.045, (0, 0, 0), red, axis='Y')
    parts.append(rim)
    for k in range(12):
        a = k / 12 * math.tau
        sp = box(name + '_spoke_%d' % k, 0.2, 0.22, r * 0.66, (math.cos(a) * r * 0.48, side * 0.05, math.sin(a) * r * 0.48), red, rot=(0, -a + math.pi / 2, 0), bevel=0.03)
        parts.append(sp)
    hub = cyl(name + '_hub', r * 0.24, 0.6, (0, side * 0.1, 0), brass, axis='Y', segs=24, bevel=0.05)
    parts.append(hub)
    cw_ = box(name + '_counterweight', r * 0.7, 0.3, r * 0.3, (-r * 0.52, side * 0.12, 0), red, bevel=0.06)
    parts.append(cw_)
    if pin:
        parts.append(cyl(name + '_crankpin', 0.2, 0.9, (r * 0.48, side * 0.45, 0), steel, axis='Y', segs=16, bevel=0.03))
    # bake into one object with its origin at the axle
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    mats = []
    for p in parts:
        me = bpy.data.meshes.new_from_object(p.evaluated_get(dg)); me.transform(p.matrix_world)
        for poly in me.polygons:
            mi = p.data.materials[0]
            if mi not in mats:
                mats.append(mi)
            poly.material_index = mats.index(mi)
        tmp = bmesh.new(); tmp.from_mesh(me)
        bm2 = bm
        me2 = bpy.data.meshes.new('tmp'); tmp.to_mesh(me2); tmp.free()
        bm.from_mesh(me2)
        bpy.data.meshes.remove(me2); bpy.data.meshes.remove(me)
    out = bpy.data.meshes.new(name); bm.to_mesh(out); bm.free()
    for m_ in mats:
        out.materials.append(m_)
    for p in parts:
        bpy.data.objects.remove(p)
    bpy.data.objects.remove(inner)
    ob = link(bpy.data.objects.new(name, out)); ob.location = loc
    for p in out.polygons:
        p.use_smooth = True
    return ob


GY = 2.4
for s, tag_ in ((1, 'L'), (-1, 'R')):
    for i, x in enumerate((-6.2, -1.6, 3.0)):
        wheel('driver_%s%d' % (tag_, i + 1), 2.1, (x, s * GY, 2.1), s)
    wheel('pilot_%s' % tag_, 1.15, (9.5, s * GY, 1.15), s, pin=False)
    wheel('trailing_%s' % tag_, 1.35, (-9.8, s * GY, 1.35), s, pin=False)
    # rods, built at rest (crank pins forward, angle 0); origins at their centres
    rod = box('coupling_rod_%s' % tag_, 9.6, 0.2, 0.42, (-1.6 + 1.0, s * (GY + 0.65), 2.1), steel, bevel=0.06)
    for x in (-6.2, -1.6, 3.0):                  # bosses in the rod's own frame (origin at its centre)
        bo = cyl('rod_boss_%s_%d' % (tag_, int(x * 10)), 0.36, 0.26, (x + 1.6, 0, 0), steel, axis='Y', segs=20, bevel=0.04)
        bo.parent = rod
    xh = -1.6 + 1.0 + math.sqrt(6.4 ** 2 - (2.75 - 2.1) ** 2)
    mr = box('main_rod_%s' % tag_, 6.4, 0.18, 0.38, ((xh + (-0.6)) / 2, s * (GY + 0.9), (2.75 + 2.1) / 2), steel, bevel=0.05)
    mr.rotation_euler = (0, -math.atan2(2.75 - 2.1, xh + 0.6), 0)
    box('crosshead_%s' % tag_, 0.9, 0.3, 0.7, (xh, s * (GY + 1.2), 2.75), steel, bevel=0.05)

# bake the boolean cuts into the meshes, then the cutters can go
dg = bpy.context.evaluated_depsgraph_get()
for ob in list(bpy.data.objects):
    if ob.type == 'MESH' and any(m.type == 'BOOLEAN' for m in ob.modifiers):
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        ob.modifiers.clear()
        ob.data = me
# leftover cutter objects out of the export
for ob in list(bpy.data.objects):
    if ob.hide_render and ob.type == 'MESH':
        bpy.data.objects.remove(ob)
for ob in list(bpy.data.objects):                 # text to mesh
    if ob.type == 'FONT':
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); me.transform(ob.matrix_world)
        t = link(bpy.data.objects.new(ob.name + '_mesh', me)); bpy.data.objects.remove(ob)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', 'loco.blend'))
export_glb(os.path.join(ROOT, 'models', 'locomotive.glb'))

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    # rails to stand on
    for s in (-1, 1):
        box('rail_%d' % s, 60, 0.34, 0.5, (0, s * 2.1, -0.25), steel, bevel=0.02)
    for k in range(-14, 15):
        box('tie_%d' % k, 0.95, 8.6, 0.25, (k * 2.1, 0, -0.62), mat_wood('tie', (0.6, 0.46, 0.32)), bevel=0.05)
    cam = studio(target=(1, 0, 6), dist=62, height=0.22, focal=50, fstop=8, cam_az=-0.95, key=1.0)
    render(os.path.join(out, 'loco_full.png'), samples=64)
    aim(cam, (-1.5, -2.6, 2.8), 22, -0.25, 0.1, fstop=5.6)
    cam.data.lens = 60
    render(os.path.join(out, 'loco_macro.png'), samples=64)
    aim(cam, (4, 0, 5.5), 48, -2.3, 0.18, fstop=8)
    cam.data.lens = 50
    render(os.path.join(out, 'loco_front.png'), samples=64)
