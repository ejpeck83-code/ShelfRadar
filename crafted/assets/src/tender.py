# The tender: a card box painted black, a red paper band and gold pin line, card coal rails flared
# out at the top, a heap of crumpled black-paper coal with cotton snow on it, a bottle-cap water
# hatch, a craft-stick ladder, a matchbox tool box. Button wheels on card bogies with wire springs.
# X along the car (forward = toward the loco), Y lateral, Z up; rail top z = 0.
# Animated parts: wheel_1..8 (origin at the axle), as on the coach.
# Usage: blenv/bin/python tender.py [--render]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, noise
from common import *
from parts import box, cyl, prism, cut, spring, button_wheel

rng = random.Random(1224)
reset()

L, CW = 6.6, 3.55                   # half length, half width of the body (matches the game's tender)
FLOOR, TOP = 2.9, 8.6
GAUGE = 2.1

black = mat_paper('paint_black', (0.03, 0.03, 0.035), fiber=35, rough=0.55, mottle=0.12); black['craft'] = 'paint'
kraft = mat_paper('kraft_liner', (0.55, 0.38, 0.22), fiber=50, rough=0.9, mottle=0.12); kraft['craft'] = 'kraft'
red = mat_paper('paper_red', (0.42, 0.04, 0.03), fiber=70)
gold = mat_simple('gold_paper', (0.78, 0.56, 0.2), rough=0.35, metal=0.8, craft='metal')
coal = mat_paper('paper_coal', (0.018, 0.018, 0.022), fiber=40, rough=0.5)
steel = mat_simple('steel_wire', (0.56, 0.57, 0.6), rough=0.35, metal=1.0, craft='metal')
brass = mat_simple('bottle_cap', (0.78, 0.6, 0.3), rough=0.3, metal=1.0, craft='metal')
button = mat_simple('button_navy', (0.04, 0.06, 0.12), rough=0.25, coat=0.8, craft='plastic')
thread = mat_simple('thread_red', (0.5, 0.06, 0.05), rough=0.8, craft='thread')
stick = mat_wood('craft_stick_black', (0.6, 0.45, 0.3), paint=(0.03, 0.03, 0.035))
raw_stick = mat_wood('craft_stick', (0.78, 0.6, 0.4))
label = mat_paper('matchbox_label', (0.12, 0.2, 0.45), fiber=40)
cotton = mat_cotton()

# ---------- frame ----------
box('frame', 2 * L + 0.9, 2 * CW - 0.4, 1.2, (0, 0, FLOOR - 0.6), stick, bevel=0.06)
for s in (-1, 1):
    box('buffer_beam_%d' % s, 0.5, 2 * CW + 0.6, 1.0, (s * (L + 0.55), 0, FLOOR - 0.7), red, bevel=0.05)

# ---------- the body: card faced with painted paper, bands glued on ----------
for s in (-1, 1):
    y = s * CW
    box('side_card_%d' % s, 2 * L, 0.26, TOP - FLOOR, (0, y, (FLOOR + TOP) / 2), kraft)
    box('side_paint_%d' % s, 2 * L - 0.4, 0.05, TOP - FLOOR - 0.4, (0, y + s * 0.155, (FLOOR + TOP) / 2), black)
    box('band_%d' % s, 2 * L - 0.8, 0.05, 0.55, (0, y + s * 0.2, 5.6), red, rot=((rng.random() - 0.5) * 0.004, 0, 0))
    box('pinline_%d' % s, 2 * L - 0.6, 0.05, 0.16, (0, y + s * 0.22, 6.15), gold)
    box('pinline_lo_%d' % s, 2 * L - 0.6, 0.05, 0.12, (0, y + s * 0.22, 3.4), gold)
    # flared coal rail along the top: a strip of card bent outward
    verts, faces = [], []
    for k in range(13):
        x = -L + 2 * L * k / 12
        verts += [(x, y, TOP - 0.1), (x, y + s * 0.65, TOP + 1.2)]
    for k in range(12):
        faces.append((2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1))
    fl = mesh_obj('coal_rail_%d' % s, verts, faces, smooth=False); fl.data.materials.append(black)
    so = fl.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.2
    # letters: N P E in gold paper
    tc = bpy.data.curves.new('letters_%d' % s, 'FONT'); tc.body = 'N . P . E'; tc.size = 1.1; tc.extrude = 0.015
    tc.align_x = 'CENTER'; tc.align_y = 'CENTER'
    tx = link(bpy.data.objects.new('letters_%d' % s, tc)); tx.location = (0.4, y + s * 0.2, 4.45)
    tx.rotation_euler = (math.pi / 2, 0, 0 if s < 0 else math.pi)
    tc.materials.append(gold)
for s in (-1, 1):
    x = s * L
    box('end_card_%d' % s, 0.26, 2 * CW, TOP - FLOOR, (x, 0, (FLOOR + TOP) / 2), kraft)
    box('end_paint_%d' % s, 0.05, 2 * CW - 0.4, TOP - FLOOR - 0.4, (x + s * 0.155, 0, (FLOOR + TOP) / 2), black)
# the deck the coal sits on
box('coal_deck', 2 * L - 0.3, 2 * CW - 0.3, 0.2, (0.4, 0, TOP - 0.9), kraft)

# ---------- coal: crumpled black paper lumps heaped up, snow on top ----------
lumps = []
for k in range(70):
    a = rng.random() * math.tau
    rr = math.sqrt(rng.random())
    x = -1.0 + math.cos(a) * rr * (L - 1.4)
    y = math.sin(a) * rr * (CW - 0.7)
    heap = 1.0 - rr * 0.7
    z = TOP - 0.6 + heap * 1.6 + rng.random() * 0.4
    r = 0.45 + rng.random() * 0.4
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    off = Vector((rng.random() * 9, rng.random() * 9, k))
    for v in bm.verts:                              # crumpled: big flat facets, sharp creases
        d = v.co.normalized()
        v.co = d * r * (0.75 + 0.45 * noise.noise(d * 1.8 + off))
        v.co.z *= 0.7
    me = bpy.data.meshes.new('coal_%d' % k); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new('coal_%d' % k, me)); ob.location = (x, y, z)
    ob.rotation_euler = (rng.random() * 3, rng.random() * 3, rng.random() * 3)
    me.materials.append(coal)
    lumps.append(ob)
for k in range(6):
    x = -L + 2 + rng.random() * (2 * L - 5)
    y = (rng.random() - 0.5) * 3.2
    cotton_tuft('coal_snow_%d' % k, (x, y, TOP + 1.3 + (1 - abs(y) / 3) * 0.6), 0.8 + rng.random() * 0.5, 700 + k, squash=0.4, mat=cotton)
# water hatch: a bottle cap at the back, crimped edge
prof = []
for k in range(24):
    a = k / 24 * math.tau
    prof.append(a)
hatch = cyl('water_hatch', 1.05, 0.5, (-L + 1.6, 0, TOP + 0.05), brass, axis='Z', segs=42)
bm = bmesh.new(); bm.from_mesh(hatch.data)
for v in bm.verts:                                     # the crimp: 21 flutes round the rim
    rr = math.hypot(v.co.x, v.co.y)
    if rr > 0.6:
        a = math.atan2(v.co.y, v.co.x)
        k = 1 + 0.06 * math.cos(a * 21)
        v.co.x *= k; v.co.y *= k
bm.to_mesh(hatch.data); bm.free()
box('hatch_deck', 2.8, 2 * CW - 0.3, 0.2, (-L + 1.6, 0, TOP - 0.25), black)

# ---------- the back: a craft-stick ladder, a matchbox tool box ----------
for y in (-0.8, 0.8):
    box('ladder_rail_%d' % (y > 0), 0.22, 0.25, 5.4, (-L - 0.3, y, 5.6), raw_stick)
for k in range(5):
    box('ladder_rung_%d' % k, 0.2, 1.8, 0.2, (-L - 0.42, 0, 3.6 + k * 1.05), steel)
box('toolbox', 1.6, 2.6, 1.0, (L - 1.4, 0, TOP + 0.4), kraft, bevel=0.05)
box('toolbox_label', 1.2, 0.02, 0.7, (L - 1.4, -1.31, TOP + 0.4), label)

# ---------- bogies and button wheels ----------
for bx in (-3.6, 3.6):
    box('bogie_bolster_%d' % (bx > 0), 2.0, 5.0, 0.6, (bx, 0, 1.9), black, bevel=0.04)
    for s in (-1, 1):
        y = s * (GAUGE + 0.95)
        prism('bogie_frame_%d_%d' % (bx > 0, s), [(bx - 3.5, 0.9), (bx + 3.5, 0.9), (bx + 3.1, 2.0), (bx - 3.1, 2.0)], y - 0.13, y + 0.13, black)
        for ax in (-1.8, 1.8):
            box('axlebox_%d_%d_%d' % (bx > 0, s, ax > 0), 0.85, 0.35, 0.75, (bx + ax, y + s * 0.2, 1.3), brass, bevel=0.06)
        spring('spring_%d_%d' % (bx > 0, s), (bx, y + s * 0.05, 1.1), steel, h=1.0)
wk = 0
for s in (-1, 1):
    for x in (-5.4, -1.8, 1.8, 5.4):
        wk += 1
        button_wheel('wheel_%d' % wk, (x, s * (GAUGE + 0.3), 1.2), s, button, thread)

# ---------- bake curves and fonts to meshes for export ----------
dg = bpy.context.evaluated_depsgraph_get()
for ob in list(bpy.data.objects):
    if ob.type in ('CURVE', 'FONT'):
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        nm, mw, mats = ob.name, ob.matrix_world.copy(), list(ob.data.materials)
        bpy.data.objects.remove(ob)
        me.transform(mw)
        link(bpy.data.objects.new(nm, me))
        if not me.materials:
            for m_ in mats:
                me.materials.append(m_)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', 'tender.blend'))
export_glb(os.path.join(ROOT, 'models', 'tender.glb'))

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    for s in (-1, 1):
        box('rail_%d' % s, 40, 0.34, 0.5, (0, s * 2.1, -0.25), steel)
    for k in range(-9, 10):
        box('tie_%d' % k, 0.95, 8.6, 0.25, (k * 2.1, 0, -0.62), mat_wood('tie', (0.6, 0.46, 0.32)))
    cam = studio(target=(0, 0, 5.5), dist=40, height=0.3, focal=50, fstop=8, cam_az=-0.9, key=1.0)
    render(os.path.join(out, 'tender_full.png'), samples=64)
