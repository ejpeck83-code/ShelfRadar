# The texture stage: gives an asset its own baked albedo atlas.
#   blenv/bin/python bake.py <blend name> <model name> <size> [--nosubsurf]
# Opens assets/src/<blend name>.blend (saved by the asset's build script), applies every modifier, unwraps
# all meshes into one shared atlas, adds the wear a hand-built model picks up to each material:
#   - paint worn through to the card or wood on the edges (painted card, painted sticks, enamel)
#   - grime and old glue in the creases (ambient occlusion, warm and dark)
#   - brush streaks running one way in the paint
#   - pilling and fibre clumps on felt, handling marks on paper
# and bakes the lot to assets/textures/<name>_albedo.png. The materials are then rewired to that
# image and the model exported to assets/models/<name>.glb with the image embedded (JPEG).
# The glTF extras (craft, colour ...) stay on every material: the game still knows what each surface is.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from common import ROOT

args = [a for a in sys.argv[1:] if not a.startswith('--')]
SRC, NAME, SIZE = args[0], args[1], int(args[2])
NOSUB = '--nosubsurf' in sys.argv
BLEND = os.path.join(ROOT, 'src', SRC + '.blend')
bpy.ops.wm.open_mainfile(filepath=BLEND)
sc = bpy.context.scene
vl = bpy.context.view_layer

# ---------- 1. plain meshes: curves and text to mesh, modifiers applied, helpers out ----------
for ob in list(bpy.data.objects):
    if ob.type in ('LIGHT', 'CAMERA'):
        bpy.data.objects.remove(ob)
for ob in bpy.data.objects:
    for m in getattr(ob, 'modifiers', []):
        if m.type == 'SUBSURF' and NOSUB:
            m.levels = 0
        if m.type == 'PARTICLE_SYSTEM':
            m.show_viewport = False
for ob in list(bpy.data.objects):
    if ob.type not in ('MESH', 'CURVE', 'FONT'):
        continue
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    if ob.type == 'MESH':
        ob.modifiers.clear()
        ob.data = me
    else:                                            # curve / text: a mesh object in its place
        new = bpy.data.objects.new(ob.name + '_m', me)
        sc.collection.objects.link(new)
        new.matrix_world = ob.matrix_world.copy()
        new.parent = ob.parent
        if ob.parent:
            new.matrix_parent_inverse = ob.matrix_parent_inverse.copy()
        bpy.data.objects.remove(ob)
for ob in list(bpy.data.objects):                    # hidden construction helpers (cutters, formers)
    if ob.type == 'MESH' and (ob.hide_render or ob.hide_get() or not ob.data.polygons):
        bpy.data.objects.remove(ob)
meshes = [ob for ob in bpy.data.objects if ob.type == 'MESH']
print('bake: %d meshes' % len(meshes))

# ---------- 2. one atlas for the whole asset ----------
for ob in bpy.data.objects:
    ob.hide_set(False); ob.hide_viewport = False
bpy.ops.object.select_all(action='DESELECT')
for ob in meshes:
    ob.select_set(True)
    me = ob.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap')
vl.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)   # even texel density
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.reveal()
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.pack_islands(rotate=True, margin=0.002)
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- 3. wear, then bake the colour (emission bake: exactly the colour, any BSDF) ----------
img = bpy.data.images.new(NAME + '_albedo', SIZE, SIZE, alpha=False)
img.colorspace_settings.name = 'sRGB'
SUBSTRATE = {'paint': (0.55, 0.38, 0.22), 'wood': (0.78, 0.6, 0.4)}          # what shows through worn paint
NOWEAR = ('bulb', 'vellum', 'glass')


def base_color_socket(nt):
    p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    return p, (p.inputs['Base Color'] if p else None)


def wear(m):
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    p, bc = base_color_socket(nt)
    craft = m.get('craft', 'paper')
    out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    # the colour as authored
    if bc is not None and bc.is_linked:
        col = bc.links[0].from_socket
    else:
        rgb = N.new('ShaderNodeRGB')
        rgb.outputs[0].default_value = tuple(bc.default_value) if bc is not None else (0.8, 0.8, 0.8, 1)
        col = rgb.outputs[0]
    tc = N.new('ShaderNodeTexCoord')
    if craft not in NOWEAR:
        painted = craft == 'paint' or (craft == 'wood' and m.get('painted')) or (craft == 'metal' and m.get('painted'))
        if painted:
            # edge wear: where the bevel normal leans off the true normal, an edge; broken up by noise
            bev = N.new('ShaderNodeBevel'); bev.samples = 4; bev.inputs['Radius'].default_value = 0.12
            geo = N.new('ShaderNodeNewGeometry')
            dot = N.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
            L.new(bev.outputs['Normal'], dot.inputs[0]); L.new(geo.outputs['Normal'], dot.inputs[1])
            inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
            L.new(dot.outputs['Value'], inv.inputs[1])
            nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 6
            L.new(tc.outputs['Object'], nz.inputs['Vector'])
            mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
            L.new(inv.outputs['Value'], mul.inputs[0]); L.new(nz.outputs['Fac'], mul.inputs[1])
            ramp = N.new('ShaderNodeMapRange'); ramp.inputs['From Min'].default_value = 0.035; ramp.inputs['From Max'].default_value = 0.09
            L.new(mul.outputs['Value'], ramp.inputs['Value'])
            sub = SUBSTRATE['wood' if craft == 'wood' else 'paint']
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'
            L.new(ramp.outputs['Result'], mx.inputs['Factor'])
            L.new(col, mx.inputs['A']); mx.inputs['B'].default_value = (*sub, 1)
            col = mx.outputs['Result']
            # brush streaks, one way across the part
            mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.5, 0.5, 9.0)
            L.new(tc.outputs['Object'], mp.inputs['Vector'])
            st = N.new('ShaderNodeTexNoise'); st.inputs['Scale'].default_value = 3.0; st.inputs['Detail'].default_value = 4
            L.new(mp.outputs['Vector'], st.inputs['Vector'])
            sr = N.new('ShaderNodeMapRange'); sr.inputs['To Min'].default_value = 0.95; sr.inputs['To Max'].default_value = 1.04
            L.new(st.outputs['Fac'], sr.inputs['Value'])
            sm = N.new('ShaderNodeMix'); sm.data_type = 'RGBA'; sm.blend_type = 'MULTIPLY'; sm.inputs['Factor'].default_value = 1.0
            L.new(col, sm.inputs['A']); L.new(sr.outputs['Result'], sm.inputs['B'])
            col = sm.outputs['Result']
        if craft == 'felt':
            vo = N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 7.0; vo.feature = 'F1'
            L.new(tc.outputs['Object'], vo.inputs['Vector'])
            pr = N.new('ShaderNodeMapRange'); pr.inputs['From Max'].default_value = 0.25
            pr.inputs['To Min'].default_value = 0.88; pr.inputs['To Max'].default_value = 1.0
            L.new(vo.outputs['Distance'], pr.inputs['Value'])
            pm = N.new('ShaderNodeMix'); pm.data_type = 'RGBA'; pm.blend_type = 'MULTIPLY'; pm.inputs['Factor'].default_value = 1.0
            L.new(col, pm.inputs['A']); L.new(pr.outputs['Result'], pm.inputs['B'])
            col = pm.outputs['Result']
        if craft in ('paper', 'kraft', 'tape'):
            # handling: a few soft grubby smudges and a faint pencil-grey cast
            hn = N.new('ShaderNodeTexNoise'); hn.inputs['Scale'].default_value = 0.25; hn.inputs['Detail'].default_value = 3
            L.new(tc.outputs['Object'], hn.inputs['Vector'])
            hr = N.new('ShaderNodeMapRange'); hr.inputs['From Min'].default_value = 0.55; hr.inputs['From Max'].default_value = 0.75
            hr.inputs['To Min'].default_value = 1.0; hr.inputs['To Max'].default_value = 0.9
            L.new(hn.outputs['Fac'], hr.inputs['Value'])
            hm = N.new('ShaderNodeMix'); hm.data_type = 'RGBA'; hm.blend_type = 'MULTIPLY'; hm.inputs['Factor'].default_value = 1.0
            L.new(col, hm.inputs['A']); L.new(hr.outputs['Result'], hm.inputs['B'])
            col = hm.outputs['Result']
        # grime and dried glue in the creases: occlusion, toward a warm dark
        ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = 1.2
        ar = N.new('ShaderNodeMapRange'); ar.inputs['To Min'].default_value = 0.55; ar.inputs['To Max'].default_value = 1.0
        L.new(ao.outputs['AO'], ar.inputs['Value'])
        gm = N.new('ShaderNodeMix'); gm.data_type = 'RGBA'; gm.blend_type = 'MULTIPLY'; gm.inputs['Factor'].default_value = 1.0
        L.new(col, gm.inputs['A'])
        tint = N.new('ShaderNodeMix'); tint.data_type = 'RGBA'
        L.new(ar.outputs['Result'], tint.inputs['Factor'])
        tint.inputs['A'].default_value = (0.42, 0.33, 0.24, 1); tint.inputs['B'].default_value = (1, 1, 1, 1)
        L.new(tint.outputs['Result'], gm.inputs['B'])
        col = gm.outputs['Result']
    em = N.new('ShaderNodeEmission')
    L.new(col, em.inputs['Color'])
    for l in list(out.inputs['Surface'].links):
        L.remove(l)
    L.new(em.outputs['Emission'], out.inputs['Surface'])
    tex = N.new('ShaderNodeTexImage'); tex.image = img
    N.active = tex


mats = []
for ob in meshes:
    for slot in ob.material_slots:
        if slot.material and slot.material not in mats:
            mats.append(slot.material)
for m in mats:
    m.use_nodes = True
    wear(m)
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 8
sc.render.bake.margin = 6
sc.render.bake.use_clear = True
bpy.ops.object.select_all(action='DESELECT')
for ob in meshes:
    ob.select_set(True)
vl.objects.active = meshes[0]
bpy.ops.object.bake(type='EMIT', margin=6)
os.makedirs(os.path.join(ROOT, 'textures'), exist_ok=True)
img.filepath_raw = os.path.join(ROOT, 'textures', NAME + '_albedo.png')
img.file_format = 'PNG'
img.save()
print('bake: saved', img.filepath_raw)

# ---------- 4. export: every material shows the atlas (the game reads extras for the rest) ----------
for m in mats:
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    p = nt.nodes.new('ShaderNodeBsdfPrincipled')
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(p.outputs['BSDF'], o.inputs['Surface'])
    if m.get('craft') not in NOWEAR:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
        nt.links.new(t.outputs['Color'], p.inputs['Base Color'])
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'models', NAME + '.glb'), export_format='GLB', export_extras=True,
                          export_apply=True, export_yup=True, export_cameras=False, export_lights=False,
                          export_image_format='JPEG', export_jpeg_quality=88)
print('bake: exported', NAME)
