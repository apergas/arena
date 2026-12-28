"""Aligera la fuente del Turia que ha hecho el usuario y prepara su agua para que se mueva. Una malla por material, con la sombra propia en los vértices.
blender -b --factory-startup -P scripts/blender/fountain.py -- assets/source/fountain/FuenteTuria.glb assets/fountain.glb"""
import sys

import bpy
import numpy as np

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
GIRLS = ('Mestalla', 'Mislata', 'Rascanya', 'Tormos', 'Quart', 'Favara', 'Rovella', 'Benager_Faitanar')
# Parte de los triángulos que conserva cada pieza.
KEEP = {**{g: .24 for g in GIRLS}, 'Turia': .27, 'Cornucopia': .4, 'VasoExterior': 1, 'AnilloAcequias': 1, 'PedestalCentral': 1, 'Focos': .4}
# De qué material sale cada uno de los del diseño, y cuánto se oscurece.
SKIN = {'Bronce patinado': ('Bronce', 1), 'Relieve': ('Bronce', 1), 'Pátina profunda': ('Bronce', .3), 'Bronce bruñido': ('Cobre', 1), 'Mármol': ('Marmol', 1), 'Piedra rojiza': ('Piedra', 1), 'Juntas': ('Piedra', .3), 'Travertino húmedo': ('Vetas', 1)}
# Alturas del agua de abajo, de la del anillo y del borde por el que rebosa, y cuántas veces se repite el dibujo en una vuelta.
LOW, POOL, BRIM, TURNS = .32, .57, 1.7, 4

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
bpy.ops.import_scene.gltf(filepath=SRC)
parts = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
dice = np.random.default_rng(5)


def pick(*objects):
    for o in bpy.data.objects:
        o.select_set(o in objects)
    bpy.context.view_layer.objects.active = objects[0]


def tris(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def base_name(m):
    return m.name.rsplit('.', 1)[0]


def split(o):
    pick(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    return {base_name(p.data.materials[0]): p for p in list(bpy.context.selected_objects)}


def lighten(o, ratio):
    pick(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.00005)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = o.modifiers.new('less', 'DECIMATE')
    m.ratio = ratio
    bpy.ops.object.modifier_apply(modifier='less')
    pick(o)
    bpy.ops.object.shade_smooth_by_angle(angle=np.radians(42))


def points(o):
    """Los vértices, con los ejes del juego: y hacia arriba."""
    v = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def faces(o):
    o.data.calc_loop_triangles()
    t = np.empty(len(o.data.loop_triangles) * 3, int)
    o.data.loop_triangles.foreach_get('vertices', t)
    return t.reshape(-1, 3)


def pieces(o):
    """Los trozos sueltos de una malla: sus vértices y cuántos triángulos tiene cada uno."""
    p, t = points(o), faces(o)
    _, same = np.unique(p.round(5), axis=0, return_inverse=True)
    t = same.ravel()[t]
    label = np.arange(same.max() + 1)
    while True:
        low, new = label[t].min(1), label.copy()
        for c in range(3):
            np.minimum.at(new, t[:, c], low)
        new = new[new]
        if (new == label).all():
            break
        label = new
    mine, count = label[same.ravel()], np.bincount(label[t[:, 0]])
    order = np.argsort(mine, kind='stable')
    cuts = np.flatnonzero(np.diff(mine[order])) + 1
    return [(i, count[mine[i[0]]]) for i in np.split(order, cuts)]


def build(name, verts, tri, uv, skin):
    me = bpy.data.meshes.new(name)
    v = np.asarray(verts, float)
    me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], np.asarray(tri).tolist())
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(uv, float)[np.asarray(tri).ravel()].ravel())
    me.materials.append(skin)
    me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def material(name, image=None, alpha=False, rough=.3):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    s = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    s.inputs['Roughness'].default_value = rough
    if image:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = image
        m.node_tree.links.new(t.outputs[0], s.inputs['Base Color'])
        if alpha:
            m.node_tree.links.new(t.outputs[1], s.inputs['Alpha'])
    return m


def pixels(name):
    im = next(i for i in bpy.data.images if i.name.split('.')[0] == name)
    w, h = im.size
    return np.array(im.pixels[:]).reshape(h, w, 4)


def wrap(a, up=True, along=True):
    """Funde la imagen con ella misma corrida media vuelta: así casa por los bordes."""
    for axis, on in ((0, up), (1, along)):
        if on:
            n = a.shape[axis]
            k = np.clip(np.abs(np.linspace(-1, 1, n)) * 3 - 2, 0, 1)
            k = (k * k * (3 - 2 * k)).reshape([-1 if i == axis else 1 for i in range(3)])
            a = a * (1 - k) + np.roll(a, n // 2, axis) * k
    return a


def picture(name, a):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=True)
    im.pixels[:] = np.clip(a, 0, 1).astype(np.float32).ravel()
    im.file_format = 'PNG'
    im.pack()
    return im


# ---- Lo que no es agua
groups, solid = {}, []
for name, keep in KEEP.items():
    for kind, o in split(parts[name]).items():
        # Los sillares se quedan enteros: con menos triángulos se hinchan y pierden las juntas.
        if kind == 'Juntas':
            lighten(o, .35)
        elif keep < 1:
            lighten(o, keep)
        skin, dark = SKIN[kind]
        o['dark'], o['shade'] = dark, .75 if skin in ('Bronce', 'Cobre') else .35
        groups.setdefault(skin, []).append(o)
        solid.append(o)
water = {(n, k): o for n in ('Cascada', 'Chorros', 'Estanque') for k, o in split(parts[n]).items()}
for o in water.values():
    o.hide_render = True
# La sombra propia, vértice a vértice, con toda la fuente montada.
scene.world = bpy.data.worlds.new('w')
scene.world.light_settings.distance = .8
scene.cycles.samples = 64
scene.render.bake.target = 'VERTEX_COLORS'
for o in solid:
    c = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    o.data.color_attributes.active_color = c
    pick(o)
    bpy.ops.object.bake(type='AO')
    a = np.empty(len(c.data) * 4, np.float32)
    c.data.foreach_get('color', a)
    a = a.reshape(-1, 4)
    a[:, :3] = (1 - o['shade'] + o['shade'] * a[:, :1]) * o['dark']
    a[:, 3] = 1
    c.data.foreach_set('color', a.ravel())
keep = []
for skin, list_ in groups.items():
    first = next((o for o in list_ if any(n.type == 'TEX_IMAGE' for n in o.data.materials[0].node_tree.nodes)))
    m = first.data.materials[0]
    m.name = skin
    for o in list_:
        o.data.materials.clear()
        o.data.materials.append(m)
    pick(*list_)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = skin
    keep.append(o)

# ---- El dibujo del agua que cae: la textura del diseño y, encima, sus hilos, desenrollados.
WIDE, SIDE = 2048, 1024
fall = wrap(pixels('caida'))
fall = fall[np.linspace(0, fall.shape[0] - 1, SIDE).astype(int)][:, np.linspace(0, fall.shape[1] * 2 - 1, WIDE).astype(int) % fall.shape[1]]
sheet = np.concatenate([fall[..., :3], np.full((SIDE, WIDE, 1), .3) * (.55 + fall[..., :1])], 2)
for kind, tone, strong in (('Reflejo', (.80, .90, .92), .62), ('Espuma', (.92, .98, .97), .9)):
    o = water['Cascada', kind]
    p = points(o)
    for i, n in pieces(o):
        q = p[i][np.argsort(p[i][:, 1])]
        turn = np.arctan2(q[0, 2] / 2.3, q[0, 0] / 3)
        # El dibujo da cuatro vueltas: basta con los hilos de un cuarto.
        if n < 60 or n > 200 or not 0 <= turn < 2 * np.pi / TURNS:
            continue
        u = ((np.arctan2(q[:, 2] / 2.3, q[:, 0] / 3) - turn + np.pi) % (2 * np.pi) - np.pi + turn) / (2 * np.pi) * TURNS * WIDE
        v = (q[:, 1] - POOL) / (BRIM - POOL) * SIDE
        # Del tubo solo interesa su eje.
        cut = np.linspace(v[0], v[-1], 14)
        if v[-1] - v[0] < 30:
            continue
        near = [np.abs(v - c) <= max(20, (v[-1] - v[0]) / 13) for c in cut]
        cut, axis = cut[[n.any() for n in near]], np.array([u[n].mean() for n in near if n.any()])
        rows = np.arange(max(0, int(v[0])), min(SIDE, int(v[-1])))
        mid = np.interp(rows, cut, axis)
        wide = 3.2 if kind == 'Espuma' else 2.6
        for d in range(-7, 8):
            col = np.floor(mid).astype(int) + d
            s = np.exp(-((col - mid) / wide) ** 2) * strong
            col %= WIDE
            a = sheet[rows, col, 3]
            out = s + a * (1 - s)
            for c in range(3):
                sheet[rows, col, c] = (tone[c] * s + sheet[rows, col, c] * a * (1 - s)) / np.maximum(out, 1e-6)
            sheet[rows, col, 3] = out
drop = material('Caida', picture('caida', wrap(sheet)), True, .25)


def flow(o, name, ratio, uv):
    """Aligera un trozo de agua y le da coordenadas nuevas, en las que `v` baja con la corriente."""
    lighten(o, ratio)
    p, t = points(o), faces(o)
    u = uv(p)
    turns = np.unwrap(np.stack([u[t[:, c], 0] for c in range(3)], 1), period=TURNS, axis=1)
    corner = np.stack([np.stack([turns[:, c], u[t[:, c], 1]], 1) for c in range(3)], 1).reshape(-1, 2)
    bpy.data.objects.remove(o)
    return build(name, p[t.ravel()], np.arange(len(t) * 3).reshape(-1, 3), corner, drop)


def around(p, y, z=2.3, x=3.):
    return np.stack([np.arctan2(p[:, 2] / z, p[:, 0] / x) / (2 * np.pi) * TURNS, y], 1)


def only(o, test):
    """Una copia con los trozos que pasan la prueba."""
    p, t = points(o), faces(o)
    good = np.zeros(len(p), bool)
    for i, n in pieces(o):
        good[i] = test(p[i], n)
    t = t[good[t[:, 0]]]
    ids, t = np.unique(t, return_inverse=True)
    return build('trozo', p[ids], t.reshape(-1, 3), np.zeros((len(ids), 2)), drop)


falls = water['Cascada', 'Agua en movimiento']
p = points(only(falls, lambda q, n: n > 1000))
# La cortina, vuelta a tejer sobre la del diseño: a cada altura, por donde pasa.
AROUND, DOWN = 144, 12
high = np.linspace(p[:, 1].min(), p[:, 1].max(), DOWN)
far = np.hypot(p[:, 0] / 3, p[:, 2] / 2.3)
rim = np.array([far[np.abs(p[:, 1] - y) < .06].max() for y in high])
turn = np.arange(AROUND + 1) / AROUND * 2 * np.pi
verts = np.array([(np.cos(a) * 3 * k, y, np.sin(a) * 2.3 * k) for y, k in zip(high, rim) for a in turn])
u = np.array([(a / (2 * np.pi) * TURNS, (y - POOL) / (BRIM - POOL)) for y in high for a in turn])
quad = [(r * (AROUND + 1) + c, (r + 1) * (AROUND + 1) + c, (r + 1) * (AROUND + 1) + c + 1, r * (AROUND + 1) + c + 1) for r in range(DOWN - 1) for c in range(AROUND)]
veil = build('Cortina', verts, [t for a, b, c, d in quad for t in ((a, b, c), (a, c, d))], u, drop)
# Lo que se derrama por los huecos del anillo: baja hacia fuera.
spill = flow(only(falls, lambda q, n: n < 1000), 'Derrames', .4, lambda p: around(p, (p[:, 1] - np.hypot(p[:, 0], p[:, 2]) * .8) / (BRIM - POOL)))
film = flow(water['Estanque', 'Agua en movimiento'], 'Lamina_alta', .04, lambda p: around(p, -np.hypot(p[:, 0], p[:, 2])))


def jet(p):
    return np.stack([np.arctan2(p[:, 2], p[:, 0]) * 6, (p[:, 1] - np.hypot(p[:, 0], p[:, 2])) * .8], 1)


jets = [flow(only(water['Chorros', k], lambda q, n: n == 296), f'Chorro_{k[0]}', .5, jet) for k in ('Agua en movimiento', 'Reflejo')]
pick(veil, spill, film, *jets)
bpy.ops.object.join()
veil.name = veil.data.name = 'Caida'

# ---- Las dos láminas de agua quieta, con el dibujo del diseño
pool = water['Estanque', 'Lámina de agua']
lighten(pool, .05)
calm = picture('agua', wrap(pixels('agua')))
pool.data.materials.clear()
pool.data.materials.append(material('Lamina', calm, False, .15))
pool.name = pool.data.name = 'Lamina'

# ---- La espuma: cada burbuja, con su turno para subir y bajar
G = (1 + 5 ** .5) / 2
BALL = np.array([(-1, G, 0), (1, G, 0), (-1, -G, 0), (1, -G, 0), (0, -1, G), (0, 1, G), (0, -1, -G), (0, 1, -G), (G, 0, -1), (G, 0, 1), (-G, 0, -1), (-G, 0, 1)]) / np.hypot(1, G)
SIDES = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
at, tri, uv, splash = [], [], [], []
for n, k in (('Cascada', 'Espuma'), ('Chorros', 'Espuma')):
    p = points(water[n, k])
    blobs = [(p[i].mean(0), np.ptp(p[i], axis=0) / 2) for i, c in pieces(water[n, k]) if c == 44]
    blobs = [b for b in blobs if min(abs(b[0][1] - LOW), abs(b[0][1] - POOL)) < .12]
    blobs.sort(key=lambda b: -b[1].prod())
    if n == 'Chorros':
        c = np.array([b[0] for b in blobs])
        turn = np.arctan2(c[:, 2], c[:, 0])
        order = np.argsort(turn)
        gaps = np.argsort(np.diff(turn[order], append=turn[order][0] + 2 * np.pi))[-8:]
        for a, b in zip(np.sort(gaps), np.roll(np.sort(gaps), -1)):
            mine = order[a + 1:b + 1] if b > a else np.concatenate([order[a + 1:], order[:b + 1]])
            splash.append(c[mine].mean(0))
    for c, r in blobs[:int(len(blobs) * .6)]:
        tri.append(SIDES + 12 * len(at))
        at.append(c + BALL * r)
        uv.append(np.tile([dice.random(), dice.random()], (12, 1)))
foam = build('Espuma', np.concatenate(at), np.concatenate(tri), np.concatenate(uv), material('Espuma', rough=.29))
# Donde cae cada chorro: ahí nacen las ondas.
rings = []
for k, c in enumerate(splash):
    e = bpy.data.objects.new(f'Onda_{k}', None)
    e.location = (c[0], -c[2], LOW)
    scene.collection.objects.link(e)
    rings.append(e)

keep += [veil, pool, foam]
for o in list(bpy.data.objects):
    if o not in keep and o not in rings:
        bpy.data.objects.remove(o)
for o in keep:
    o.hide_render = False
    o.data.validate()
    print('LISTO', o.name, tris(o), flush=True)
print('TOTAL', sum(map(tris, keep)), 'ondas', [tuple(round(v, 2) for v in e.location) for e in rings])
pick(*keep, *rings)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_image_format='AUTO', export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=False)
