"""Prepara el botiquín, pintado de blanco y rojo, y el chaleco, sacado del soldado.
blender -b --factory-startup -P scripts/blender/items.py -- assets/source assets/soldier.glb assets/items.glb"""
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

SRC, SOLDIER, OUT = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4


def pick(*objects):
    for o in bpy.data.objects:
        o.select_set(o in objects)
    bpy.context.view_layer.objects.active = objects[0]


def pixels(image):
    p = np.empty(image.size[0] * image.size[1] * 4, np.float32)
    image.pixels.foreach_get(p)
    return p.reshape(-1, 4)


def centre(o, turn=Matrix()):
    o.data.transform(turn @ o.matrix_world)
    o.matrix_world = Matrix()
    c = np.array([v.co for v in o.data.vertices])
    o.data.transform(Matrix.Translation(-Vector((c.max(0) + c.min(0)) / 2)))


bpy.ops.import_scene.gltf(filepath=f'{SRC}/polyhaven/medical_box/medical_box.gltf')
parts = [o for o in bpy.data.objects if o.type == 'MESH']
for o in parts:
    at = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = at
pick(*parts)
bpy.ops.object.join()
kit = parts[0]
kit.name = kit.data.name = 'kit'
for image in bpy.data.images:
    if 'diff' in image.name:
        p = pixels(image)
        c = p[:, :3].copy()
        y = c @ np.array([.3, .59, .11], np.float32)
        green = np.clip((c[:, 1] - np.maximum(c[:, 0], c[:, 2])) * 16, 0, 1)[:, None]
        pale = np.clip((y - .42) * 6, 0, 1)[:, None] * (1 - green)
        shade = np.clip(y / .27, .5, 1.25)[:, None]
        # Lo verde pasa a blanco y los dibujos claros, a rojo.
        p[:, :3] = green * np.array([.93, .93, .90]) * np.clip(shade * 1.15, .55, 1.05) + (1 - green) * (pale * np.array([.72, .05, .04]) + (1 - pale) * c)
        image.pixels.foreach_set(p.ravel())
        image.pack()
for image in bpy.data.images:
    if image.size[0] > 512:
        image.scale(512, 512)
        image.pack()
# De pie, con la tapa hacia delante.
centre(kit, Matrix.Rotation(np.pi, 4, 'Y') @ Matrix.Rotation(np.radians(90), 4, 'X'))

before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=SOLDIER)
extra = [o for o in bpy.data.objects if o not in before]
rig = next(o for o in extra if o.type == 'ARMATURE')
vest = next(o for o in extra if o.type == 'MESH' and o.find_armature())
rig.data.pose_position = 'REST'
bpy.context.view_layer.update()
at = vest.matrix_world.copy()
vest.parent = None
vest.modifiers.clear()
vest.matrix_world = at
skin = vest.data.materials[0]
shader = next(n for n in skin.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
link = shader.inputs['Emission Color'].links[0].from_node
while link.type != 'TEX_IMAGE':
    link = next(i for i in link.inputs if i.links).links[0].from_node
mask, side = pixels(link.image)[:, 0], link.image.size[0]
bm = bmesh.new()
bm.from_mesh(vest.data)
# Viene partida por las costuras de la textura.
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5 / at.to_scale().x)
uv = bm.loops.layers.uv.active
gone = []
for f in bm.faces:
    spots = [l[uv].uv for l in f.loops]
    spots.append(sum(spots, Vector((0, 0))) / len(spots))
    on = sum(mask[int(s.y * side) % side * side + int(s.x * side) % side] > .5 for s in spots)
    if on < len(spots) - 1 or (at @ f.calc_center_median()).z > 1.56:
        gone.append(f)
bmesh.ops.delete(bm, geom=gone, context='FACES')
# El corte sale en dientes: se alisa la orilla.
for _ in range(16):
    edge = {v: [e.other_vert(v).co for e in v.link_edges if e.is_boundary] for v in bm.verts if v.is_boundary}
    for v, near in [(v, sum(n, Vector((0, 0, 0))) / len(n)) for v, n in edge.items() if len(n) > 1]:
        v.co = v.co.lerp(near, .6)
bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
bm.to_mesh(vest.data)
bm.free()
for o in extra:
    if o != vest:
        bpy.data.objects.remove(o)
vest.vertex_groups.clear()
vest.name = vest.data.name = 'armour'
centre(vest)
for link in list(shader.inputs['Emission Color'].links):
    skin.node_tree.links.remove(link)
shader.inputs['Emission Strength'].default_value = 0
old = vest.data.uv_layers[0].name
for n in list(skin.node_tree.nodes):
    if n.type == 'TEX_IMAGE':
        u = skin.node_tree.nodes.new('ShaderNodeUVMap')
        u.uv_map = old
        skin.node_tree.links.new(u.outputs[0], n.inputs[0])
layer = vest.data.uv_layers.new(name='sheet')
vest.data.uv_layers.active = layer
pick(vest)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=np.radians(62), island_margin=.004)
bpy.ops.object.mode_set(mode='OBJECT')
image = bpy.data.images.new('vest', 512, 512)
node = skin.node_tree.nodes.new('ShaderNodeTexImage')
node.image = image
skin.node_tree.nodes.active = node
bake = scene.render.bake
bake.use_pass_direct, bake.use_pass_indirect, bake.use_pass_color = False, False, True
bpy.ops.object.bake(type='DIFFUSE', margin=6)
p = pixels(image)
y = p[:, :3] @ np.array([.3, .59, .11], np.float32)
p[:, :3] = np.clip(np.array([.07, .14, .27]) * (.45 + y[:, None] * 3.2), 0, 1)
image.pixels.foreach_set(p.ravel())
image.pack()
new = bpy.data.materials.new('vest')
new.use_nodes, new.use_backface_culling = True, False
t = new.node_tree
n = t.nodes.new('ShaderNodeTexImage')
n.image = image
s = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
t.links.new(n.outputs[0], s.inputs['Base Color'])
s.inputs['Roughness'].default_value = .85
vest.data.materials.clear()
vest.data.materials.append(new)
vest.data.uv_layers.remove(vest.data.uv_layers[old])
pick(kit, vest)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=False, export_skins=False, export_image_format='JPEG', export_image_quality=86)
print('LISTO', len(kit.data.polygons), len(vest.data.polygons), kit.dimensions[:], vest.dimensions[:])
