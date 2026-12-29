"""Lo que comparten `plaza.py` y `yard.py`: leer las piezas del usuario, sus materiales y escribir un `.glb`."""
import io
import json
import os
import struct

import numpy as np
from PIL import Image

# Del modelo al juego: x al este, y hacia arriba, z al sur. La calle queda a cota 0.
SHIFT = np.array([-8.98, -.45, -8.29])
# De qué es cada material del modelo. Los que no salen aquí van pintados, sin dibujo.
SKIN = {
    'ashlar': ['sillar', 'dorado', 'galeria', 'silleria', 'piedra_caliza'], 'slab': ['acera'], 'plaster': ['piedra', 'crema', 'Blanco', 'piedra_gris', 'marques'],
    'stucco': ['estucado', 'Marfil', 'Arena', 'Albero', 'Salvia', 'Terracota', 'Gris', 'Azul ceniza', 'canela'],
    'brick': ['ladrillo', 'ladrillo_claro'], 'tile': ['teja'], 'glaze': ['esmalte'], 'wood': ['madera', 'Contraventanas', 'persiana'],
    'iron': ['hierro', 'Reja', 'Forja', 'Metal', 'Cobre'], 'glass': ['Cristal', 'Vidrio'], 'pool': ['Lucernario'], 'losas': ['losas'],
}
OF = {m: k for k, l in SKIN.items() for m in l}
# Cuánto mide en el modelo un metro de pared en su imagen. El ladrillo claro, algo menos: el dibujo es el del rojo, que en él saldría grande. Los demás materiales no traen un dibujo que valga, y se miden aquí.
SCALE = {'sillar': .175, 'dorado': .196, 'galeria': .185, 'acera': .175, 'piedra': 1 / 3, 'crema': .25, 'estucado': 1 / 6, 'ladrillo': .2083, 'teja': .25, 'esmalte': 1 / 6, 'madera': .5,
         'silleria': .2169, 'piedra_caliza': .2326, 'ladrillo_claro': .157, 'losas': .2315, 'piedra_gris': 1 / 3, 'marques': .2, 'canela': .25, 'persiana': .7353}
DTYPE, SIZE = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}, {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def linear(c):
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def load(path):
    """Un `.glb`: su índice, cómo leer una lista de números y cómo abrir una imagen."""
    b = open(path, 'rb').read()
    n, = struct.unpack('<I', b[12:16])
    j, d = json.loads(b[20:20 + n]), b[28 + n:]

    def get(i):
        a = j['accessors'][i]
        v, k = j['bufferViews'][a['bufferView']], SIZE[a['type']]
        return np.frombuffer(d, DTYPE[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)

    def picture(image):
        v = j['bufferViews'][image['bufferView']]
        return Image.open(io.BytesIO(d[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')
    return j, get, picture


def parts(j, get, picture, mesh):
    """Lo que trae una malla, por materiales: nombre, triángulos, normales, color medio y sitio en la imagen, en metros."""
    for p in j['meshes'][mesh]['primitives']:
        m, ix = j['materials'][p['material']], get(p['indices']).ravel()
        look = m['pbrMetallicRoughness']
        c, t = np.array(look.get('baseColorFactor', [1, 1, 1, 1])[:3], float), look.get('baseColorTexture')
        if t:
            c = c * linear(np.asarray(picture(j['images'][j['textures'][t['index']]['source']]).resize((64, 64), Image.BOX), float) / 255).mean((0, 1))
        yield m['name'], get(p['attributes']['POSITION'])[ix].reshape(-1, 3, 3).astype(float), get(p['attributes']['NORMAL'])[ix].reshape(-1, 3, 3), c, get(p['attributes']['TEXCOORD_0'])[ix].reshape(-1, 3, 2) * (1, -1) / SCALE.get(m['name'], 1)


def where(src, name):
    """Dónde está una pieza: gana la de la ampliación de la calle del Micalet, que trae también algunas de la plaza corregidas."""
    new = os.path.join(src, '..', 'ampliacion', name + '.glb')
    return new if os.path.exists(new) else os.path.join(src, 'Piezas', name + '.glb')


def placed(node):
    return any(k in node for k in ('translation', 'rotation', 'scale', 'matrix'))


def read(path):
    """Las mallas sin copias de una pieza, ya en su sitio: nombre de la malla y lo que da `parts`."""
    j, get, picture = load(path)
    for node in j['nodes']:
        if 'mesh' in node and not placed(node):
            for mat, t, *rest in parts(j, get, picture, node['mesh']):
                yield node['name'], mat, t + SHIFT, *rest


def pieces(t):
    """A qué trozo suelto pertenece cada triángulo."""
    _, s = np.unique((t.reshape(-1, 3) * 1000).round().astype(int), axis=0, return_inverse=True)
    s = s.ravel().reshape(-1, 3)
    label = np.arange(s.max() + 1)
    while True:
        low, new = label[s].min(1), label.copy()
        for c in range(3):
            np.minimum.at(new, s[:, c], low)
        new = new[new]
        if (new == label).all():
            return np.unique(label[s[:, 0]], return_inverse=True)[1]
        label = new


def turn(a, b):
    return a[0] * b[1] - a[1] * b[0]


def ring(p):
    """El contorno convexo de unos puntos."""
    p = np.unique(p.round(3), axis=0)
    out = []
    for q in (p, p[::-1]):
        h = []
        for v in q:
            while len(h) > 1 and turn(h[-1] - h[-2], v - h[-2]) <= 0:
                h.pop()
            h.append(v)
        out += h[:-1]
    return np.array(out)


def away(r, p):
    """Distancia de cada punto a un contorno convexo: negativa por dentro."""
    e = np.roll(r, -1, 0) - r
    n = np.stack([e[:, 1], -e[:, 0]], 1) / np.hypot(*e.T)[:, None]
    face = ((p[:, None] - r[None]) * n[None]).sum(2).max(1)
    s = np.clip(((p[:, None] - r[None]) * e[None]).sum(2) / (e ** 2).sum(1)[None], 0, 1)
    edge = np.hypot(*np.moveaxis(p[:, None] - r[None] - s[..., None] * e[None], 2, 0)).min(1)
    return np.where(face < 0, face, edge)


def write(path, meshes, extra):
    """Un `.glb` con sus mallas. `extra`: además de los puntos, normales, colores y dibujo."""
    out, views, access, prims = b'', [], [], []

    def put(a, kind, comp, target, norm=False, box=False):
        nonlocal out
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=a.nbytes, target=target, **({'byteStride': a.strides[0]} if target == 34962 else {})))
        access.append(dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=kind, **({'normalized': True} if norm else {}), **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if box else {})))
        out += a.tobytes() + b'\0' * (-a.nbytes % 4)
        return len(access) - 1
    for name, (p, n, c, uv) in meshes.items():
        v = np.zeros(len(p), [('p', '<f4', 3), ('n', 'i1', 4), ('c', 'u1', 4), ('u', '<f4', 2)])
        v['u'] = uv.round(4)
        v['p'], v['n'][:, :3], v['c'][:, :3], v['c'][:, 3] = p, (n * 127).round(), (np.clip(c, 0, 1) * 255).round(), 255
        u, ix = np.unique(v, return_inverse=True)
        at = dict(POSITION=put(np.ascontiguousarray(u['p']), 'VEC3', 5126, 34962, box=True))
        if extra:
            at |= dict(NORMAL=put(np.ascontiguousarray(u['n']), 'VEC3', 5120, 34962, True), COLOR_0=put(np.ascontiguousarray(u['c']), 'VEC4', 5121, 34962, True), TEXCOORD_0=put(np.ascontiguousarray(u['u']), 'VEC2', 5126, 34962))
        prims.append(dict(name=name, primitives=[dict(attributes=at, indices=put(ix.ravel().astype('<u4'), 'SCALAR', 5125, 34963))]))
    j = json.dumps(dict(asset=dict(version='2.0', generator='plaza.py'), scene=0, scenes=[dict(nodes=list(range(len(prims))))], nodes=[dict(name=m['name'], mesh=i) for i, m in enumerate(prims)], meshes=prims, accessors=access, bufferViews=views, buffers=[dict(byteLength=len(out))])).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(out)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + out)


def level(t):
    """El dibujo de cada cara, en metros: a lo largo de la pared y hacia arriba; en lo llano, este y norte."""
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    side = np.stack([n[:, 2], -n[:, 0]], 1) / np.maximum(np.hypot(n[:, 0], n[:, 2]), 1e-9)[:, None]
    wall = np.stack([(t[:, :, [0, 2]] * side[:, None]).sum(2), t[:, :, 1]], 2)
    return np.where((np.abs(n[:, 1]) > .8)[:, None, None], t[:, :, [0, 2]] * (1, -1), wall)
