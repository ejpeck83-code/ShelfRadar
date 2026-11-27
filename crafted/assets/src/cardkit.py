# The card-building kit shared by the station and the houses: double-wall corrugated board with
# openings cut through every layer, a painted sheet glued on short of the edges, cut-paper window
# frames, scalloped paper shingles, cotton on the roof, masking tape.
# Everything is in cm (1 Blender unit), Z up, a building's front faces -Y.
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from common import *

COTTON_SUBDIV = 3          # houses set 2: they stand in rows of dozens (a tuft is 1280 vs 320 triangles)


def fix_normals(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data); bm.free()


def baked(ob):
    """Apply an object's modifiers (booleans etc.) into a plain mesh, in world space."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.transform(ob.matrix_world)
    new = link(bpy.data.objects.new(ob.name, me))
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


def cyl(name, r, length, loc, mat, axis='Z', segs=24, cap=True, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = link(bpy.data.objects.new(name, me))
    ob.rotation_euler = {'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0), 'Z': (0, 0, 0)}[axis]
    ob.location = loc
    me.materials.append(mat)
    return ob


def opening(name, x, z0, w, h, arch=False, depth=8, round_=False):
    """A cutter prism through the wall: a rectangle (arched on top), or a round porthole."""
    if round_:
        pts = [(x + math.cos(a) * w / 2, z0 + w / 2 + math.sin(a) * w / 2) for a in [k / 20 * math.tau for k in range(20)]]
    else:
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
    ob.hide_render = True
    return ob


def grown(cutters, grow=0.45):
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
        d.hide_render = True
        out.append(d)
    return out


def wall(name, w, profile, cutters, loc, rot_z, TH, kraft, flute, paint):
    """Double-wall board along x: liners at +-TH/2, a fluted core between, every layer cut by the
    openings; the painted sheet on the outside (-y) stops 0.45 cm short of each edge and opening.
    profile: the outline [(x, z) ...] (convex)."""
    def slab(nm, y, thick, mat, inset=0.0):
        cx = sum(p[0] for p in profile) / len(profile)
        cz = sum(p[1] for p in profile) / len(profile)
        pts = []
        for (px, pz) in profile:
            dx, dz = px - cx, pz - cz
            L = math.hypot(dx, dz) or 1
            pts.append((px - dx / L * inset * 1.3, pz - dz / L * inset * 1.3) if inset else (px, pz))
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
    parts = [slab(name + '_liner_out', -TH / 2 + 0.04, 0.08, kraft), slab(name + '_liner_in', TH / 2 - 0.04, 0.08, kraft)]
    P, n = 0.85, int(w / 0.85 * 8)
    verts, faces = [], []
    zmax = max(p[1] for p in profile) + 1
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
    gr = grown(cutters)
    out = []
    for ob in parts + [paintL]:
        for c in (gr if ob is paintL else cutters):
            m = ob.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'; m.use_hole_tolerant = True
        out.append(baked(ob))
    bpy.data.objects.remove(clip)
    for g in gr:
        bpy.data.objects.remove(g)
    for ob in out:
        ob.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rot_z, 4, 'Z') @ ob.matrix_world
    return out


def scallop_strip(name, L, h, sc_w, depth, mat, phase=0.0, thick=0.06, rng=None):
    """A strip of paper with a hand-cut scalloped edge, in its own XY plane: x along the strip,
    straight edge at y = h, scallop tips down to y = -depth. Built as columns (a long concave
    outline does not triangulate cleanly)."""
    rng = rng or random.Random(1)
    n = max(8, int(L / sc_w * 6))                # six columns per scallop
    cols = []
    for i in range(n + 1):
        x = -L / 2 + L * i / n
        t = ((x + L / 2) / sc_w + phase) % 1.0
        y = -math.sin(t * math.pi) * depth * (1 + 0.06 * math.sin(i * 1.3))
        cols.append((x, y))
    verts, faces = [], []
    for (x, y) in cols:
        verts += [(x, h, 0), (x, y, 0)]
    for i in range(len(cols) - 1):
        a = 2 * i
        faces.append((a, a + 1, a + 3, a + 2))
    ob = mesh_obj(name, verts, faces, smooth=False)
    ob.data.materials.append(mat)
    so = ob.modifiers.new('paper', 'SOLIDIFY'); so.thickness = thick
    return ob


def shingled_roof(prefix, L, slope, pitch, ridge_z, TH, board_mat, mats, rows=6, sc_w=1.8, cotton=None, tape=None, rng=None, cotton_n=7, cotton_r=1.5):
    """Two card boards hinged at the ridge (at height ridge_z, ridge along x), rows of scalloped
    paper shingles from the eave up, masking tape over the ridge, cotton batting snow."""
    rng = rng or random.Random(3)
    for s in (-1, 1):
        rb = box('%s_board_%d' % (prefix, s), L, slope, TH, (0, 0, 0), board_mat)
        rb.data.transform(Matrix.Translation((0, s * slope / 2, 0)))
        rb.rotation_euler = (-s * pitch, 0, 0); rb.location = (0, 0, ridge_z)
        for r in range(rows):
            u = slope - (r + 0.55) * slope / rows
            sh = scallop_strip('%s_shingles_%d_%d' % (prefix, s, r), L, slope / rows + 0.45, sc_w, 0.8, mats[(r + (s > 0)) % len(mats)], phase=0.5 * (r % 2), rng=rng)
            sh.data.transform(Matrix.Rotation(math.pi if s > 0 else 0, 4, 'Z'))
            sh.data.transform(Matrix.Translation((0, s * u, TH / 2 + 0.05 + r * 0.025)))
            sh.rotation_euler = (-s * pitch, 0, (rng.random() - 0.5) * 0.004); sh.location = (0, 0, ridge_z)
        if cotton:
            for k in range(cotton_n):
                x = -L / 2 + 2.5 + k * (L - 5) / max(1, cotton_n - 1) + (rng.random() - 0.5) * 1.5
                u = slope * (0.3 + 0.35 * rng.random())
                p = Matrix.Translation((0, 0, ridge_z)) @ Matrix.Rotation(-s * pitch, 4, 'X') @ Vector((x, s * u, TH / 2 + 0.35))
                cotton_tuft('%s_snow_%d_%d' % (prefix, s, k), p, cotton_r * (0.8 + 0.5 * rng.random()), int(rng.random() * 9999), squash=0.3, mat=cotton, hair=True, subdiv=COTTON_SUBDIV)
        if tape:
            t = box('%s_ridge_tape_%d' % (prefix, s), L * 0.98, 1.4, 0.04, (0, 0, 0), tape)
            t.data.transform(Matrix.Translation((0, s * 0.7, TH / 2 + 0.1)))
            t.rotation_euler = (-s * pitch, 0, 0); t.location = (0, 0, ridge_z)


def window(prefix, x, z0, w, h, wall_y, frame, vellum, sill=None, cotton=None, muntins=True, arch=False, rng=None):
    """Cut-paper frame round an opening in a front wall (outer face at wall_y, facing -y), lit
    vellum behind it, a paper cross, a sill with a cotton drift."""
    rng = rng or random.Random(5)
    fy = wall_y - 0.06
    for dx in (-1, 1):
        box('%s_jamb_%d' % (prefix, dx), 0.32, 0.08, h + 0.2, (x + dx * (w / 2 + 0.12), fy, z0 + h / 2), frame, rot=(0, (rng.random() - 0.5) * 0.02, 0))
    box('%s_head' % prefix, w + 0.7, 0.08, 0.32, (x, fy, z0 + h + (w / 2 if arch else 0) + 0.12), frame)
    if muntins:
        box('%s_mull' % prefix, 0.2, 0.08, h - 0.1, (x, fy + 0.5, z0 + h / 2), frame)
        box('%s_bar' % prefix, w - 0.1, 0.08, 0.2, (x, fy + 0.5, z0 + h * 0.55), frame)
    box('%s_vellum' % prefix, w + 0.6, 0.05, h + 0.6 + (w / 2 if arch else 0), (x, wall_y + 1.4, z0 + h / 2 + (w / 4 if arch else 0)), vellum)
    if sill is not None:
        box('%s_sill' % prefix, w + 1.0, 0.9, 0.35, (x, wall_y - 0.4, z0 - 0.15), sill, bevel=0.06)
        if cotton is not None:
            cotton_tuft('%s_sill_snow' % prefix, (x, wall_y - 0.4, z0 + 0.15), 0.65, int(rng.random() * 9999), squash=0.4, mat=cotton, hair=True, subdiv=COTTON_SUBDIV)


def heart_shutter(prefix, x, z0, w, h, wall_y, paint, rng=None):
    """A paper shutter with a heart punched through it."""
    sh = box(prefix, w, 0.1, h, (x, wall_y - 0.1, z0 + h / 2), paint)
    pts = []
    for k in range(24):
        t = k / 24 * math.tau
        hx = 16 * math.sin(t) ** 3
        hz = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((x + hx * w * 0.016, z0 + h * 0.62 + hz * w * 0.016))
    verts = [(px, wall_y - 2, pz) for px, pz in pts] + [(px, wall_y + 2, pz) for px, pz in pts]
    n = len(pts)
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    c = mesh_obj(prefix + '_heart', verts, faces, smooth=False)
    fix_normals(c); fix_normals(sh)
    m = sh.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'; m.use_hole_tolerant = True
    out = baked(sh)
    bpy.data.objects.remove(c)
    return out
