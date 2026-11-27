# Hero pine: a hand-made paper Christmas tree.
# Tiers of fringe-cut construction paper threaded on a birch dowel: each strip folded along its
# middle, drooping and curling a little differently, the paper with real thickness, a lighter cut
# edge and a different green on the back. PVA glue at each tier, torn cotton snow with fibres,
# a folded gold-paper star on top, the dowel standing in a felt snow mound.
# Usage: blenv/bin/python pine.py <variant a|b> [--render]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from common import *

VAR = 'b' if 'b' in sys.argv[1:] else 'a'
for a in sys.argv[1:]:
    if a in ('a', 'b', 'lod'):
        VAR = a
LOD = VAR == 'lod'                 # the scatter pine: same construction, fewer strips, no rims, one layer
SEED = {'a': 7, 'b': 23, 'lod': 11}[VAR]
H = {'a': 28.0, 'b': 22.0, 'lod': 24.0}[VAR]
SEGS = 4 if LOD else 9
rng = random.Random(SEED)

reset()

GREENS = [(0.035, 0.13, 0.065), (0.05, 0.16, 0.075), (0.03, 0.11, 0.06), (0.06, 0.18, 0.08)]
BACKS = [(0.08, 0.22, 0.1), (0.1, 0.25, 0.11)]


def fringe_tier(name, R, z0, droop, mats):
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
    sol.thickness = 0.07; sol.offset = -1; sol.use_rim = not LOD
    sol.material_offset = 1; sol.material_offset_rim = 2
    ob.rotation_euler = ((rng.random() - 0.5) * 0.05, (rng.random() - 0.5) * 0.05, 0)
    # a strip's surface height near its base, for placing snow
    return ob, r_cut, N


# ---------- build ----------
trunk_top = H * 0.9
dowel = bpy.data.meshes.new('dowel')
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.42, radius2=0.36, depth=trunk_top + 2)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, (trunk_top + 2) / 2 - 2))
bm.to_mesh(dowel); bm.free()
for p in dowel.polygons:
    p.use_smooth = True
trunk = link(bpy.data.objects.new('dowel', dowel))
trunk.data.materials.append(mat_wood('birch', (0.82, 0.66, 0.46)))
bev = trunk.modifiers.new('bevel', 'BEVEL'); bev.width = 0.06; bev.segments = 2; bev.limit_method = 'ANGLE'

cotton = mat_cotton()
glue = mat_simple('pva', (0.92, 0.92, 0.86), rough=0.12, coat=1.0, transmission=0.35)
edge = mat_paper('paper_core', (0.72, 0.8, 0.7), fiber=90, rough=0.9, mottle=0.04)
tiers = {'a': 11, 'b': 9, 'lod': 8}[VAR]
for i in range(tiers):
    t = i / (tiers - 1)
    R = H * 0.36 * (1 - t * 0.82) * (0.95 + 0.1 * rng.random())
    z0 = H * 0.16 + t * H * 0.72
    top = mat_paper('paper_%d' % i, GREENS[i % 2] if LOD else rng.choice(GREENS), fiber=70)   # LOD: 2 papers (fewer draws)
    back = mat_paper('paper_back_%d' % i, BACKS[0] if LOD else rng.choice(BACKS), fiber=70)
    ob, r_cut, N = fringe_tier('tier_%d' % i, R, z0, 0.58 + 0.1 * t, [top, back, edge])
    # the fringe is wound round twice: a second, offset layer just under the first fills the gaps
    if not LOD:
        fringe_tier('tier_%d_under' % i, R * 0.93, z0 - 0.45, 0.66 + 0.1 * t, [top, back, edge])
    # PVA blob where the tier is glued to the dowel
    g = bpy.data.meshes.new('glue_%d' % i)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=8 if LOD else 16, v_segments=5 if LOD else 8, radius=0.62); bm.to_mesh(g); bm.free()
    for p in g.polygons:
        p.use_smooth = True
    gob = link(bpy.data.objects.new('glue_%d' % i, g)); gob.location = (0, 0, z0 + 0.02); gob.scale = (1, 1, 0.38)
    g.materials.append(glue)
    if LOD:
        bpy.data.objects.remove(gob)
    # cotton snow caught on the tier
    for k in range(0 if (LOD and i % 2) else 1 if LOD else 2 + (i % 3 == 0)):
        a = rng.random() * math.tau
        rr = r_cut * (1.0 + rng.random() * 0.9)
        zz = z0 - (r_cut - 0.4) * 0.1 - 0.42 * ((rr - r_cut) / max(1, R - r_cut)) ** 1.6 * (R - r_cut) + 0.25
        cotton_tuft('snow_%d_%d' % (i, k), (rr * math.cos(a), rr * math.sin(a), zz), 0.45 + 0.35 * rng.random() * (1 - t * 0.5), SEED * 100 + i * 7 + k, squash=0.55, mat=cotton, hair=not LOD, subdiv=2 if LOD else 3)
cotton_tuft('snow_crown', (0, 0, H * 0.885), 0.75, SEED + 5, squash=0.6, mat=cotton, hair=not LOD, subdiv=2 if LOD else 3)

# a folded gold-paper star on the top of the dowel
gold = mat_paper('gold_paper', (0.78, 0.58, 0.18), fiber=80, rough=0.35)
try:
    gold.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.55
except Exception:
    pass
pts = []
for k in range(10):
    r = 2.1 if k % 2 == 0 else 0.92
    a = math.pi / 2 + k * math.pi / 5
    pts.append((r * math.cos(a), 0, r * math.sin(a)))
v = [(0, -0.5, 0), (0, 0.5, 0)] + pts
f = []
for k in range(10):
    a, b = 2 + k, 2 + (k + 1) % 10
    f.append((0, b, a)); f.append((1, a, b))
star = mesh_obj('star', v, f, smooth=False)
star.data.materials.append(gold)
star.location = (0, 0, trunk_top + 1.6)
star2 = mesh_obj('star_b', v, f, smooth=False)     # a second piece slotted through the first: reads from any side
star2.data.materials.append(gold)
star2.location = (0, 0, trunk_top + 1.6); star2.rotation_euler = (0, 0, math.pi / 2)
if LOD:                                            # forest trees: no star on top
    bpy.data.objects.remove(star); bpy.data.objects.remove(star2)

# felt snow mound the dowel stands in
mound = bpy.data.meshes.new('mound')
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16 if LOD else 40, v_segments=8 if LOD else 20, radius=6.5)
for vtx in bm.verts:
    d = vtx.co.normalized()
    vtx.co *= 1 + 0.08 * noise.noise(d * 2.2 + Vector((SEED, 0, 0)))
    vtx.co.z *= 0.28
    if vtx.co.z < 0:
        vtx.co.z = 0
bm.to_mesh(mound); bm.free()
for p in mound.polygons:
    p.use_smooth = True
mob = link(bpy.data.objects.new('mound', mound))
mob.data.materials.append(mat_felt('felt_snow', (0.86, 0.88, 0.92)))
sol = mob.modifiers.new('felt', 'SOLIDIFY'); sol.thickness = 0.3

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', 'pine_%s.blend' % VAR))
for ob in bpy.data.objects:
    if ob.name.startswith('tier_'):
        planar_uv(ob)
export_glb(os.path.join(ROOT, 'models', 'pine_lod.glb' if LOD else 'pine_hero_%s.glb' % VAR))

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    cam = studio(target=(0, 0, H * 0.52), dist=H * 3.3, height=0.18, focal=60, fstop=8)
    render(os.path.join(out, 'pine_%s_full.png' % VAR), samples=64)
    aim(cam, (H * 0.12, -H * 0.12, H * 0.4), H * 1.0, -0.5, 0.2, fstop=5.6)
    cam.data.lens = 85
    render(os.path.join(out, 'pine_%s_macro.png' % VAR), samples=64)
