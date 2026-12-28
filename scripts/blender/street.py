"""Aligera el mobiliario de la calle que ha hecho el usuario: contenedores, terraza, bancos, farola y verja. Cada modelo acaba en una malla con una sola textura.
blender -b --factory-startup -P scripts/blender/street.py -- assets/source/street assets/street.glb"""
import sys

import bpy
import numpy as np

SRC, OUT = sys.argv[sys.argv.index('--') + 1:]
# Triángulos y lado de la textura de cada uno.
CAST = dict(Envases=(9000, 2048), Papel=(9000, 2048), Organica=(8000, 2048), Vidrio=(6500, 1024), Mesa_Marmol=(3000, 512), Mesa_Teca=(2000, 512), Silla_Aluminio=(4000, 512), Silla_Trenzada=(6000, 1024), Sombrilla=(5000, 512), Toldo=(5000, 512), Banco=(6000, 1024), Farola=(4000, 512), Pilar=(3500, 512), Verja=(3600, 512))
# Lo que lleva letras o franjas no se toca: al quitar triángulos se deformaría el dibujo.
FLAT = ('Placa', 'Fracción', 'Balizas', 'Prohibido', 'Botellas')
GROUND = ('Albero', 'Bordillo', 'Tierra')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.render.bake.margin = 6


def pick(*objects):
    for o in bpy.data.objects:
        o.select_set(o in objects)
    bpy.context.view_layer.objects.active = objects[0]


def load(name):
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/{name}.glb')
    return [o for o in bpy.data.objects if o not in had]


def tris(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def lighten(name, budget):
    o = next(o for o in load(name) if o.type == 'MESH')
    pick(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    parts = list(bpy.context.selected_objects)
    flat = [p for p in parts if p.data.materials[0].name.startswith(FLAT)]
    rest = [p for p in parts if p not in flat]
    pick(*rest)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.00005)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = o.modifiers.new('less', 'DECIMATE')
    m.ratio = min(1, (budget - sum(map(tris, flat))) / tris(o))
    bpy.ops.object.modifier_apply(modifier='less')
    pick(o, *flat)
    bpy.ops.object.join()
    bpy.ops.object.shade_smooth_by_angle(angle=np.radians(38))
    o.name = o.data.name = name
    return o


def through(o, value):
    """Deja en la emisión de cada material lo que se quiere pasar a la textura."""
    undo = []
    for m in {s.material for s in o.material_slots}:
        t = m.node_tree
        out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
        shader = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
        glow = t.nodes.new('ShaderNodeEmission')
        value(t, shader, glow)
        old = out.inputs['Surface'].links[0].from_socket
        t.links.new(glow.outputs[0], out.inputs['Surface'])
        undo.append((t, out, old, glow))
    return undo


def colour(t, shader, glow):
    s = shader.inputs['Base Color']
    if s.is_linked:
        t.links.new(s.links[0].from_socket, glow.inputs['Color'])
    else:
        glow.inputs['Color'].default_value = s.default_value


def finish(t, shader, glow):
    glow.inputs['Color'].default_value = (0, shader.inputs['Roughness'].default_value, shader.inputs['Metallic'].default_value, 1)


def bake(o, name, side, kind, samples, value=None, data=False):
    im = bpy.data.images.new(name, side, side, float_buffer=False)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    undo = through(o, value) if value else []
    spots = []
    for m in {s.material for s in o.material_slots}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = im
        m.node_tree.nodes.active = n
        spots.append((m, n))
    scene.cycles.samples = samples
    pick(o)
    bpy.ops.object.bake(type=kind)
    for t, out, old, glow in undo:
        t.links.new(old, out.inputs['Surface'])
        t.nodes.remove(glow)
    for m, n in spots:
        m.node_tree.nodes.remove(n)
    return im


def one_skin(o, side):
    uv = o.data.uv_layers.new(name='all')
    uv.active = True
    for l in o.data.uv_layers:
        l.active_render = False
    # Lo pintado se lee con las coordenadas de antes y se escribe con las nuevas.
    first = o.data.uv_layers[0].name
    for m in {s.material for s in o.material_slots}:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and not n.inputs['Vector'].is_linked:
                u = m.node_tree.nodes.new('ShaderNodeUVMap')
                u.uv_map = first
                m.node_tree.links.new(u.outputs[0], n.inputs['Vector'])
    o.data.uv_layers['all'].active_render = True
    pick(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=.0015, area_weight=0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=.0015, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    name, small = o.name, max(256, side // 2)
    base = bake(o, f'{name}_map', side, 'EMIT', 1, colour)
    arm = bake(o, f'{name}_arm', small, 'EMIT', 1, finish, True)
    shade = bake(o, f'{name}_ao', small, 'AO', 48, None, True)
    a, s = np.array(arm.pixels[:]).reshape(-1, 4), np.array(shade.pixels[:]).reshape(-1, 4)
    a[:, 0] = np.clip(s[:, 0], 0, 1)
    arm.pixels[:] = a.ravel()
    skin = bpy.data.materials.new(name)
    skin.use_nodes = True
    t = skin.node_tree
    shader = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    for im in (base, arm):
        im.pack()
    p, q, split = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeSeparateColor')
    p.image, q.image = base, arm
    t.links.new(p.outputs[0], shader.inputs['Base Color'])
    t.links.new(q.outputs[0], split.inputs[0])
    t.links.new(split.outputs[1], shader.inputs['Roughness'])
    t.links.new(split.outputs[2], shader.inputs['Metallic'])
    # La sombra propia va por el nodo que busca el exportador.
    group = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not group.interface.items_tree:
        group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g = t.nodes.new('ShaderNodeGroup')
    g.node_tree = group
    t.links.new(split.outputs[0], g.inputs['Occlusion'])
    o.data.materials.clear()
    o.data.materials.append(skin)
    for f in o.data.polygons:
        f.material_index = 0
    while len(o.data.uv_layers) > 1:
        o.data.uv_layers.remove(next(l for l in o.data.uv_layers if l.name != 'all'))


keep = []
for name, (budget, side) in CAST.items():
    o = lighten(name, budget)
    one_skin(o, side)
    keep.append(o)
    # Los ya hechos están en el mismo sitio: si se vieran, darían sombra al siguiente.
    o.hide_render = True
    print('LISTO', name, tris(o), flush=True)

# El suelo del jardín: camino de albero, bordillo y tierra. Son cuatro caras y se quedan como están.
seen = {}
for o in load('JardinGeneralitat'):
    kind = o.data.name.split('.')[0] if o.type == 'MESH' else ''
    if kind in GROUND and kind not in seen:
        o.data = o.data.copy()
        o.parent = None
        o.matrix_world.identity()
        seen[kind] = o
        o.name = o.data.name = kind
        print('SUELO', kind, tris(o), flush=True)
keep += seen.values()
for o in list(bpy.data.objects):
    if o not in keep:
        bpy.data.objects.remove(o)
for o in keep:
    o.hide_render = False
pick(*keep)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=86, export_animations=False, export_apply=True)
