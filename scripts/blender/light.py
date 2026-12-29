"""Calcula la luz rebotada de la nave y la deja en una textura.
node scripts/atlas.ts assets/source/hall.json && blender -b --factory-startup -P scripts/blender/light.py -- assets/source/hall.json assets/light.jpg [muestras]
El sol directo no entra: lo pone el juego, con sombras. Sí entra lo que rebota."""
import json
import sys
import bpy
import numpy as np
from mathutils import Vector

DATA, OUT, *rest = sys.argv[sys.argv.index('--') + 1:]
SAMPLES = int(rest[0]) if rest else 768
# Igual que en view/hall/scene.ts: fuerza del sol y luz que representa el blanco de la textura.
SUN, WHITE = 5., 2.
hall = json.load(open(DATA))
ALBEDO = {'floor': (.17, .17, .165), 'wall': (.27, .27, .25), 'sheet': (.17, .19, .20), 'plate': (.13, .14, .14), 'paint': (.20, .13, .05), 'container': (.10, .13, .15), 'planks': (.19, .13, .08), 'dress': (.08, .09, .10)}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    scene.cycles.device = 'GPU'
except TypeError:
    pass
scene.cycles.samples = SAMPLES
scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 6
flip = lambda p: (p[0], -p[2], p[1])
image = bpy.data.images.new('light', hall['size'], hall['size'], float_buffer=True)
skins = {}
for name, colour in ALBEDO.items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out, skin, node = (t.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfDiffuse', 'ShaderNodeTexImage'))
    skin.inputs[0].default_value = (*colour, 1)
    t.links.new(skin.outputs[0], out.inputs[0])
    node.image = image
    t.nodes.active = node
    skins[name] = m


def mesh(name, points, faces, skin, uv=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata([flip(p) for p in points], [], faces)
    if uv:
        layer = data.uv_layers.new(name='light')
        for loop in data.loops:
            layer.uv[loop.index].vector = uv[loop.vertex_index]
    data.materials.append(skins[skin])
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    return o


points, faces, uv, kinds = [], [], [], []
for m in hall['meshes']:
    n = len(points)
    points += [m['at'][k:k + 3] for k in range(0, len(m['at']), 3)]
    uv += [m['uv'][k:k + 2] for k in range(0, len(m['uv']), 2)]
    # Cada cara, entera: con triángulos la costura se nota.
    for k in range(6):
        a, b, c, d = (n + k * 4 + i for i in (0, 2, 3, 1))
        faces.append((a, b, c, d))
        kinds.append(list(ALBEDO).index(m['skin']))
hull = mesh('hall', points, faces, 'floor', uv)
hull.data.materials.clear()
for m in skins.values():
    hull.data.materials.append(m)
hull.data.polygons.foreach_set('material_index', kinds)


def light(name, kind, at, energy, colour, turn=(0, 0, 0), size=None):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, colour
    if size:
        data.shape, data.size, data.size_y = 'RECTANGLE', *size
    o = bpy.data.objects.new(name, data)
    o.location, o.rotation_euler = flip(at), turn
    scene.collection.objects.link(o)
    return o


for d in hall['dress']:
    (x0, y0, z0), (x1, y1, z1) = d['min'], d['max']
    c = [(a + b) / 2 for a, b in zip(d['min'], d['max'])]
    if d['skin'] == 'lamp':
        w, l = x1 - x0, z1 - z0
        big = y0 > 14
        # La luz de un área se reparte en su media esfera; la de los focos, algo más cálida.
        light('lamp', 'AREA', (c[0], y0 - .01, c[2]), 560 if big else 150, (1, .86, .66) if big else (.88, .95, 1), size=(w, l))
    elif d['skin'] in ('beam', 'truss') and d['skin'] == 'beam':
        p = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        mesh('beam', p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], 'dress')
for s in hall['skylights']:
    light('sky', 'AREA', (s['x'], hall['roof'] + .28, s['z']), 1500, (.80, .90, 1), size=(s['w'] * 2, s['d'] * 2))
sun = light('sun', 'SUN', (0, 30, 0), SUN, (1, .93, .80))
sun.data.angle = .01
sun.rotation_euler = Vector(flip(hall['sun'])).to_track_quat('Z', 'Y').to_euler()

bake = scene.render.bake
bpy.context.view_layer.objects.active = hull
hull.select_set(True)
total = np.zeros((hall['size'] ** 2, 4), np.float32)
for only in ('sun', 'rest'):
    for o in scene.objects:
        if o.type == 'LIGHT':
            o.hide_render = (o == sun) != (only == 'sun')
    bake.use_pass_direct, bake.use_pass_indirect, bake.use_pass_color = only == 'rest', True, False
    bpy.ops.object.bake(type='DIFFUSE', margin=2, use_clear=True)
    now = np.empty(hall['size'] ** 2 * 4, np.float32)
    image.pixels.foreach_get(now)
    total += now.reshape(-1, 4)
light = total[:, :3].reshape(hall['size'], hall['size'], 3)
np.save(DATA.replace('.json', '.npy'), light)
used = light[light.max(-1) > .001]
print('LUZ media', used.mean(0), 'p50', np.percentile(used, 50), 'p95', np.percentile(used, 95), 'p99', np.percentile(used, 99))
# Quita el grano sin mezclar trozos: cada punto, con sus vecinos parecidos.
for _ in range(2):
    acc, weight = light.copy(), np.ones(light.shape[:2] + (1,), np.float32)
    y = light.mean(-1, keepdims=True)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        near = np.roll(light, (dy, dx), (0, 1))
        w = np.exp(-((np.log((near.mean(-1, keepdims=True) + .01) / (y + .01))) / .25) ** 2)
        acc += near * w
        weight += w
    light = acc / weight
light = np.clip(light / WHITE, 0, 1)
light = np.where(light < .0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - .055)
flat = bpy.data.images.new('out', hall['size'], hall['size'])
flat.pixels.foreach_set(np.dstack([light, np.ones(light.shape[:2])]).astype(np.float32).ravel())
flat.filepath_raw, flat.file_format = OUT, 'JPEG'
scene.render.image_settings.quality = 93
flat.save(quality=93)
print('LISTO')
