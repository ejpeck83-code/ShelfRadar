# The people: peg-doll figures a model maker would make for a Christmas layout.
#  - a turned birch head, painted skin, black bead eyes, painted cheeks, a stitched smile
#  - dowel legs with painted boots
#  - a felt coat (spun bell shape) with a blanket-stitched hem and bead buttons
#  - felt arms ending in mittens; a felt scarf with snipped fringe tails
#  - hats: knitted beanie with a cotton pom-pom, a felt elf hat with a bell, the conductor's felt
#    cap with a brass badge (and his felt moustache and tin lantern)
# All eight figures go in one file (people.glb). Each figure, h = 8 cm, faces -Y, feet at z = 0:
#   fig_<name>                    the figure (the game scales it to each person's height)
#     <name>_body                 breathes (the game scales it)
#       <name>_head               at the neck, turns
#       <name>_arm_0 / _arm_1     shoulder pivots at x -1.55 / +1.55, swing about the front axis
#       conductor_lantern         where the lantern's light sits
# Usage: blenv/bin/python people.py [--render]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector
from common import *

rng = random.Random(8)
reset()
SKINS = [(0.94, 0.78, 0.66), (0.85, 0.64, 0.5), (0.6, 0.4, 0.28), (0.95, 0.82, 0.72)]
black_bead = mat_simple('bead_black', (0.02, 0.02, 0.025), rough=0.15, coat=1.0, craft='plastic')
cheek = mat_paper('paint_cheek', (0.85, 0.42, 0.4), fiber=30); cheek['craft'] = 'paint'
smile_t = mat_simple('thread_smile', (0.45, 0.12, 0.1), rough=0.8, craft='thread')
boot = mat_wood('boot_paint', (0.6, 0.45, 0.3), paint=(0.04, 0.04, 0.05))
brass = mat_simple('brass', (0.8, 0.6, 0.28), rough=0.3, metal=1.0, craft='metal')
cotton = mat_cotton()
thread_w = mat_simple('thread_cream', (0.85, 0.8, 0.7), rough=0.8, craft='thread')
tin = mat_simple('tin', (0.2, 0.21, 0.24), rough=0.4, metal=0.9, craft='metal')
glass = mat_simple('lantern_glass', (1.0, 0.95, 0.85), rough=0.05, transmission=0.9, craft='glass')
flame = mat_simple('lantern_glow', (1.0, 0.8, 0.5), emission=(1.0, 0.78, 0.45), strength=12, craft='bulb')
FELTS = {}
DOWEL = mat_wood('dowel', (0.82, 0.66, 0.46))


def felt(c):
    k = tuple(round(x, 3) for x in c)
    if k not in FELTS:
        FELTS[k] = mat_felt('felt_%d' % len(FELTS), c)
    return FELTS[k]


def skin_mat(i):
    return mat_wood('skin_%d' % i, (0.82, 0.66, 0.46), paint=SKINS[i])


def obj(name, me, mat, parent, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    for p in me.polygons:
        p.use_smooth = smooth
    ob = link(bpy.data.objects.new(name, me))
    me.materials.append(mat)
    ob.parent = parent; ob.location = loc; ob.rotation_euler = rot; ob.scale = scale
    return ob


def sphere_me(name, r, u=16, v=10):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return me


def cyl_me(name, r1, r2, h, segs=16):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=h)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return me


def spun_me(name, prof, segs=28):
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in prof]
    for a, b in zip(vs, vs[1:]):
        bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segs, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.001)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return me


def empty(name, parent, loc):
    e = link(bpy.data.objects.new(name, None)); e.parent = parent; e.location = loc; e.empty_display_size = 0.5
    return e


def curve_obj(name, pts, mat, parent, r=0.04):
    cd = bpy.data.curves.new(name, 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = r; cd.bevel_resolution = 1
    sp = cd.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
    ob = link(bpy.data.objects.new(name, cd)); cd.materials.append(mat); ob.parent = parent
    return ob


def figure(name, x, coat, skin, hat=None, hatc=None, scarf=None, mitten=(0.45, 0.06, 0.05), conductor=False):
    root = empty('fig_' + name, None, (x, 0, 0))
    body = empty(name + '_body', root, (0, 0, 0))
    cm = felt(coat)
    # legs and boots
    for s in (-1, 1):
        obj('%s_leg_%d' % (name, s), cyl_me('%s_leg_%d' % (name, s), 0.42, 0.42, 1.6), DOWEL, body, (s * 0.6, 0, 0.95))
        obj('%s_boot_%d' % (name, s), sphere_me('%s_boot_%d' % (name, s), 0.55), boot, body, (s * 0.6, -0.15, 0.3), scale=(0.9, 1.25, 0.6))
    # the coat: felt spun into a bell, a little uneven
    prof = [(0.01, 1.3), (1.78, 1.38), (1.9, 2.4), (1.72, 3.8), (1.32, 5.0), (0.72, 5.5), (0.01, 5.62)]
    me = spun_me(name + '_coat', prof)
    for v in me.vertices:
        a = math.atan2(v.co.y, v.co.x)
        v.co.x *= 1 + 0.03 * math.sin(a * 3 + x); v.co.y *= 1 + 0.03 * math.cos(a * 2 + x)
    co = obj(name + '_coat', me, cm, body)
    so = co.modifiers.new('felt', 'SOLIDIFY'); so.thickness = 0.12
    # blanket stitch round the hem
    pts = []
    for k in range(37):
        a = k / 36 * math.tau
        pts += [(math.cos(a) * 1.82, math.sin(a) * 1.82, 1.36), (math.cos(a) * 1.86, math.sin(a) * 1.86, 1.75), (math.cos(a + 0.08) * 1.82, math.sin(a + 0.08) * 1.82, 1.36)]
    curve_obj(name + '_hem', pts, thread_w, body, r=0.035)
    for i in range(3):                                    # bead buttons down the front
        z = 2.6 + i * 0.85
        rr = 1.9 - (z - 2.4) * (0.18 / 1.4) - 0.02
        obj('%s_button_%d' % (name, i), sphere_me('%s_button_%d' % (name, i), 0.17, 10, 6), brass if conductor else black_bead, body, (0, -rr, z))
    if scarf:
        bpy.ops.mesh.primitive_torus_add(major_radius=0.95, minor_radius=0.34, major_segments=24, minor_segments=8)
        sc = bpy.context.active_object; sc.name = name + '_scarf'; sc.parent = body; sc.location = (0, 0, 5.35)
        sc.scale = (1, 1, 0.8); sc.data.materials.append(felt(scarf))
        for k, dx in enumerate((-0.25, 0.3)):             # two tails with snipped fringe
            verts, faces = [], []
            L_ = 2.0 - k * 0.4
            for j in range(9):
                t = j / 8
                verts += [(dx - 0.28, -1.05 - 0.05 * t, 5.2 - L_ * t), (dx + 0.28, -1.05 - 0.05 * t, 5.2 - L_ * t)]
            for j in range(8):
                faces.append((2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2))
            for f_ in range(4):                           # the fringe: little strips past the end
                fx = dx - 0.24 + f_ * 0.16
                b = len(verts)
                verts += [(fx - 0.05, -1.1, 5.2 - L_), (fx + 0.05, -1.1, 5.2 - L_), (fx + 0.05, -1.12, 5.2 - L_ - 0.45), (fx - 0.05, -1.12, 5.2 - L_ - 0.45)]
                faces.append((b, b + 1, b + 2, b + 3))
            tl = mesh_obj('%s_scarf_tail_%d' % (name, k), verts, faces, smooth=False)
            tl.data.materials.append(felt(scarf)); tl.parent = body
            so = tl.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.1
    # the head: a turned wooden ball, painted, with a face
    head = empty(name + '_head', body, (0, 0, 6.75))
    hr = 1.45
    sm = skin_mat(skin)
    obj(name + '_head_ball', sphere_me(name + '_head_ball', hr, 24, 16), sm, head)
    obj(name + '_neck', cyl_me(name + '_neck', 0.5, 0.55, 0.7), sm, head, (0, 0, -1.45))
    for s in (-1, 1):
        obj('%s_eye_%d' % (name, s), sphere_me('%s_eye_%d' % (name, s), 0.19, 10, 8), black_bead, head, (s * 0.5, -hr * 0.92, 0.15), scale=(0.85, 0.6, 1.1))
        obj('%s_cheek_%d' % (name, s), cyl_me('%s_cheek_%d' % (name, s), 0.26, 0.26, 0.03, 12), cheek, head, (s * 0.82, -hr * 0.86 + 0.02, -0.3), rot=(math.pi / 2 - 0.35, 0, s * 0.55))
    obj(name + '_nose', sphere_me(name + '_nose', 0.2, 10, 8), sm, head, (0, -hr * 1.0, -0.1))
    curve_obj(name + '_smile', [(-0.38, -hr * 0.93, -0.5), (-0.15, -hr * 0.97, -0.66), (0.15, -hr * 0.97, -0.66), (0.38, -hr * 0.93, -0.5)], smile_t, head, r=0.05)
    if hat == 'beanie':
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=hr * 1.08)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.05], context='VERTS')
        me = bpy.data.meshes.new(name + '_beanie'); bm.to_mesh(me); bm.free()
        bn = obj(name + '_beanie', me, felt(hatc), head, (0, 0, hr * 0.15))
        so = bn.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.12
        bpy.ops.mesh.primitive_torus_add(major_radius=hr * 1.06, minor_radius=0.22, major_segments=28, minor_segments=8)
        rb = bpy.context.active_object; rb.name = name + '_beanie_rib'; rb.parent = head; rb.location = (0, 0, hr * 0.2)
        rb.data.materials.append(felt(hatc))
        cotton_tuft(name + '_pompom', (0, 0, 0), 0.5, int(x * 10) + 3, squash=0.95, mat=cotton, subdiv=2)
        pp = bpy.data.objects[name + '_pompom']; pp.parent = head; pp.location = (0, 0, hr * 1.3)
    elif hat == 'elf':
        prof = [(hr * 1.06, 0), (hr * 0.8, 1.2), (0.5, 2.6), (0.15, 3.6), (0.01, 4.0)]
        me = spun_me(name + '_elfhat', prof, 20)
        for v in me.vertices:                             # the tip flops over
            t = max(0.0, v.co.z - 1.5) / 2.5
            v.co.y += t * t * 1.8; v.co.z -= t * t * 0.8
        eh = obj(name + '_elfhat', me, felt(hatc), head, (0, 0, hr * 0.3))
        so = eh.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.1
        obj(name + '_bell', sphere_me(name + '_bell', 0.32, 12, 8), brass, head, (0, 1.85, hr * 0.3 + 3.25))
        bpy.ops.mesh.primitive_torus_add(major_radius=hr * 1.05, minor_radius=0.25, major_segments=28, minor_segments=8)
        rb = bpy.context.active_object; rb.name = name + '_hat_cuff'; rb.parent = head; rb.location = (0, 0, hr * 0.3)
        rb.data.materials.append(felt((0.88, 0.85, 0.8)))
    elif hat == 'cap':
        obj(name + '_cap', cyl_me(name + '_cap', hr * 0.98, hr * 1.04, hr * 0.7, 24), felt(hatc), head, (0, 0, hr * 0.78))
        obj(name + '_cap_top', cyl_me(name + '_cap_top', hr * 1.08, hr * 1.04, 0.18, 24), felt(hatc), head, (0, 0, hr * 1.16))
        obj(name + '_peak', cyl_me(name + '_peak', hr * 0.75, hr * 0.75, 0.1, 20), felt((0.03, 0.04, 0.08)), head, (0, -hr * 0.55, hr * 0.42), scale=(1, 0.7, 1))
        obj(name + '_badge', sphere_me(name + '_badge', 0.24, 10, 8), brass, head, (0, -hr * 0.98, hr * 0.82), scale=(1, 0.5, 1))
    elif hat == 'hair':
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=hr * 1.04)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.25 or (v.co.y < -0.6 and v.co.z < 0.55)], context='VERTS')
        me = bpy.data.meshes.new(name + '_hair'); bm.to_mesh(me); bm.free()
        hh = obj(name + '_hair', me, felt(hatc), head)
        so = hh.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.12
    if conductor:                                         # a felt moustache
        for s in (-1, 1):
            obj('%s_moustache_%d' % (name, s), sphere_me('%s_moustache_%d' % (name, s), 0.7, 14, 8), felt((0.92, 0.9, 0.86)), head, (s * 0.45, -hr * 0.9, -0.42), scale=(0.95, 0.4, 0.42), rot=(0, s * 0.25, 0))
    # arms: felt tubes from the shoulder, mittens
    for i, s in enumerate((-1, 1)):
        # the arm hangs against the coat, following its bell, a rounded felt shoulder on top
        piv = empty('%s_arm_%d' % (name, i), body, (s * 1.55, 0, 4.7))
        obj('%s_sleeve_%d' % (name, i), cyl_me('%s_sleeve_%d' % (name, i), 0.46, 0.4, 2.5, 16), cm, piv, (s * 0.3, 0.05, -1.2), rot=(0, s * 0.24, 0))
        obj('%s_shoulder_%d' % (name, i), sphere_me('%s_shoulder_%d' % (name, i), 0.47, 16, 10), cm, piv, (s * 0.02, 0.05, -0.02))
        obj('%s_cuff_%d' % (name, i), sphere_me('%s_cuff_%d' % (name, i), 0.41, 16, 8), cm, piv, (s * 0.6, 0.05, -2.42), scale=(1, 1, 0.45))
        obj('%s_mitten_%d' % (name, i), sphere_me('%s_mitten_%d' % (name, i), 0.42, 14, 10), felt(mitten), piv, (s * 0.66, -0.02, -2.82), scale=(0.9, 0.8, 1.15))
        if conductor and i == 1:                           # the tin lantern
            lt = empty(name + '_lantern', piv, (0.6, -0.4, -3.0))
            obj(name + '_lantern_base', cyl_me(name + '_lantern_base', 0.62, 0.62, 0.22, 16), tin, lt, (0, 0, -0.7))
            obj(name + '_lantern_cap', cyl_me(name + '_lantern_cap', 0.15, 0.65, 0.4, 16), tin, lt, (0, 0, 0.8))
            obj(name + '_lantern_glass', cyl_me(name + '_lantern_glass', 0.52, 0.52, 1.3, 16), glass, lt, (0, 0, 0.0))
            obj(name + '_lantern_flame', sphere_me(name + '_lantern_flame', 0.22, 10, 8), flame, lt, (0, 0, -0.1), scale=(1, 1, 1.5))
            for k in range(4):
                a = k / 4 * math.tau + 0.4
                obj('%s_lantern_post_%d' % (name, k), cyl_me('%s_lantern_post_%d' % (name, k), 0.05, 0.05, 1.5, 6), tin, lt, (math.cos(a) * 0.55, math.sin(a) * 0.55, 0.05))
            curve_obj(name + '_lantern_handle', [(-0.4, 0, 1.0), (-0.3, 0, 1.6), (0.3, 0, 1.6), (0.4, 0, 1.0)], tin, lt, r=0.05)
    return root


# the cast (x spacing only matters for the studio render)
figure('conductor', -15, (0.06, 0.08, 0.18), 0, hat='cap', hatc=(0.06, 0.08, 0.16), mitten=(0.04, 0.04, 0.05), conductor=True)
figure('pax_a', -10, (0.45, 0.06, 0.05), 1, hat='beanie', hatc=(0.86, 0.82, 0.72), mitten=(0.08, 0.2, 0.15))
figure('pax_b', -5, (0.6, 0.42, 0.1), 3, hat='beanie', hatc=(0.08, 0.22, 0.17))
figure('pax_c', 0, (0.08, 0.2, 0.15), 2, hat='hair', hatc=(0.12, 0.07, 0.04), scarf=(0.45, 0.06, 0.05))
for i, (coat, hc) in enumerate([((0.08, 0.24, 0.13), (0.08, 0.24, 0.13)), ((0.45, 0.06, 0.05), (0.45, 0.06, 0.05)), ((0.06, 0.17, 0.25), (0.08, 0.24, 0.13)), ((0.08, 0.24, 0.13), (0.45, 0.06, 0.05))]):
    figure('elf_%d' % i, 5 + i * 5, coat, i % 4, hat='elf', hatc=hc, scarf=(0.88, 0.85, 0.8), mitten=(0.45, 0.06, 0.05) if i % 2 == 0 else (0.08, 0.24, 0.13))

# bake curves to meshes (keep parents)
dg = bpy.context.evaluated_depsgraph_get()
for ob in list(bpy.data.objects):
    if ob.type == 'CURVE':
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        nm, par, mats = ob.name, ob.parent, list(ob.data.materials)
        loc = ob.location.copy()
        bpy.data.objects.remove(ob)
        new = link(bpy.data.objects.new(nm, me)); new.parent = par; new.location = loc
        if not me.materials:
            for m_ in mats:
                me.materials.append(m_)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', 'people.blend'))
export_glb(os.path.join(ROOT, 'models', 'people.glb'))

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    cam = studio(target=(0, 0, 4.5), dist=48, height=0.15, focal=50, fstop=8, cam_az=-0.25, key=1.0)
    render(os.path.join(out, 'people_full.png'), samples=48)
    aim(cam, (-12.5, 0, 5.5), 13, -0.35, 0.1, fstop=4)
    cam.data.lens = 70
    render(os.path.join(out, 'people_macro.png'), samples=48)
