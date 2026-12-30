"""Taller común de hands.py y guns.py: piezas, materiales, texturas y los brazos del soldado.
Al importarlo deja la escena vacía. Se modela con el cañón hacia +y, que en el juego es hacia delante."""
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

SIDE = 1024

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8


def pick(*objects):
    for o in bpy.data.objects:
        o.select_set(o in objects)
    bpy.context.view_layer.objects.active = objects[0]


def new(name, bm, skin, soft=.0006, turns=2):
    """Malla con los cantos matados: sin ellos el metal no coge brillo."""
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    mesh.materials.append(skin)
    if soft:
        m = o.modifiers.new('soft', 'BEVEL')
        m.width, m.segments, m.limit_method, m.angle_limit, m.use_clamp_overlap = soft, turns, 'ANGLE', np.radians(35), True
    return o


def slab(name, outline, half, skin, soft=.0006, x=0., turns=2):
    """Perfil visto de lado, en (y, z), con grosor a lo ancho."""
    bm = bmesh.new()
    left = [bm.verts.new((x - half, y, z)) for y, z in outline]
    right = [bm.verts.new((x + half, y, z)) for y, z in outline]
    bm.faces.new(left)
    bm.faces.new(right[::-1])
    for k in range(len(outline)):
        n = (k + 1) % len(outline)
        bm.faces.new((left[n], left[k], right[k], right[n]))
    return new(name, bm, skin, soft, turns)


def box(name, x0, x1, y0, y1, z0, z1, skin, soft=.0006):
    return slab(name, [(y0, z0), (y1, z0), (y1, z1), (y0, z1)], (x1 - x0) / 2, skin, soft, (x0 + x1) / 2)


def rod(name, a, b, r, skin, sides=20, soft=.0004):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r, radius2=r, depth=(b - a).length, matrix=Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4())
    return new(name, bm, skin, soft)


def cut(o, *tools):
    """Resta unas piezas a otra, antes de matar los cantos."""
    for t in tools:
        t.modifiers.clear()
        m = o.modifiers.new('cut', 'BOOLEAN')
        m.object, m.operation, m.solver = t, 'DIFFERENCE', 'EXACT'
        pick(o)
        bpy.ops.object.modifier_move_to_index(modifier='cut', index=0)
        bpy.ops.object.modifier_apply(modifier='cut')
        bpy.data.objects.remove(t)
    return o


def material(name, colour, worn, rough, metal, grain, stipple=False):
    """Un material pintado con nodos. Guarda sus salidas de color y de rugosidad y metal para pasarlas a textura."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    node = lambda kind, **inputs: (lambda n: ([setattr(n.inputs[k], 'default_value', v) for k, v in inputs.items()], n)[1])(t.nodes.new(kind))
    shader = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    where = t.nodes.new('ShaderNodeTexCoord').outputs['Object']
    noise = node('ShaderNodeTexNoise', Scale=170., Detail=6.)
    big = node('ShaderNodeTexNoise', Scale=38., Detail=4.)
    for n in (noise, big):
        t.links.new(where, n.inputs['Vector'])
    # Canto gastado: donde la normal redondeada se aparta de la real.
    edge = node('ShaderNodeBevel', Radius=.0016)
    edge.samples = 8
    real = t.nodes.new('ShaderNodeNewGeometry')
    dot = t.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    t.links.new(edge.outputs[0], dot.inputs[0])
    t.links.new(real.outputs['Normal'], dot.inputs[1])

    def calc(op, a, b, clamp=False):
        n = t.nodes.new('ShaderNodeMath')
        n.operation, n.use_clamp = op, clamp
        for k, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                n.inputs[k].default_value = v
            else:
                t.links.new(v, n.inputs[k])
        return n.outputs[0]

    bare = calc('MULTIPLY', calc('MULTIPLY', calc('SUBTRACT', .985, dot.outputs['Value']), 9., True), calc('MULTIPLY', calc('SUBTRACT', big.outputs[0], .38), 4.5, True), True)
    mix = t.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    t.links.new(bare, mix.inputs['Factor'])
    mix.inputs[6].default_value, mix.inputs[7].default_value = (*colour, 1), (*worn, 1)
    shade = t.nodes.new('ShaderNodeMix')
    shade.data_type, shade.blend_type = 'RGBA', 'MULTIPLY'
    shade.inputs['Factor'].default_value = 1
    level = calc('ADD', .72, calc('MULTIPLY', big.outputs[0], .56))
    t.links.new(mix.outputs[2], shade.inputs[6])
    t.links.new(level, shade.inputs[7])
    gloss = calc('ADD', calc('ADD', rough - grain, calc('MULTIPLY', noise.outputs[0], grain * 2)), calc('MULTIPLY', bare, -.14), True)
    height = noise.outputs[0]
    if stipple:
        dots = node('ShaderNodeTexVoronoi', Scale=720.)
        t.links.new(where, dots.inputs['Vector'])
        height = calc('ADD', calc('MULTIPLY', noise.outputs[0], .2), calc('SUBTRACT', 1., dots.outputs['Distance']))
    bump = node('ShaderNodeBump', Strength=.5 if stipple else .06, Distance=.0007 if stipple else .0003)
    t.links.new(height, bump.inputs['Height'])
    t.links.new(bump.outputs[0], shader.inputs['Normal'])
    joined = t.nodes.new('ShaderNodeCombineColor')
    joined.inputs[0].default_value = 1
    t.links.new(gloss, joined.inputs[1])
    joined.inputs[2].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    plain = t.nodes.new('ShaderNodeEmission')
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    sheets[m] = {'colour': shade.outputs[2], 'orm': joined.outputs[0], 'plain': plain, 'out': out, 'shader': shader}
    return m


sheets = {}
steel = material('steel', (.030, .032, .036), (.34, .34, .35), .40, 1., .08)
polymer = material('polymer', (.022, .022, .023), (.06, .06, .06), .62, 0., .08)
grain = material('grain', (.018, .018, .019), (.045, .045, .045), .74, 0., .06, True)
bright = material('bright', (.36, .36, .37), (.6, .6, .6), .27, 1., .05)
white = material('white', (.86, .87, .82), (.86, .87, .82), .5, 0., .02)
chrome = material('chrome', (.50, .50, .51), (.72, .72, .73), .20, 1., .04)
wood = material('wood', (.150, .052, .018), (.26, .12, .05), .46, 0., .10)
black = material('black', (.004, .004, .004), (.004, .004, .004), .9, 0., .02)


def handle():
    """Guardamonte y empuñadura, donde los agarra la mano derecha. Da lo fijo y, aparte, el gatillo."""
    guard = slab('guard', [(.026, -.004), (.029, -.021), (.034, -.0335), (.043, -.0385), (.068, -.0385), (.0765, -.0345), (.080, -.022), (.088, -.004), (.0835, -.004), (.0762, -.021), (.0735, -.0315), (.067, -.0348), (.044, -.0348), (.0375, -.031), (.0335, -.020), (.031, -.004)], .0052, polymer, .0011)
    hilt = slab('hilt', [(-.030, -.002), (-.0255, -.014), (-.0285, -.030), (-.038, -.052), (-.0475, -.083), (-.049, -.0865), (-.0015, -.0865), (.0015, -.080), (.0105, -.052), (.0195, -.030), (.0245, -.014), (.0305, -.002)], .0142, polymer, .0052, 0, 4)
    panel = lambda x: slab('panel', [(-.0225, -.022), (-.0325, -.052), (-.0405, -.077), (-.004, -.077), (.0045, -.050), (.0115, -.028), (.008, -.022)], .0012, grain, .0006, x)
    base = slab('base', [(-.0505, -.0865), (-.0515, -.0925), (.001, -.0925), (.002, -.0865)], .0136, polymer, .0014)
    trigger = slab('Trigger', [(.0475, -.004), (.0505, -.012), (.0505, -.020), (.0545, -.0285), (.0565, -.0275), (.0550, -.019), (.0560, -.011), (.0560, -.004)], .0032, polymer, .0009)
    return [guard, hilt, panel(-.0142), panel(.0142), base], trigger


def join(name, parts):
    for o in parts:
        pick(o)
        bpy.ops.object.convert(target='MESH')
    pick(*parts)
    bpy.ops.object.join()
    o = parts[0]
    o.name = o.data.name = name
    pick(o)
    bpy.ops.object.shade_smooth_by_angle(angle=np.radians(38))
    bpy.ops.object.convert(target='MESH')
    return o


def sleeves(name, src, soldier, pose, hold, change=None):
    """Los brazos: la malla fina del soldado, en la postura `pose`, con el arma en el origen.
    `hold` es dónde queda el arma respecto a la muñeca derecha; `change` retoca el esqueleto antes de fijarla."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=soldier)
    extra = [o for o in bpy.data.objects if o not in before]
    rig = next(o for o in extra if o.type == 'ARMATURE')
    with bpy.data.libraries.load(f'{src}/soldier/fine.blend') as (have, want):
        want.objects = have.objects
    arms = next(o for o in want.objects if o.type == 'MESH')
    scene.collection.objects.link(arms)
    aim = next(a for a in bpy.data.actions if a.name.startswith(pose))
    for t in rig.animation_data.nla_tracks:
        t.mute = True
    rig.animation_data.action = aim
    if aim.slots:
        rig.animation_data.action_slot = aim.slots[0]
    scene.frame_set(0)
    bpy.context.view_layer.update()
    if change:
        change(rig)
    wrist = (rig.matrix_world @ rig.pose.bones['RightHand'].matrix).translation.copy()
    arms.parent = None
    arms.matrix_world = rig.matrix_world.copy()
    bpy.context.view_layer.update()
    m = arms.modifiers.new('pose', 'ARMATURE')
    m.object = rig
    pick(arms)
    bpy.ops.object.modifier_apply(modifier='pose')
    names = [g.name for g in arms.vertex_groups]
    part = np.array([sum(g.weight for g in v.groups if names[g.group].endswith(('Hand', 'ForeArm'))) for v in arms.data.vertices])
    upper = np.array([sum(g.weight for g in v.groups if names[g.group] in ('LeftArm', 'RightArm')) for v in arms.data.vertices])
    bm = bmesh.new()
    bm.from_mesh(arms.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if part[v.index] + upper[v.index] < .6 or part[v.index] < .12], context='VERTS')
    bm.to_mesh(arms.data)
    bm.free()
    # El soldado mira hacia -y: media vuelta, y la pistola queda en el origen.
    arms.data.transform(Matrix.Translation(-hold) @ Matrix.Rotation(np.pi, 4, 'Z') @ Matrix.Translation(-wrist) @ rig.matrix_world)
    arms.matrix_world = Matrix()
    arms.name = arms.data.name = name
    for o in extra:
        bpy.data.objects.remove(o)
    if arms.data.has_custom_normals:
        pick(arms)
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    arms.data.shade_smooth()
    return arms


def unwrap(objects, margin):
    for o in objects:
        layer = o.data.uv_layers.new(name='sheet')
        o.data.uv_layers.active = layer
        layer.active_render = False
    pick(*objects)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(62), island_margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')


def sheet(name, objects, kind, side, colour, samples):
    image = bpy.data.images.new(name, side, side)
    if not colour:
        image.colorspace_settings.name = 'Non-Color'
    for m in {m for o in objects for m in o.data.materials}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = image
        m.node_tree.nodes.active = n
    scene.cycles.samples = samples
    pick(*objects)
    bpy.ops.object.bake(type=kind, margin=6)
    image.pack()
    return image


def shine(m, socket):
    """El color sale como luz propia: así pasa a la textura tal cual."""
    t, s = m.node_tree, sheets[m]
    t.links.new(s[socket], s['plain'].inputs[0])
    t.links.new(s['plain'].outputs[0], s['out'].inputs[0])


def final(name, colour, orm, normal, objects):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    shader = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    image = lambda i: (lambda n: (setattr(n, 'image', i), n)[1])(t.nodes.new('ShaderNodeTexImage'))
    t.links.new(image(colour).outputs[0], shader.inputs['Base Color'])
    split = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(image(orm).outputs[0], split.inputs[0])
    t.links.new(split.outputs[1], shader.inputs['Roughness'])
    t.links.new(split.outputs[2], shader.inputs['Metallic'])
    bump = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(image(normal).outputs[0], bump.inputs['Color'])
    t.links.new(bump.outputs[0], shader.inputs['Normal'])
    for o in objects:
        o.data.materials.clear()
        o.data.materials.append(m)
        for layer in [l for l in o.data.uv_layers if l.name != 'sheet']:
            o.data.uv_layers.remove(layer)


count = lambda o: (o.data.calc_loop_triangles(), len(o.data.loop_triangles))[1]


def dress(arms, limit):
    """Pasa la ropa y la piel a una textura nueva y aligera la malla hasta `limit` triángulos."""
    skin = arms.data.materials[0]
    tree = skin.node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    # La textura original se queda corta de cerca: se le añade la trama de la tela.
    old = arms.data.uv_layers[0].name
    for n in list(tree.nodes):
        if n.type == 'TEX_IMAGE' and not n.inputs[0].links:
            uv = tree.nodes.new('ShaderNodeUVMap')
            uv.uv_map = old
            tree.links.new(uv.outputs[0], n.inputs[0])
        if n.type == 'NORMAL_MAP':
            n.uv_map = old
    weave = tree.nodes.new('ShaderNodeTexNoise')
    weave.inputs['Scale'].default_value, weave.inputs['Detail'].default_value = 900, 3
    tree.links.new(tree.nodes.new('ShaderNodeTexCoord').outputs['Object'], weave.inputs['Vector'])
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = .35, .0006
    tree.links.new(weave.outputs[0], bump.inputs['Height'])
    if shader.inputs['Normal'].links:
        tree.links.new(shader.inputs['Normal'].links[0].from_socket, bump.inputs['Normal'])
    tree.links.new(bump.outputs[0], shader.inputs['Normal'])
    unwrap([arms], .003)
    bake = scene.render.bake
    bake.use_pass_direct, bake.use_pass_indirect, bake.use_pass_color = False, False, True
    colour = sheet('arms_colour', [arms], 'DIFFUSE', SIDE, True, 4)
    normal = sheet('arms_normal', [arms], 'NORMAL', SIDE, False, 8)
    rough = sheet('arms_orm', [arms], 'ROUGHNESS', SIDE, False, 4)
    px = np.empty(SIDE * SIDE * 4, np.float32)
    rough.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, 0], px[:, 2] = 1, 0
    px[:, 1] = np.clip(px[:, 1], .55, 1)
    rough.pixels.foreach_set(px.ravel())
    rough.pack()
    final('arms', colour, rough, normal, [arms])
    total = count(arms)
    if total > limit:
        near = arms.vertex_groups.new(name='keep')
        hand = {g.index for g in arms.vertex_groups if g.name.endswith('Hand')}
        for v in arms.data.vertices:
            near.add([v.index], .8 if any(g.group in hand and g.weight > .4 for g in v.groups) else 0, 'REPLACE')
        m = arms.modifiers.new('lite', 'DECIMATE')
        m.ratio, m.vertex_group, m.invert_vertex_group = limit / total, 'keep', True
        pick(arms)
        bpy.ops.object.modifier_apply(modifier='lite')
