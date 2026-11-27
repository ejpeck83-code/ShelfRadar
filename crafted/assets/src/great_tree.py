# The great tree of the North Pole: the hero pine's construction at 74 cm, dressed.
#  - fringe-cut paper tiers, wound twice, on a thick birch dowel
#  - a bead garland strung on thread, spiralling down the tree
#  - glass-bead bulbs on the strip tips (they glow in the game)
#  - folded paper baubles (faceted origami balls) hung on thread loops
#  - a big slotted gold-paper star
#  - a scalloped red felt tree skirt, blanket-stitched; wrapped presents with ribbon bows
# Origin: the base of the dowel, on the ground. Usage: blenv/bin/python great_tree.py [--render]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, noise
from common import *
from fringe import fringe_tier

rng = random.Random(74)
reset()
H = 74.0
GREENS = [(0.035, 0.13, 0.065), (0.05, 0.16, 0.075), (0.03, 0.11, 0.06), (0.06, 0.18, 0.08)]
BACKS = [(0.08, 0.22, 0.1), (0.1, 0.25, 0.11)]
edge = mat_paper('paper_core', (0.72, 0.8, 0.7), fiber=90, rough=0.9, mottle=0.04)
cotton = mat_cotton()
gold = mat_simple('gold_paper', (0.78, 0.56, 0.2), rough=0.35, metal=0.8, craft='metal')
thread = mat_simple('thread_white', (0.85, 0.82, 0.76), rough=0.8, craft='thread')
beads = [mat_simple('bead_%d' % i, c, rough=0.2, coat=1.0, craft='plastic') for i, c in enumerate([(0.75, 0.55, 0.18), (0.85, 0.85, 0.82), (0.55, 0.04, 0.04)])]
BULBS = [(1.0, 0.3, 0.22), (1.0, 0.78, 0.35), (0.35, 0.85, 0.4), (0.45, 0.65, 1.0), (1.0, 0.95, 0.85)]
bulbs = [mat_simple('bulb_%d' % i, c, rough=0.2, emission=c, strength=6, craft='bulb') for i, c in enumerate(BULBS)]
bauble_m = [mat_paper('bauble_%d' % i, c, fiber=70, rough=0.6) for i, c in enumerate([(0.5, 0.05, 0.04), (0.75, 0.55, 0.18), (0.08, 0.16, 0.42), (0.82, 0.78, 0.68)])]
felt_red = mat_felt('felt_skirt', (0.45, 0.04, 0.04))
felt_snow = mat_felt('felt_snow', (0.86, 0.88, 0.92))
wraps = [mat_paper('wrap_%d' % i, c, fiber=60, rough=0.55) for i, c in enumerate([(0.08, 0.25, 0.14), (0.5, 0.05, 0.04), (0.12, 0.2, 0.42), (0.8, 0.74, 0.58)])]
ribbons = [mat_felt('ribbon_%d' % i, c) for i, c in enumerate([(0.55, 0.05, 0.04), (0.75, 0.55, 0.18), (0.85, 0.85, 0.82)])]


def sphere(name, r, loc, mat, u=10, v=6, flat=False, scale=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = not flat
    ob = link(bpy.data.objects.new(name, me)); ob.location = loc; ob.scale = scale
    me.materials.append(mat)
    return ob


def curve(name, pts, mat, r=0.05):
    cd = bpy.data.curves.new(name, 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = r; cd.bevel_resolution = 1
    sp = cd.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
    ob = link(bpy.data.objects.new(name, cd)); cd.materials.append(mat)
    return ob


# ---------- the dowel and the fringe ----------
trunk_top = H * 0.9
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=1.3, radius2=0.9, depth=trunk_top + 2)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, (trunk_top + 2) / 2 - 2))
me = bpy.data.meshes.new('dowel'); bm.to_mesh(me); bm.free()
for p in me.polygons:
    p.use_smooth = True
link(bpy.data.objects.new('dowel', me)).data.materials.append(mat_wood('birch', (0.82, 0.66, 0.46)))
TIERS = 16
radius_at = []
for i in range(TIERS):
    t = i / (TIERS - 1)
    R = H * 0.36 * (1 - t * 0.84) * (0.95 + 0.1 * rng.random())
    z0 = H * 0.12 + t * H * 0.76
    radius_at.append((z0, R))
    top = mat_paper('paper_%d' % i, GREENS[i % 4], fiber=70)
    back = mat_paper('paper_back_%d' % i, BACKS[i % 2], fiber=70)
    fringe_tier('tier_%d' % i, R, z0, 0.55 + 0.1 * t, [top, back, edge], rng, SEGS=7)
    fringe_tier('tier_%d_under' % i, R * 0.93, z0 - 0.9, 0.62 + 0.1 * t, [top, back, edge], rng, SEGS=7)
    for k in range(2 if i % 2 == 0 else 1):
        a = rng.random() * math.tau
        rr = R * (0.45 + 0.35 * rng.random())
        cotton_tuft('snow_%d_%d' % (i, k), (rr * math.cos(a), rr * math.sin(a), z0 - 0.42 * rr * 0.5 + 0.6), 1.0 + 0.6 * rng.random(), 900 + i * 7 + k, squash=0.5, mat=cotton, subdiv=2)


def surface_r(z):
    """Roughly where the outside of the fringe is at height z (the strips droop below each tier)."""
    best = 0.0
    for (z0, R) in radius_at:
        if z0 - R * 0.55 <= z <= z0 + 0.5:
            best = max(best, R * (1 - 0.45 * max(0.0, (z0 - z) / (R * 0.55 + 1e-3))))
    return best


# ---------- the bead garland: beads strung on a thread, spiralling down ----------
turns, z_top, z_bot = 4.2, H * 0.84, H * 0.16
pts = []
n = 900
for k in range(n + 1):
    t = k / n
    z = z_top - (z_top - z_bot) * t
    a = t * turns * math.tau
    r = max(1.5, surface_r(z) * 0.82)
    sag = 0.8 * abs(math.sin(a * 2.0))            # it hangs between the strips it rests on
    pts.append((r * math.cos(a), r * math.sin(a), z - sag))
curve('garland_thread', pts[::3], thread, r=0.05)
acc = 0.0
for k in range(1, len(pts)):
    acc += (Vector(pts[k]) - Vector(pts[k - 1])).length
    if acc >= 1.05:
        acc = 0.0
        sphere('bead_%d' % k, 0.42, pts[k], beads[(k // 7) % 3], u=8, v=6)

# ---------- glass-bead bulbs on the strip tips ----------
for k in range(64):
    t = (k + rng.random()) / 64
    z = z_bot + (H * 0.86 - z_bot) * t
    a = rng.random() * math.tau
    r = surface_r(z) * 0.96
    if r < 2:
        continue
    sphere('bulb_%d' % k, 0.45, (r * math.cos(a), r * math.sin(a), z - 0.6), bulbs[k % 5], u=10, v=8, scale=(1, 1, 1.35))
    curve('bulb_wire_%d' % k, [(r * 0.9 * math.cos(a), r * 0.9 * math.sin(a), z + 0.2), (r * math.cos(a), r * math.sin(a), z - 0.1)], thread, r=0.04)

# ---------- folded paper baubles on thread loops ----------
for k in range(26):
    t = (k + rng.random()) / 26
    z = z_bot + 2 + (H * 0.8 - z_bot) * t
    a = rng.random() * math.tau
    r = surface_r(z) * 0.9
    if r < 3:
        continue
    br = 1.1 + rng.random() * 0.8
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=br)
    for v in bm.verts:                               # folded by hand: not quite regular
        v.co *= 1 + (rng.random() - 0.5) * 0.08
    me = bpy.data.meshes.new('bauble_%d' % k); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new('bauble_%d' % k, me)); ob.location = (r * math.cos(a), r * math.sin(a), z - br - 0.8)
    ob.rotation_euler = (rng.random(), rng.random(), rng.random())
    me.materials.append(bauble_m[k % 4])
    so = ob.modifiers.new('paper', 'SOLIDIFY'); so.thickness = 0.06
    curve('bauble_loop_%d' % k, [(r * math.cos(a), r * math.sin(a), z - 0.8), (r * math.cos(a), r * math.sin(a), z + 0.3)], thread, r=0.04)

# ---------- the star: two slotted gold-paper pieces, with depth ----------
for piece, rot in (('star', 0.0), ('star_b', math.pi / 2)):
    pts2 = []
    for k in range(10):
        r = 5.2 if k % 2 == 0 else 2.2
        a = math.pi / 2 + k * math.pi / 5
        pts2.append((r * math.cos(a), r * math.sin(a)))
    v = [(0, -0.9, 0), (0, 0.9, 0)] + [(x, 0, z) for x, z in pts2]
    f = []
    for k in range(10):
        a, b = 2 + k, 2 + (k + 1) % 10
        f.append((0, b, a)); f.append((1, a, b))
    st = mesh_obj(piece, v, f, smooth=False)
    st.data.materials.append(gold)
    st.location = (0, 0, trunk_top + 4.6); st.rotation_euler = (0, 0, rot)
cotton_tuft('snow_crown', (0, 0, H * 0.88), 1.4, 99, squash=0.6, mat=cotton, subdiv=2)

# ---------- the skirt: scalloped red felt, blanket-stitched; felt snow under it ----------
NS, RS = 96, 24.0
verts = [(0, 0, 0.55)]
edge_pts = []
for k in range(NS):
    a = k / NS * math.tau
    rr = RS * (1 + 0.06 * abs(math.sin(a * 9)))     # scallops, cut round a plate
    edge_pts.append((rr * math.cos(a), rr * math.sin(a)))
    for f_ in (0.55, 1.0):
        x, y = rr * math.cos(a) * f_, rr * math.sin(a) * f_
        verts.append((x, y, 0.55 + 0.4 * noise.noise(Vector((x * 0.2, y * 0.2, 0))) * f_))
faces = []
for k in range(NS):
    a_in, a_out = 1 + 2 * k, 2 + 2 * k
    b_in, b_out = 1 + 2 * ((k + 1) % NS), 2 + 2 * ((k + 1) % NS)
    faces.append((0, a_in, b_in)); faces.append((a_in, a_out, b_out, b_in))
sk = mesh_obj('skirt', verts, faces, smooth=True)
sk.data.materials.append(felt_red)
so = sk.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.3; so.offset = 1
cd = bpy.data.curves.new('skirt_stitches', 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.06; cd.bevel_resolution = 1
for k in range(0, NS * 3):
    a = k / (NS * 3) * math.tau
    x, y = edge_pts[(k // 3) % NS]
    rr = math.hypot(x, y)
    ix, iy = math.cos(a) * (rr - 0.8), math.sin(a) * (rr - 0.8)
    ox, oy = math.cos(a) * (rr + 0.1), math.sin(a) * (rr + 0.1)
    sp = cd.splines.new('POLY'); sp.points.add(2)
    sp.points[0].co = (ix, iy, 1.25, 1); sp.points[1].co = (ox, oy, 1.25, 1); sp.points[2].co = (ox, oy, 0.6, 1)
link(bpy.data.objects.new('skirt_stitches', cd)); cd.materials.append(thread)
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=14, radius=30)
for v in bm.verts:                                   # a thin felt drift: the skirt lies on top of it
    v.co.z *= 0.012
    if v.co.z < 0:
        v.co.z = 0
me = bpy.data.meshes.new('mound'); bm.to_mesh(me); bm.free()
for p in me.polygons:
    p.use_smooth = True
link(bpy.data.objects.new('mound', me)).data.materials.append(felt_snow)

# ---------- presents: paper-wrapped boxes, felt ribbon, a looped bow ----------
for k, (x, y, sx, sy, sz, rz) in enumerate([(-14, -13, 7, 6, 5, 0.3), (-6, -18, 5, 5, 6.5, -0.2), (9, -16, 8, 5.5, 4.5, 0.15), (15, -6, 5, 5, 4, 0.6)]):
    from mathutils import Matrix
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
    me = bpy.data.meshes.new('present_%d' % k); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new('present_%d' % k, me)); ob.location = (x, y, sz / 2 + 0.85); ob.rotation_euler = (0, 0, rz)
    me.materials.append(wraps[k % 4])
    b = ob.modifiers.new('bev', 'BEVEL'); b.width = 0.12; b.segments = 2
    rib = ribbons[k % 3]
    for (rx, ry, rsx, rsy) in ((0, 0, sx + 0.12, 0.7), (0, 0, 0.7, sy + 0.12)):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co.x *= rsx; v.co.y *= rsy; v.co.z *= sz + 0.12
        me = bpy.data.meshes.new('ribbon_%d' % k); bm.to_mesh(me); bm.free()
        r_ = link(bpy.data.objects.new('ribbon_%d_%d' % (k, rsx > rsy), me)); r_.parent = ob
        me.materials.append(rib)
    for side in (-1, 1):                               # the bow: two flattened felt loops
        bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.28, major_segments=20, minor_segments=8)
        bw = bpy.context.active_object; bw.name = 'bow_%d_%d' % (k, side)
        bw.data.materials.append(rib)
        bw.parent = ob
        bw.location = (side * 0.9, 0, sz / 2 + 0.75); bw.rotation_euler = (math.pi / 2, side * 0.5, 0); bw.scale = (1, 0.7, 1)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', 'great_tree.blend'))
export_glb(os.path.join(ROOT, 'models', 'great_tree.glb'))

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    cam = studio(target=(0, 0, H * 0.48), dist=H * 2.6, height=0.18, focal=55, fstop=8, cam_az=-0.6, key=1.0)
    render(os.path.join(out, 'great_tree_full.png'), samples=48)
    aim(cam, (6, -8, H * 0.4), H * 0.55, -0.6, 0.15, fstop=5.6)
    cam.data.lens = 70
    render(os.path.join(out, 'great_tree_macro.png'), samples=48)
