# Shared parts for the rolling stock (coach, tender): card prisms, boolean cuts, coiled-wire springs,
# 4-hole button wheels. Materials are passed in.
import math
import bpy, bmesh
from mathutils import Vector
from common import *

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


def spring(name, loc, steel, r=0.28, h=0.9, turns=5):
    cd = bpy.data.curves.new(name, 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.055; cd.bevel_resolution = 2
    sp = cd.splines.new('POLY'); n = turns * 10
    sp.points.add(n)
    for k in range(n + 1):
        a = k / 10 * math.tau
        sp.points[k].co = (loc[0] + math.cos(a) * r, loc[1] + math.sin(a) * r, loc[2] + h * k / n, 1)
    ob = link(bpy.data.objects.new(name, cd)); cd.materials.append(steel)
    return ob

def button_wheel(name, loc, side, button, thread, r=1.2):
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

