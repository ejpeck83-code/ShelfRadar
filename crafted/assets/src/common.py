# Shared helpers for the asset scripts (Blender 5.3 as a Python module).
# Units: 1 Blender unit = 1 cm. Z up in Blender (the glTF export turns it to Y up).
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))     # crafted/assets


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'NONE'
    return sc


def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def mesh_obj(name, verts, faces, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return link(bpy.data.objects.new(name, me))


def _nodes(m):
    try:
        m.use_nodes = True
    except Exception:
        pass
    return m.node_tree


def principled(m):
    nt = _nodes(m)
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    return nt, p


def set_in(p, name, v):
    if name in p.inputs:
        p.inputs[name].default_value = v


# ---------- craft materials (procedural for Cycles; baked to images for the game) ----------

def tag(m, craft, color, **kw):
    """What the game needs to rebuild this material with its own craft library (glTF extras)."""
    m['craft'] = craft
    m['color'] = [float(c) for c in color[:3]]
    for k, v in kw.items():
        m[k] = v
    return m


def mat_paper(name, color, fiber=60.0, rough=0.82, mottle=0.08):
    """Construction paper: even colour, soft mottling, fine fibre tooth in the bump."""
    m = bpy.data.materials.new(name)
    tag(m, 'paper', color, rough=rough)
    nt, p = principled(m)
    N, L = nt.nodes, nt.links
    tc = N.new('ShaderNodeTexCoord')
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 0.35; n1.inputs['Detail'].default_value = 4
    L.new(tc.outputs['Object'], n1.inputs['Vector'])
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    c = Vector(color)
    mix.inputs['A'].default_value = (*c, 1)
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (1 - mottle, 1 - mottle, 1 - mottle, 1)
    ramp.color_ramp.elements[1].color = (1 + mottle * 0.4, 1 + mottle * 0.4, 1 + mottle * 0.4, 1)
    L.new(n1.outputs['Fac'], ramp.inputs['Fac'])
    L.new(ramp.outputs['Color'], mix.inputs['B'])
    L.new(mix.outputs['Result'], p.inputs['Base Color'])
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = fiber; n2.inputs['Detail'].default_value = 8; n2.inputs['Roughness'].default_value = 0.7
    L.new(tc.outputs['Object'], n2.inputs['Vector'])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.25; bump.inputs['Distance'].default_value = 0.01
    L.new(n2.outputs['Fac'], bump.inputs['Height'])
    L.new(bump.outputs['Normal'], p.inputs['Normal'])
    set_in(p, 'Roughness', rough)
    set_in(p, 'Sheen Weight', 0.15)
    set_in(p, 'Subsurface Weight', 0.05)
    return m


def mat_felt(name, color, rough=1.0):
    """Felt: fuzzy fibre bump, strong sheen, a little subsurface."""
    m = bpy.data.materials.new(name)
    tag(m, 'felt', color)
    nt, p = principled(m)
    N, L = nt.nodes, nt.links
    tc = N.new('ShaderNodeTexCoord')
    v = N.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = 9
    n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 22; n.inputs['Detail'].default_value = 12; n.inputs['Roughness'].default_value = 0.85
    L.new(tc.outputs['Object'], v.inputs['Vector']); L.new(tc.outputs['Object'], n.inputs['Vector'])
    add = N.new('ShaderNodeMath'); add.operation = 'ADD'
    L.new(v.outputs['Distance'], add.inputs[0]); L.new(n.outputs['Fac'], add.inputs[1])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 1.0; bump.inputs['Distance'].default_value = 0.08
    L.new(add.outputs['Value'], bump.inputs['Height'])
    L.new(bump.outputs['Normal'], p.inputs['Normal'])
    mo = N.new('ShaderNodeTexNoise'); mo.inputs['Scale'].default_value = 0.6
    L.new(tc.outputs['Object'], mo.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB')
    c = color
    ramp.color_ramp.elements[0].color = (c[0] * 0.9, c[1] * 0.9, c[2] * 0.9, 1)
    ramp.color_ramp.elements[1].color = (min(1, c[0] * 1.04), min(1, c[1] * 1.04), min(1, c[2] * 1.04), 1)
    L.new(mo.outputs['Fac'], ramp.inputs['Fac'])
    L.new(ramp.outputs['Color'], p.inputs['Base Color'])
    set_in(p, 'Roughness', rough)
    set_in(p, 'Sheen Weight', 1.0); set_in(p, 'Sheen Roughness', 0.45)
    set_in(p, 'Subsurface Weight', 0.12)
    set_in(p, 'Specular IOR Level', 0.25)
    return m


def mat_cotton(name='cotton'):
    m = bpy.data.materials.new(name)
    tag(m, 'cotton', (0.92, 0.93, 0.95))
    nt, p = principled(m)
    N, L = nt.nodes, nt.links
    tc = N.new('ShaderNodeTexCoord')
    n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 18; n.inputs['Detail'].default_value = 12; n.inputs['Roughness'].default_value = 0.85
    L.new(tc.outputs['Object'], n.inputs['Vector'])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.8; bump.inputs['Distance'].default_value = 0.06
    L.new(n.outputs['Fac'], bump.inputs['Height']); L.new(bump.outputs['Normal'], p.inputs['Normal'])
    set_in(p, 'Base Color', (0.92, 0.93, 0.95, 1))
    set_in(p, 'Roughness', 1.0)
    set_in(p, 'Subsurface Weight', 0.45); set_in(p, 'Subsurface Scale', 0.3)
    set_in(p, 'Sheen Weight', 1.0); set_in(p, 'Sheen Roughness', 0.6)
    return m


def mat_wood(name, color=(0.78, 0.6, 0.4), paint=None, rough=0.7):
    """Birch dowel / craft stick: wave-texture grain; optional paint over it (grain still in the bump)."""
    m = bpy.data.materials.new(name)
    tag(m, 'wood', paint or color, painted=bool(paint))
    nt, p = principled(m)
    N, L = nt.nodes, nt.links
    tc = N.new('ShaderNodeTexCoord')
    w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'Z'
    w.inputs['Scale'].default_value = 0.6; w.inputs['Distortion'].default_value = 6; w.inputs['Detail'].default_value = 3
    L.new(tc.outputs['Object'], w.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB')
    c = color
    ramp.color_ramp.elements[0].color = (c[0] * 0.72, c[1] * 0.68, c[2] * 0.62, 1)
    ramp.color_ramp.elements[1].color = (*c, 1)
    L.new(w.outputs['Fac'], ramp.inputs['Fac'])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.15; bump.inputs['Distance'].default_value = 0.01
    L.new(w.outputs['Fac'], bump.inputs['Height']); L.new(bump.outputs['Normal'], p.inputs['Normal'])
    if paint:
        mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['Factor'].default_value = 0.9
        L.new(ramp.outputs['Color'], mix.inputs['A']); mix.inputs['B'].default_value = (*paint, 1)
        L.new(mix.outputs['Result'], p.inputs['Base Color'])
        set_in(p, 'Roughness', 0.45)
    else:
        L.new(ramp.outputs['Color'], p.inputs['Base Color'])
        set_in(p, 'Roughness', rough)
    return m


def mat_simple(name, color, rough=0.5, metal=0.0, coat=0.0, alpha=1.0, emission=None, strength=0.0, transmission=0.0, craft='simple'):
    m = bpy.data.materials.new(name)
    tag(m, craft, color, rough=rough, metal=metal, glow=list(emission) if emission else [0, 0, 0], strength=strength)
    nt, p = principled(m)
    set_in(p, 'Base Color', (*color, 1))
    set_in(p, 'Roughness', rough); set_in(p, 'Metallic', metal); set_in(p, 'Coat Weight', coat)
    set_in(p, 'Transmission Weight', transmission)
    if emission:
        set_in(p, 'Emission Color', (*emission, 1)); set_in(p, 'Emission Strength', strength)
    if alpha < 1:
        set_in(p, 'Alpha', alpha)
    return m


# ---------- sculpted cotton ----------

def cotton_tuft(name, center, r, seed, squash=0.7, mat=None, hair=True, subdiv=3):
    """A torn tuft of cotton: a lumpy, stretched blob with fine fibres standing off it."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    rnd = random.Random(seed)
    off = Vector((rnd.random() * 50, rnd.random() * 50, rnd.random() * 50))
    for v in bm.verts:
        d = v.co.normalized()
        k = 1 + 0.38 * noise.noise(d * 1.7 + off) + 0.18 * noise.noise(d * 4.3 + off * 2)
        v.co = d * r * k
        v.co.z *= squash
        if v.co.z < -r * 0.25:
            v.co.z = -r * 0.25 + (v.co.z + r * 0.25) * 0.15
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = link(bpy.data.objects.new(name, me))
    ob.location = center
    ob.rotation_euler = (0, 0, rnd.random() * 6.28)
    if mat:
        me.materials.append(mat)
    if hair:
        try:
            mod = ob.modifiers.new('fibres', 'PARTICLE_SYSTEM')
            ps = mod.particle_system.settings
            ps.type = 'HAIR'; ps.count = int(260 * r * r); ps.hair_length = r * 0.55
            ps.use_advanced_hair = True
            ps.brownian_factor = 0.08
            ps.root_radius = 1.0; ps.tip_radius = 0.2; ps.radius_scale = 0.012
            ps.child_type = 'INTERPOLATED'; ps.child_percent = 6; ps.rendered_child_count = 6
            ps.kink = 'CURL'; ps.kink_amplitude = r * 0.08; ps.kink_frequency = 3
            ps.roughness_2 = r * 0.06; ps.roughness_endpoint = r * 0.05
            ps.material_slot = me.materials[0].name if me.materials else ''
        except Exception as e:
            print('no hair:', e)
    return ob


# ---------- studio for gate renders ----------

def studio(target=(0, 0, 10), dist=70, height=0.35, focal=60, fstop=5.6, size=(1280, 720), ground=(0.2, 0.2, 0.21), key=1.0, cam_az=-0.6):
    sc = bpy.context.scene
    # seamless backdrop: floor curving up into a wall
    verts, faces = [], []
    W, R, n = 400, 60, 16
    prof = [(-200, 0)] + [(R * math.sin(a), R - R * math.cos(a)) for a in [i * (math.pi / 2) / n for i in range(n + 1)]] + [(R, 300)]
    prof = [(y - 0, z) for (y, z) in prof]
    for j, (y, z) in enumerate(prof):
        for x in (-W / 2, W / 2):
            verts.append((x, y + 90, z))
    for j in range(len(prof) - 1):
        a, b = j * 2, j * 2 + 2
        faces.append((a, a + 1, b + 1, b))
    bd = mesh_obj('backdrop', verts, faces)
    bd.data.materials.append(mat_simple('studio_grey', ground, rough=0.9))
    # world: a faint grey
    w = bpy.data.worlds.new('world'); sc.world = w
    try:
        w.use_nodes = True
        w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.05, 0.05, 0.055, 1)
        w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    except Exception:
        pass
    T = Vector(target)

    def area(name, pos, energy, size, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.size = size; ld.color = color
        ob = link(bpy.data.objects.new(name, ld)); ob.location = pos
        d = (T - Vector(pos)); ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        return ob
    area('key', (T.x - 70, T.y - 60, T.z + 80), 160000 * key, 50, (1.0, 0.97, 0.92))
    area('fill', (T.x + 80, T.y - 50, T.z + 20), 30000 * key, 90, (0.9, 0.95, 1.0))
    area('rim', (T.x + 30, T.y + 80, T.z + 60), 90000 * key, 40, (0.95, 0.97, 1.0))
    cd = bpy.data.cameras.new('cam'); cd.lens = focal; cd.clip_start = 0.5; cd.clip_end = 5000
    cam = link(bpy.data.objects.new('cam', cd))
    cam.location = (T.x + math.sin(cam_az) * dist, T.y - math.cos(cam_az) * dist, T.z + dist * height)
    cam.rotation_euler = (T - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cd.dof.use_dof = True; cd.dof.focus_distance = (T - cam.location).length; cd.dof.aperture_fstop = fstop
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    return cam


def render(path, samples=96):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    sc.cycles.max_bounces = 6
    try:
        sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'
    except Exception:
        pass
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def aim(cam, target, dist, az, el, fstop=None):
    T = Vector(target)
    cam.location = (T.x + math.sin(az) * dist * math.cos(el), T.y - math.cos(az) * dist * math.cos(el), T.z + dist * math.sin(el))
    cam.rotation_euler = (T - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.dof.focus_distance = (T - cam.location).length
    if fstop:
        cam.data.dof.aperture_fstop = fstop


def planar_uv(ob, scale=1.0, axes=(0, 1)):
    """UVs in centimetres from a planar projection (the game's materials tile in cm)."""
    me = ob.data
    uv = me.uv_layers.new(name='UVMap') if not me.uv_layers else me.uv_layers[0]
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (co[axes[0]] * scale, co[axes[1]] * scale)


def export_glb(path):
    for ob in bpy.data.objects:
        if ob.type == 'MESH' and not ob.data.uv_layers:
            planar_uv(ob)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_extras=True, export_apply=True,
                              export_yup=True, export_cameras=False, export_lights=False)
