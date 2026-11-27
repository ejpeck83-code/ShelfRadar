# The village houses: built like the station, smaller. Double-wall board walls with windows and a
# door cut through, painted paper glued on, cut-paper frames, lit vellum, paper shutters with a
# punched heart, a scalloped paper-shingle roof with cotton snow, a paper-tube chimney, a
# craft-stick door with a bead knob, a felt wreath, hot-glue icicles along the eaves, tape on the
# corners, cotton banked against the front.
#   blenv/bin/python house.py <cottage_a|cottage_b|cottage_c|townhouse_a|townhouse_b> [--render]
# Front faces -Y. Origin: centre of the footprint, on the ground. Saves src/<variant>.blend.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
from common import *
import cardkit
from cardkit import fix_normals, box, cyl, opening, wall, shingled_roof, window, heart_shutter
cardkit.COTTON_SUBDIV = 2

VAR = next((a for a in sys.argv[1:] if a.startswith(('cottage', 'townhouse'))), 'cottage_a')
SPEC = {
    #            W     D     H/floor floors wall                  roof (two papers)                                     shutters              door
    'cottage_a': (16.0, 11.0, 9.0, 1, (0.74, 0.64, 0.46), [(0.1, 0.2, 0.15), (0.13, 0.24, 0.18)], (0.42, 0.06, 0.05), 0.0),
    'cottage_b': (18.0, 12.0, 9.5, 1, (0.12, 0.2, 0.36), [(0.12, 0.14, 0.18), (0.16, 0.18, 0.23)], (0.82, 0.76, 0.62), 5.0),
    'cottage_c': (14.0, 10.5, 8.5, 1, (0.62, 0.42, 0.1), [(0.25, 0.1, 0.08), (0.3, 0.13, 0.1)], (0.08, 0.22, 0.15), -3.6),
    'townhouse_a': (13.0, 12.0, 6.4, 3, (0.06, 0.2, 0.13), [(0.12, 0.14, 0.18), (0.16, 0.18, 0.23)], (0.82, 0.76, 0.62), 0.0),
    'townhouse_b': (15.0, 12.0, 6.4, 2, (0.42, 0.06, 0.05), [(0.1, 0.2, 0.15), (0.13, 0.24, 0.18)], (0.74, 0.64, 0.46), 3.2),
}[VAR]
W, D, FH, FLOORS, WALLC, ROOFC, SHUTC, DOORX = SPEC
H = FH * FLOORS
TOWN = VAR.startswith('townhouse')
rng = random.Random(sum(map(ord, VAR)))
reset()
TH = 0.8
PITCH = 0.75 if TOWN else 0.62
RISE = (D / 2) * math.tan(PITCH)

kraft = mat_paper('kraft_liner', (0.55, 0.38, 0.22), fiber=50, rough=0.9, mottle=0.12); kraft['craft'] = 'kraft'
flute = mat_paper('kraft_flute', (0.4, 0.27, 0.15), fiber=50, rough=0.95, mottle=0.1); flute['craft'] = 'kraft'
paint = mat_paper('paint_wall', WALLC, fiber=35, rough=0.6, mottle=0.14); paint['craft'] = 'paint'
shut = mat_paper('paint_shutter', SHUTC, fiber=35, rough=0.6, mottle=0.1); shut['craft'] = 'paint'
roofs = [mat_paper('roof_paper_%d' % i, c, fiber=60, rough=0.75) for i, c in enumerate(ROOFC)]
cream = mat_paper('paper_cream', (0.82, 0.74, 0.58), fiber=70)
vellum = mat_simple('vellum_glow', (0.95, 0.8, 0.55), rough=0.9, emission=(1.0, 0.68, 0.32), strength=3.0, craft='vellum')
interior = mat_paper('interior_wall', (0.5, 0.3, 0.16), fiber=40)
plank = mat_wood('door_paint', (0.3, 0.19, 0.12), paint=rng.choice([(0.24, 0.13, 0.08), (0.12, 0.16, 0.22), (0.3, 0.05, 0.04)]))
stick = mat_wood('craft_stick', (0.8, 0.64, 0.44))
tape_m = mat_paper('masking_tape', (0.82, 0.74, 0.55), fiber=90, rough=0.7); tape_m['craft'] = 'tape'
cotton = mat_cotton()
felt_green = mat_felt('felt_wreath', (0.07, 0.2, 0.12))
red_bead = mat_simple('bead_red', (0.55, 0.04, 0.04), rough=0.25, coat=1.0, craft='plastic')
brass = mat_simple('brass_bead', (0.78, 0.6, 0.3), rough=0.3, metal=1.0, craft='metal')
brick = mat_paper('paper_brick', (0.38, 0.1, 0.06), fiber=40)
ice = mat_simple('hot_glue', (0.9, 0.95, 1.0), rough=0.05, transmission=0.9, craft='glass')

# ---------- openings ----------
WW, WH = 2.4, 3.0
cols = 3 if W >= 16 else 2
front_cut, wins = [], []
for f in range(FLOORS):
    z0 = f * FH + FH * 0.36
    for i in range(cols):
        x = -W / 2 + W * (i + 0.5) / cols
        if f == 0 and abs(x - DOORX) < WW + 0.6:
            continue
        wins.append((x, z0)); front_cut.append(opening('win_%d_%d' % (f, i), x, z0, WW, WH))
door_w, door_h = 3.0, 5.4
front_cut.append(opening('door', DOORX, 0.0, door_w, door_h))
front = [(-W / 2, 0), (W / 2, 0), (W / 2, H), (-W / 2, H)]
wall('front', W, front, front_cut, Vector((0, -D / 2 + TH / 2, 0)), 0, TH, kraft, flute, paint)
back_cut = [opening('bwin_%d_%d' % (f, i), -W / 2 + W * (i + 0.5) / cols, f * FH + FH * 0.36, WW, WH) for f in range(FLOORS) for i in range(cols)]
wall('back', W, front, back_cut, Vector((0, D / 2 - TH / 2, 0)), 0, TH, kraft, flute, paint)
gable = [(-D / 2 + TH, 0), (D / 2 - TH, 0), (D / 2 - TH, H), (0, H + RISE), (-D / 2 + TH, H)]
for s in (-1, 1):
    gc = [opening('gwin_%d' % s, 0, H + RISE * 0.2, 2.2, 2.2, round_=True)] if (TOWN or VAR == 'cottage_c') else []
    wall('gable_%d' % s, D, gable, gc, Vector((s * (W / 2 - TH / 2), 0, 0)), math.pi / 2 * s, TH, kraft, flute, paint)
    if gc:
        box('gable_vellum_%d' % s, 0.05, 2.6, 2.6, (s * (W / 2 - TH - 0.4), 0, H + RISE * 0.2 + 1.1), vellum)

# ---------- windows, shutters, the door ----------
wy = -D / 2
for k, (x, z0) in enumerate(wins):
    window('w%d' % k, x, z0, WW, WH, wy, cream, vellum, sill=cream, cotton=cotton, rng=rng)
    if not TOWN or z0 < FH:
        for dx in (-1, 1):
            heart_shutter('shutter_%d_%d' % (k, dx), x + dx * (WW / 2 + 0.95), z0 - 0.05, 1.25, WH + 0.1, wy - 0.05, shut, rng=rng)
for f in range(FLOORS):                                  # back windows glow too (seen from the far side)
    for i in range(cols):
        box('bvellum_%d_%d' % (f, i), WW + 0.6, 0.05, WH + 0.6, (-W / 2 + W * (i + 0.5) / cols, D / 2 - TH - 1.2, f * FH + FH * 0.36 + WH / 2), vellum)
box('interior_back', W - 2, 0.2, H - 0.5, (0, 0, H / 2), interior)
for k in range(4):
    box('door_plank_%d' % k, 0.72, 0.28, door_h - 0.1, (DOORX - 1.08 + k * 0.72, -D / 2 + TH * 0.5, door_h / 2), plank, bevel=0.05)
box('door_brace', door_w - 0.2, 0.22, 0.7, (DOORX, -D / 2 + TH * 0.5 - 0.22, door_h * 0.5), plank, rot=(0, 0.4, 0), bevel=0.04)
bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.22, location=(DOORX + 1.0, -D / 2 - 0.25, 2.6))
bpy.context.active_object.data.materials.append(brass)
box('step', door_w + 1.6, 1.6, 0.4, (DOORX, -D / 2 - 0.9, 0.2), stick, bevel=0.05)
bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.34, major_segments=28, minor_segments=10)
wr = bpy.context.active_object; wr.name = 'wreath'; wr.location = (DOORX, -D / 2 - 0.45, door_h - 1.4); wr.rotation_euler = (math.pi / 2, 0, 0)
wr.data.materials.append(felt_green)
for k in range(6):
    a = k / 6 * math.tau + 0.3
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.17, location=(DOORX + math.cos(a) * 1.0, -D / 2 - 0.78, door_h - 1.4 + math.sin(a) * 1.0))
    bpy.context.active_object.data.materials.append(red_bead)
if VAR == 'cottage_b':                                   # a porch hood on craft-stick brackets
    box('porch_board', door_w + 3, 3.2, 0.5, (DOORX, -D / 2 - 1.6, door_h + 1.0), kraft, rot=(0.25, 0, 0))
    box('porch_paint', door_w + 2.8, 3.0, 0.05, (DOORX, -D / 2 - 1.6, door_h + 1.27), roofs[0], rot=(0.25, 0, 0))
    for dx in (-1, 1):
        box('porch_bracket_%d' % dx, 0.25, 3.0, 0.9, (DOORX + dx * (door_w / 2 + 1.0), -D / 2 - 1.5, door_h + 0.4), stick, rot=(0.6, 0, 0))
    cotton_tuft('porch_snow', (DOORX, -D / 2 - 1.6, door_h + 1.7), 1.3, 77, squash=0.35, mat=cotton, subdiv=2)
if TOWN:                                                 # a stepped paper cornice under the eaves
    box('cornice', W + 0.6, 0.6, 0.7, (0, -D / 2 - 0.3, H - 0.35), cream, bevel=0.05)
    for f in range(1, FLOORS):
        box('floor_band_%d' % f, W - 0.6, 0.12, 0.3, (0, -D / 2 - 0.12, f * FH), cream)

# ---------- roof, chimney, icicles ----------
OV = 1.4
slope = (D / 2 + OV) / math.cos(PITCH); L = W + 2 * OV
shingled_roof('roof', L, slope, PITCH, H + RISE + 0.35, TH, kraft, roofs, rows=5 if not TOWN else 6, sc_w=1.6,
              cotton=cotton, tape=tape_m, rng=rng, cotton_n=4 if W < 16 else 5, cotton_r=1.05)
cx = W * 0.27 * (1 if rng.random() < 0.5 else -1)
ch = cyl('chimney', 0.85, RISE + 5.0, (cx, D * 0.18, H + RISE * 0.55 + 1.5), brick, segs=20, cap=False)
so = ch.modifiers.new('t', 'SOLIDIFY'); so.thickness = 0.1
cyl('chimney_rim', 1.05, 0.45, (cx, D * 0.18, H + RISE * 0.55 + 1.5 + (RISE + 5.0) / 2), brick, segs=20)
cotton_tuft('chimney_snow', (cx, D * 0.18, H + RISE * 0.55 + 1.6 + (RISE + 5.0) / 2 + 0.35), 0.9, 31, squash=0.5, mat=cotton, subdiv=2)
eave_z = H + RISE + 0.35 - slope * math.sin(PITCH)
for k in range(int(L / 1.3)):                            # hot-glue icicles along the front eave
    if rng.random() < 0.35:
        continue
    x = -L / 2 + 0.6 + k * 1.3 + (rng.random() - 0.5) * 0.4
    ln = 0.5 + rng.random() * 1.3
    cyl('icicle_%d' % k, 0.16, ln, (x, -(D / 2 + OV) * 0.99 + 0.1, eave_z - ln / 2 - 0.2), ice, segs=8, r2=0.02)
for sx in (-1, 1):                                       # tape folded round the front corners
    for tz in (H * 0.3, H * 0.75):
        box('corner_tape_%d_%d' % (sx, int(tz)), 1.4, 0.04, 4.2, (sx * (W / 2 - 0.7), -D / 2 - 0.08, tz + rng.random()), tape_m, rot=(0, (rng.random() - 0.5) * 0.3, 0))
for k in range(6):                                       # cotton banked against the front wall
    x = -W / 2 + 1 + k * (W - 2) / 5 + (rng.random() - 0.5)
    if abs(x - DOORX) < door_w * 0.7:
        continue
    cotton_tuft('bank_%d' % k, (x, -D / 2 - 1.0, 0.3), 1.3 + rng.random() * 0.6, 200 + k, squash=0.45, mat=cotton, subdiv=2)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', VAR + '.blend'))
export_glb(os.path.join(ROOT, 'models', VAR + '.glb'))

if '--render' in sys.argv:
    out = os.path.join(ROOT, 'renders')
    cam = studio(target=(0, 0, (H + RISE) * 0.5), dist=(W + H) * 2.4, height=0.3, focal=50, fstop=8, cam_az=-0.7, key=1.0)
    render(os.path.join(out, VAR + '_full.png'), samples=48)
