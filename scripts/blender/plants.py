"""Rehace las plantas del usuario para que quepan muchas en pantalla: cada hoja pasa de ocho triángulos a dos, en rombo, y todas comparten una textura.
Los árboles llevan tres niveles: de cerca, todas las hojas; de lejos, menos y más grandes. No usa la escena, solo el Python de Blender.
blender -b --factory-startup -P scripts/blender/plants.py -- assets/source/street assets/plants.glb"""
import json
import os
import struct
import sys
import tempfile

import bpy
import numpy as np

SRC, OUT = sys.argv[sys.argv.index('--') + 1:]
SIDE, COLS, ROWS = 256, 4, 2
# Qué dibujo lleva cada material, por su principio. Lo que no sale es de un solo color.
LEAF = ('Azahar', 'Follaje')
KINDS = {'Naranjo_Alto': 8, 'Naranjo_CopaAncha': 8, 'Limonero': 8, 'Seto': 4, 'Rosal': 4, 'Flores': 4}
# De cada nivel: qué parte de las hojas queda, cuánto crecen, y qué parte de los triángulos del tronco.
LEVELS = {'tree': [(1, 1, .5, .5), (.36, 1.6, .2, 0), (.1, 2.9, .08, 0)], 'low': [(1, 1, 1, 1), (.35, 1.6, .5, 0)]}
DTYPE, SIZE = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}, {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
dice = np.random.default_rng(7)


def read(path):
    b = open(path, 'rb').read()
    n, = struct.unpack('<I', b[12:16])
    j, d = json.loads(b[20:20 + n]), b[28 + n:]

    def get(i):
        a = j['accessors'][i]
        v, k = j['bufferViews'][a['bufferView']], SIZE[a['type']]
        return np.frombuffer(d, DTYPE[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)

    def picture(i):
        v = j['bufferViews'][j['images'][i]['bufferView']]
        return d[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    parts = []
    for p in j['meshes'][0]['primitives']:
        m = j['materials'][p['material']]
        look = m['pbrMetallicRoughness']
        tex = look.get('baseColorTexture')
        ix = get(p['indices']).ravel()
        parts.append(dict(name=m['name'], at=get(p['attributes']['POSITION'])[ix].reshape(-1, 3, 3).astype(float), n=get(p['attributes']['NORMAL'])[ix].reshape(-1, 3, 3).astype(float), uv=get(p['attributes']['TEXCOORD_0'])[ix].reshape(-1, 3, 2).astype(float),
                          tone=np.array(look.get('baseColorFactor', [1, 1, 1, 1])[:3], float), image=j['textures'][tex['index']]['source'] if tex else None, label=j['images'][j['textures'][tex['index']]['source']]['name'].split('.')[0] if tex else None))
    return parts, picture


cells, sheet = {}, np.ones((SIDE * ROWS, SIDE * COLS, 3), np.float32)


def cell(label, data):
    """Mete un dibujo en la lámina común y dice en qué casilla está."""
    if label not in cells:
        with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as f:
            f.write(data)
        im = bpy.data.images.load(f.name)
        im.scale(SIDE, SIDE)
        k = len(cells)
        a = np.array(im.pixels[:], np.float32).reshape(SIDE, SIDE, 4)[:, :, :3]
        # La última casilla queda en blanco, para lo que va de un solo color.
        assert k < COLS * ROWS - 1
        cells[label] = k
        r, c = divmod(k, COLS)
        sheet[r * SIDE:(r + 1) * SIDE, c * SIDE:(c + 1) * SIDE] = a
        os.unlink(f.name)
    return cells[label]


def place(uv, k):
    """De las coordenadas de un dibujo a las de su casilla. En glTF la v baja."""
    r, c = divmod(k, COLS)
    pad = 3 / SIDE
    u, v = np.clip(uv[..., 0], 0, 1) * (1 - 2 * pad) + pad, np.clip(1 - uv[..., 1], 0, 1) * (1 - 2 * pad) + pad
    return np.stack([(c + u) / COLS, 1 - (r + v) / ROWS], -1)


WHITE = COLS * ROWS - 1


class Mesh:
    def __init__(self):
        self.at, self.n, self.uv, self.tone, self.ix, self.count = [], [], [], [], [], 0

    def add(self, at, n, uv, tone, ix):
        self.at.append(at), self.n.append(n), self.uv.append(uv), self.tone.append(np.broadcast_to(tone, at.shape)), self.ix.append(ix + self.count)
        self.count += len(at)

    def soup(self, at, n, uv, tone):
        k = len(at) * 3
        v = np.concatenate([at.reshape(k, 3), n.reshape(k, 3), uv.reshape(k, 2)], 1).round(5)
        u, inv = np.unique(v, axis=0, return_inverse=True)
        self.add(u[:, :3], u[:, 3:6], u[:, 6:], tone, inv.reshape(-1, 3))


def leaves(mesh, part, per, share, grow, k, heart, reach):
    """Cada hoja, un rombo por su base, su punta y sus dos lados, con la caída de la original."""
    n = len(part['at']) // per * per
    at, uv = part['at'][:n].reshape(-1, per * 3, 3), part['uv'][:n].reshape(-1, per * 3, 2)
    take = np.sort(dice.permutation(len(at))[:max(1, round(len(at) * share))])
    at, uv = at[take], uv[take]
    row = np.arange(len(at))
    foot, tip = at[row, uv[..., 1].argmax(1)], at[row, uv[..., 1].argmin(1)]
    left, right = at[row, uv[..., 0].argmin(1)], at[row, uv[..., 0].argmax(1)]
    mid = (foot + tip) / 2
    p = np.stack([foot, right, tip, left], 1)
    p = mid[:, None] + (p - mid[:, None]) * grow
    face = np.cross(right - left, tip - foot)
    face /= np.maximum(np.linalg.norm(face, axis=1, keepdims=True), 1e-9)
    # La luz de una copa es la de su bulto: cada hoja mira sobre todo hacia fuera.
    out = (mid - heart) / reach
    far = np.linalg.norm(out, axis=1, keepdims=True)
    out = out / np.maximum(far, 1e-6)
    face *= np.where((face * out).sum(1, keepdims=True) < 0, -1, 1)
    n4 = face * .45 + out * .55 + [0, .15, 0]
    n4 /= np.linalg.norm(n4, axis=1, keepdims=True)
    shade = np.clip(.42 + .62 * far, .42, 1.04) * (.9 + .2 * dice.random((len(at), 1)))
    four = place(np.array([[.5, .98], [.95, .5], [.5, .02], [.05, .5]]), k)
    q = np.arange(len(at))[:, None] * 4
    mesh.add(p.reshape(-1, 3), np.repeat(n4, 4, 0), np.tile(four, (len(at), 1)), np.repeat(shade, 4, 0) * [1, 1, .96], np.concatenate([q + [0, 1, 2], q + [0, 2, 3]], 0))


def fruit(mesh, part, per, tone, k, rings):
    """Cada fruta, una bola con las mismas medidas y la misma postura."""
    at = part['at'].reshape(-1, per * 3, 3)
    sides = rings + 3
    a, b = np.meshgrid(np.arange(sides + 1) / sides, np.arange(rings + 1) / rings)
    ball = np.stack([np.sin(b * np.pi) * np.cos(a * 2 * np.pi), np.cos(b * np.pi), np.sin(b * np.pi) * np.sin(a * 2 * np.pi)], -1).reshape(-1, 3)
    uv = place(np.stack([a, b], -1).reshape(-1, 2), k)
    i = np.arange(rings)[:, None] * (sides + 1) + np.arange(sides)
    i = i.reshape(-1, 1)
    ix = np.concatenate([i + [0, 1, sides + 2], i + [0, sides + 2, sides + 1]], 0)
    for one in at:
        c = (one.min(0) + one.max(0)) / 2
        w, v = np.linalg.eigh(np.cov((one - c).T))
        s = np.abs((one - c) @ v).max(0)
        if np.linalg.det(v) < 0:
            v[:, 0] *= -1
        n = ball / np.maximum(s, 1e-4) @ v.T
        mesh.add(c + ball * s @ v.T, n / np.linalg.norm(n, axis=1, keepdims=True), uv, tone, ix)


def fewer(part, share):
    """Quita triángulos con el reductor de Blender."""
    if share >= 1:
        return part['at'], part['n'], part['uv']
    t = len(part['at'])
    m = bpy.data.meshes.new('t')
    v, inv = np.unique(part['at'].reshape(-1, 3).round(5), axis=0, return_inverse=True)
    f = inv.reshape(-1, 3)
    good = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    m.from_pydata(v.tolist(), [], f[good].tolist())
    lay = m.uv_layers.new(name='uv')
    lay.data.foreach_set('uv', part['uv'][good].astype(np.float32).ravel())
    m.validate()
    o = bpy.data.objects.new('t', m)
    bpy.context.scene.collection.objects.link(o)
    o.modifiers.new('d', 'DECIMATE').ratio = share
    done = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    for p in done.polygons:
        p.use_smooth = True
    done.calc_loop_triangles()
    lt = done.loop_triangles
    i = np.empty(len(lt) * 3, int)
    lt.foreach_get('loops', i)
    vi = np.empty(len(done.loops), int)
    done.loops.foreach_get('vertex_index', vi)
    co, no, uv = np.empty(len(done.vertices) * 3), np.empty(len(done.vertices) * 3), np.empty(len(done.loops) * 2)
    done.vertices.foreach_get('co', co), done.vertices.foreach_get('normal', no), done.uv_layers[0].data.foreach_get('uv', uv)
    r = co.reshape(-1, 3)[vi[i]].reshape(-1, 3, 3), no.reshape(-1, 3)[vi[i]].reshape(-1, 3, 3), uv.reshape(-1, 2)[i].reshape(-1, 3, 2)
    o.to_mesh_clear()
    bpy.data.objects.remove(o)
    return r


done = {}
for name, per in KINDS.items():
    parts, picture = read(f'{SRC}/{name}.glb')
    tree = per == 8
    green = np.concatenate([p['at'].reshape(-1, 3) for p in parts if p['name'].startswith(LEAF)])
    lo, hi = green.min(0), green.max(0)
    heart, reach = (lo + hi) / 2, (hi - lo) / 2
    if not tree:
        # Una mata recibe luz desde arriba: su centro está a ras de suelo.
        heart, reach = np.array([heart[0], 0, heart[2]]), np.array([reach[0], hi[1], reach[2]])
    for level, (share, grow, wood, twig) in enumerate(LEVELS['tree' if tree else 'low']):
        mesh = Mesh()
        for p in parts:
            k = cell(p['label'], picture(p['image'])) if p['image'] is not None else WHITE
            if p['name'].startswith(LEAF):
                leaves(mesh, p, per, share, grow, k, heart, reach)
            elif p['name'].startswith(('Naranja', 'Lim')):
                if level < 2:
                    some = dict(p, at=p['at']) if level == 0 else dict(p, at=p['at'].reshape(-1, 120, 3, 3)[::2].reshape(-1, 3, 3))
                    fruit(mesh, some, 120, p['tone'] if k == WHITE else np.ones(3), k, 4 if level == 0 else 3)
            elif p['name'].startswith(('Ramillas', 'Tallos')) and (tree or name == 'Seto'):
                if twig and tree:
                    t = p['at'].reshape(-1, 8, 3, 3)
                    pick = np.sort(dice.permutation(len(t))[:round(len(t) * twig)])
                    mesh.soup(t[pick].reshape(-1, 3, 3), p['n'].reshape(-1, 8, 3, 3)[pick].reshape(-1, 3, 3), place(np.full((len(pick) * 8, 3, 2), .5), k), p['tone'])
            else:
                at, n, uv = fewer(p, wood if tree or level else 1)
                if len(at):
                    span = p['uv'].reshape(-1, 2)
                    a, b = span.min(0), span.max(0)
                    uv = (uv - a) / np.maximum(b - a, 1) if k != WHITE else np.full(uv.shape, .5)
                    dark = np.ones(3) * .5 if p['name'] == 'Seto interior' else p['tone']
                    mesh.soup(at, n, place(uv, k), dark)
        done[f'{name}_{level}'] = mesh
        print('LISTO', f'{name}_{level}', sum(map(len, mesh.ix)), 'triángulos', flush=True)

im = bpy.data.images.new('hojas', SIDE * COLS, SIDE * ROWS)
im.pixels[:] = np.concatenate([sheet, np.ones(sheet.shape[:2] + (1,), np.float32)], -1).ravel()
bpy.context.scene.render.image_settings.quality = 90
im.file_format = 'JPEG'
im.filepath_raw = tempfile.gettempdir() + '/hojas.jpg'
im.save()
jpg = open(im.filepath_raw, 'rb').read()

blob, views, accs, meshes, nodes = bytearray(), [], [], [], []


def view(data, target=None):
    while len(blob) % 4:
        blob.append(0)
    views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data), **({'target': target} if target else {})))
    blob.extend(data)
    return len(views) - 1


def accessor(a, kind, code, target, norm=False, bounds=False):
    accs.append(dict(bufferView=view(a.tobytes(), target), componentType=code, count=len(a), type=kind, **({'normalized': True} if norm else {}), **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if bounds else {})))
    return len(accs) - 1


for name, m in done.items():
    at, n, uv, tone, ix = (np.concatenate(x) for x in (m.at, m.n, m.uv, m.tone, m.ix))
    n8 = np.zeros((len(n), 4), np.int8)
    n8[:, :3] = np.round(np.clip(n, -1, 1) * 127)
    c8 = np.full((len(n), 4), 255, np.uint8)
    # Hojas más claras que uno no caben: se guarda todo a la mitad y el juego lo dobla.
    c8[:, :3] = np.round(np.clip(tone / 2, 0, 1) * 255)
    attrs = dict(POSITION=accessor(at.astype('<f4'), 'VEC3', 5126, 34962, bounds=True), NORMAL=accessor(n8, 'VEC3', 5120, 34962, True), TEXCOORD_0=accessor(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'), 'VEC2', 5123, 34962, True), COLOR_0=accessor(c8, 'VEC4', 5121, 34962, True))
    views[accs[attrs['NORMAL']]['bufferView']]['byteStride'] = 4
    meshes.append(dict(name=name, primitives=[dict(attributes=attrs, indices=accessor(ix.ravel().astype('<u4'), 'SCALAR', 5125, 34963), material=0)]))
    nodes.append(dict(name=name, mesh=len(meshes) - 1))
image = view(jpg)
j = dict(asset=dict(version='2.0', generator='scripts/blender/plants.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views,
         materials=[dict(name='plantas', doubleSided=True, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.62))], textures=[dict(source=0)], images=[dict(bufferView=image, mimeType='image/jpeg')], buffers=[dict(byteLength=len(blob))])
head = json.dumps(j, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
blob.extend(b'\0' * (-len(blob) % 4))
with open(OUT, 'wb') as f:
    f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(head) + len(blob), len(head), 0x4E4F534A) + head + struct.pack('<II', len(blob), 0x004E4942) + blob)
print('HOJAS', cells, len(jpg) // 1024, 'kB;', os.path.getsize(OUT) // 1024, 'kB')
