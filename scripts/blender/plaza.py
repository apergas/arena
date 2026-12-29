"""Coloca los modelos de la plaza que ha hecho el usuario en las coordenadas del juego, quita lo que no se usa y deja dos ficheros:
`plaza.glb`, lo que se dibuja, una malla por zona y material, y `placed.glb`, los edificios enteros, de los que `scripts/shells.ts` saca los contornos con los que se choca.
Además, `stalls.json`, los locales, que dibuja `view/front.ts`, el color de cada edificio y las imágenes de ladrillo y de madera de `assets/map`, con su relieve.
No usa Blender: solo numpy y Pillow.
python3 -P scripts/blender/plaza.py assets/source/virgen assets/plaza.glb"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:]
# Del modelo al juego: x al este, y hacia arriba, z al sur. La calle queda a cota 0.
SHIFT = np.array([-8.98, -.45, -8.29])
# Centro real, en OpenStreetMap, de las dos torres que el modelo pone en otro sitio.
REAL = {'Micalet': (-36.63, 105.735), 'Catedral_Cimborrio': (21.85, 56.11)}
# Por debajo de esta altura el cimborrio queda dentro de la nave.
NAVE = 21
# Cada edificio que se usa, por un punto de dentro, con su zona. Los demás del modelo cierran una calle, quedan fuera del juego o tienen algo mejor en su sitio.
KEEP = {
    '03_Catedral': [((6.6, 39.9), 'cathedral'), ((22, 29), 'cathedral')],
    '04_Basilica': [((30, 0), 'basilica')],
    '05_Casa_del_Vestuario': [((-24, 34), 'vestuari'), ((-50, 36), 'vestuari')],
    '06_Balcones_poniente': [((-68, -6), 'west'), ((-54, -4), 'west'), ((-44, 5), 'west'), ((-45, 22), 'west')],
    '07_Fachadas_norte': [((-74, -60), 'north_1'), ((-56, -58), 'north_1'), ((-40, -57), 'north_1'), ((-20, -72), 'north_2'), ((-10, -67), 'north_2'), ((-2, -68), 'north_2'), ((17, -62), 'north_2'), ((25, -49), 'north_3'), ((34, -45), 'north_3')],
    '08_Fondos_de_calle': [((-27, 49), 'vestuari')],
    '17_Trasera_Basilica': [((45, -15), 'basilica')],
    '19_Almoina': [((56, -14), 'almoina'), ((61, -25), 'almoina'), ((86, 25.7), 'almoina'), ((80, 25), 'almoina'), ((93, 0), 'almoina'), ((93, 20), 'almoina')],
    '20_Entorno_Almoina': [((44, 38), 'cathedral'), ((78, 35.5), 'street'), ((81, -37), 'north_3')],
}
# Mallas que van enteras a una zona, sin repartir por edificios.
WHOLE = {'Catedral_Cimborrio': 'cimborrio', 'Micalet': 'micalet', 'Pasadizo': 'cathedral', 'Catedral_Arcadas': 'cathedral'}
# La nave del modelo es más corta que la de verdad: se queda la del mapa.
SKIP = {'Nave_Catedral'}
# De qué es cada material del modelo. Los que no salen aquí van pintados, sin dibujo.
SKIN = {
    'ashlar': ['sillar', 'dorado', 'galeria'], 'slab': ['acera'], 'plaster': ['piedra', 'crema', 'Blanco'],
    'stucco': ['estucado', 'Marfil', 'Arena', 'Albero', 'Salvia', 'Terracota', 'Gris', 'Azul ceniza'],
    'brick': ['ladrillo'], 'tile': ['teja'], 'glaze': ['esmalte'], 'wood': ['madera', 'Contraventanas'],
    'iron': ['hierro', 'Reja', 'Forja', 'Metal', 'Cobre'], 'glass': ['Cristal', 'Vidrio'], 'pool': ['Lucernario'],
}
OF = {m: k for k, l in SKIN.items() for m in l}
# Cuánto mide en el modelo un metro de pared en su imagen. Los demás materiales no traen un dibujo que valga, y se miden aquí.
SCALE = {'sillar': .175, 'dorado': .196, 'galeria': .185, 'acera': .175, 'piedra': 1 / 3, 'crema': .25, 'estucado': 1 / 6, 'ladrillo': .2083, 'teja': .25, 'esmalte': 1 / 6, 'madera': .5}
DTYPE, SIZE = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}, {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def linear(c):
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def read(name):
    """Las mallas sin copias de una pieza: nombre, material, triángulos, normales, color medio y sitio en la imagen, en metros."""
    b = open(os.path.join(SRC, 'Piezas', name + '.glb'), 'rb').read()
    n, = struct.unpack('<I', b[12:16])
    j, d = json.loads(b[20:20 + n]), b[28 + n:]

    def get(i):
        a = j['accessors'][i]
        v, k = j['bufferViews'][a['bufferView']], SIZE[a['type']]
        return np.frombuffer(d, DTYPE[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)

    def tone(m):
        look = m['pbrMetallicRoughness']
        c, t = np.array(look.get('baseColorFactor', [1, 1, 1, 1])[:3], float), look.get('baseColorTexture')
        if t:
            v = j['bufferViews'][j['images'][j['textures'][t['index']]['source']]['bufferView']]
            im = Image.open(io.BytesIO(d[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB').resize((64, 64), Image.BOX)
            c = c * linear(np.asarray(im, float) / 255).mean((0, 1))
        return c
    for node in j['nodes']:
        if 'mesh' in node and not any(k in node for k in ('translation', 'rotation', 'scale', 'matrix')):
            for p in j['meshes'][node['mesh']]['primitives']:
                m, ix = j['materials'][p['material']], get(p['indices']).ravel()
                yield node['name'], m['name'], get(p['attributes']['POSITION'])[ix].reshape(-1, 3, 3) + SHIFT, get(p['attributes']['NORMAL'])[ix].reshape(-1, 3, 3), tone(m), get(p['attributes']['TEXCOORD_0'])[ix].reshape(-1, 3, 2) * (1, -1) / SCALE.get(m['name'], 1)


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


zones, prisms, stood, walls = {}, [], [], []


def add(zone, *parts):
    """Triángulos, normales, colores, dibujo y material de cada uno."""
    zones.setdefault(zone, []).append(parts)


for name, keep in KEEP.items():
    nodes = {}
    for node, mat, t, n, tone, uv in read(name):
        nodes.setdefault(node, []).append((mat, t, n, np.broadcast_to(tone, (len(t), 3)), uv))
    for node, list_ in nodes.items():
        if node in SKIP:
            continue
        mat, t, n, c, uv = np.concatenate([[p[0]] * len(p[1]) for p in list_]), *(np.concatenate([p[k] for p in list_]) for k in (1, 2, 3, 4))
        if node in REAL:
            box = t.reshape(-1, 3)[:, [0, 2]]
            t = t + np.insert(np.array(REAL[node]) - (box.min(0) + box.max(0)) / 2, 1, 0)
        if node in WHOLE:
            add(WHOLE[node], t, n, c, uv, mat)
            continue
        label = pieces(t)
        count = label.max() + 1
        flat = t.reshape(-1, 3)
        lab3 = np.repeat(label, 3)
        lo, hi = np.full((count, 3), 1e9), np.full((count, 3), -1e9)
        np.minimum.at(lo, lab3, flat)
        np.maximum.at(hi, lab3, flat)
        # Los cuerpos de los edificios: cajas grandes que llegan al suelo. Lo demás son adornos, y van con el que tengan más cerca.
        bodies = []
        for k in np.flatnonzero((lo[:, 1] < .3) & (hi[:, 1] > 4.8) & (np.bincount(label) < 200) & ((hi - lo)[:, [0, 2]].min(1) > 1.4)):
            r = ring(flat[lab3 == k][:, [0, 2]])
            if abs(np.sum(r[:, 0] * np.roll(r[:, 1], -1) - r[:, 1] * np.roll(r[:, 0], -1))) > 24:
                zone = next((z for at, z in keep if away(r, np.array([at]))[0] < 0), None)
                bodies.append((r, zone, hi[k, 1]))
                # Su color por encima de los bajos, para que las casas de al lado hagan juego.
                q = t[label == k]
                face = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
                size = np.linalg.norm(face, axis=1) * (np.abs(face[:, 1]) < .2 * np.linalg.norm(face, axis=1)) * (q[:, :, 1].max(1) > 6)
                if zone and size.any():
                    tint = (c[label == k] * size[:, None]).sum(0) / size.sum()
                    tint = np.where(tint <= .0031308, tint * 12.92, 1.055 * tint ** (1 / 2.4) - .055)
                    walls.append(dict(ring=r.round(2).tolist(), tone=int((tint * 255).round().astype(int) @ [65536, 256, 1])))
                # Solo las plantas sin entrantes sirven para saber qué queda dentro.
                if zone and np.abs(away(r, flat[lab3 == k][:, [0, 2]])).max() < .02:
                    prisms.append((r, hi[k, 1]))
        mids = (lo + hi)[:, [0, 2]] / 2
        far = np.stack([away(r, mids) for r, _, _ in bodies])
        # Un adorno que toca dos edificios es del que se queda.
        far -= np.array([.02 if z else 0 for _, z, _ in bodies])[:, None]
        best, near = far.argmin(0), far.min(0)
        # Una pieza puede traer la fachada de un edificio que venía en otra anterior: la trasera de la basílica.
        guest = np.full(count, '', 'U12')
        if stood:
            apart = np.stack([away(r, mids) for r, _ in stood])
            guest = np.where((near > 2.6) & (apart.min(0) < 1.7), np.array([z for _, z in stood])[apart.argmin(0)], '')
            for z in np.unique(guest[guest != '']):
                on = (guest == z)[label]
                add(z, *(a[on] for a in (t, n, c, uv, mat)))
        # En l'Almoina, lo que no levanta metro y medio es la terraza: suelo, rampa, peldaños, pretiles y la lámina de agua. Las farolas van aparte.
        low = gone = np.zeros(count, bool)
        if name == '19_Almoina':
            # Fuera el pretil que separa el rellano de la rampa del resto de la terraza: por ahí se pasa.
            gone = np.hypot(*(mids - (60.95, -4.8)).T) < .1
            low = ~gone & (hi[:, 1] < 1.5) & (mids[:, 0] > 55.6) & (mids[:, 1] > -7.7) & (lo[:, 0] < 85.6)
            # Los peldaños del norte se alargan hasta tocar el rellano: en el metro que quedaba suelto, el borde tiene dos centímetros más de lo que se sube andando.
            for k in np.flatnonzero(low & (lo[:, 0] > 61.9) & (hi[:, 0] < 66.3) & (hi[:, 2] < -5.9) & (hi[:, 1] < .6)):
                p = t[label == k]
                p[p[:, :, 0] < 64] += np.array([-1.1, 0, -.096])
                t[label == k] = p
            add('terrace', *(a[low[label]] for a in (t, n, c, uv, mat)))
        stood += [(r, z) for r, z, _ in bodies if z]
        for z in dict.fromkeys(z for _, z in keep):
            mine = ~low & ~gone & np.isin(best, [i for i, b in enumerate(bodies) if b[1] == z]) & (near < 2.6)
            on = mine[label]
            if on.any():
                add(z, *(a[on] for a in (t, n, c, uv, mat)))
for name in ('01_Pavimento', '02_Escalones_y_calles'):
    for node, mat, t, n, tone, uv in read(name):
        # Del suelo, solo la plaza hundida y sus peldaños: las calles son las del juego.
        if mat in ('acera', 'calle') or mat == 'gris' and node != 'Pavimento':
            continue
        add('square', t, n, np.broadcast_to(tone, (len(t), 3)), uv, np.array([mat] * len(t)))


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


def spin(a):
    return np.array([a[1], -a[0]])


def stalls(t, mat):
    """Los locales de una zona: un travesaño a ras del suelo con sus lunas detrás. Se guarda el hueco, su cartela y el faldón de su toldo."""
    low = np.flatnonzero((t[:, :, 1].max(1) < 4.2) & (t[:, :, 1].min(1) > -.02))
    if not len(low):
        return
    label = pieces(t[low])
    parts = [(mat[low[label == k][0]], t[low[label == k]].reshape(-1, 3)) for k in range(label.max() + 1)]
    parts = [(m, q, q.min(0), q.max(0)) for m, q in parts]
    panes = [q for m, q, a, b in parts if m in ('Cristal', 'Vidrio') and a[1] < .35 and b[1] > 3.4]
    for m, q, a, b in parts:
        if m not in ('Forja', 'Contraventanas') or not (.15 < a[1] < .25 and .28 < b[1] < .36):
            continue
        flat, mid = q[:, [0, 2]], (q[:, [0, 2]].min(0) + q[:, [0, 2]].max(0)) / 2
        # Lo largo del travesaño, sin contar su grueso: el lado mayor de su caja más ajustada.
        turns = np.arange(720) * np.pi / 720
        u = min(np.stack([np.cos(turns), np.sin(turns)], 1), key=lambda u: np.ptp(flat @ spin(u)))
        mine = [p for p in panes if np.abs((p[:, [0, 2]].mean(0) - mid) @ u) < 1.5 and np.abs((p[:, [0, 2]].mean(0) - mid) @ spin(u)) < .4]
        if not mine:
            continue
        out = spin(u)
        if (np.concatenate(mine)[:, [0, 2]].mean(0) - mid) @ out > 0:
            out = -out
        along = np.array([out[1], -out[0]])
        s, d = flat @ along, (flat @ out).max()
        half, middle = np.ptp(s) / 2 + .02, (s.max() + s.min()) / 2

        def at(p):
            return np.abs((p[:, [0, 2]].max(0) + p[:, [0, 2]].min(0)) / 2 @ along - middle), (p[:, [0, 2]] @ out).max() - d
        board = next(((lo, hi, p) for _, p, lo, hi in parts if 3 < lo[1] < 3.5 and 3.7 < hi[1] < 4.1 and at(p)[0] < .5 and abs(at(p)[1]) < .4 and np.ptp(p[:, [0, 2]] @ along) > 1.5), None)
        if board is None or half < .8:
            continue
        flap = next(((lo, hi, p) for k, p, lo, hi in parts if k in ('Lona', 'Blanco') and lo[1] > 2.6 and hi[1] < 3.15 and at(p)[0] < .5 and .4 < at(p)[1] < 2.5), None)
        lo, hi, p = flap or board
        foot = along * middle + out * d
        yield dict(at=foot.round(3).tolist(), out=out.round(5).tolist(), w=round(half * 2, 3), h=round(float(board[0][1]), 3), sign=dict(d=round(float(at(p)[1]) + .012, 3), y=round(float(lo[1]), 3), h=round(float(hi[1] - lo[1]), 3)))


def carve(parts, holes):
    """Quita de los triángulos lo que cae dentro del hueco de cada local, y corta los que lo cruzan."""
    for h in holes:
        t, extra = parts[0], [[] for _ in parts]
        keep = np.ones(len(t), bool)
        out = np.array(h['out'])
        along = np.array([out[1], -out[0]])
        face = [(along, h['w'] / 2), (-along, h['w'] / 2), (out, .14), (-out, .8)]
        planes = [(np.array([v[0], 0, v[1]]), v @ np.array(h['at']) + m) for v, m in face] + [(np.array([0, 1., 0]), h['h']), (np.array([0, -1., 0]), .02)]
        touch = np.all([(t @ n).min(1) < m - 1e-4 for n, m in planes], 0)
        for i in np.flatnonzero(touch):
            inner, left = np.concatenate([parts[k][i].astype(float) for k in (0, 1, 3)], 1), []
            for n, m in planes:
                away, a, b = inner[:, :3] @ n - m, [], []
                for k in range(len(inner)):
                    p, q, e, f = inner[k], inner[(k + 1) % len(inner)], away[k], away[(k + 1) % len(inner)]
                    (a if e > 0 else b).append(p)
                    if (e > 0) != (f > 0):
                        x = p + (q - p) * e / (e - f)
                        a.append(x)
                        b.append(x)
                if len(a) > 2:
                    left.append(np.array(a))
                inner = np.array(b)
                if len(inner) < 3:
                    break
            if len(inner) < 3:
                continue
            keep[i] = False
            for poly in left:
                for k in range(1, len(poly) - 1):
                    v = poly[[0, k, k + 1]]
                    for o, a in zip(extra, (v[:, :3], v[:, 3:6], parts[2][i], v[:, 6:8], parts[4][i])):
                        o.append(a)
        parts = [np.concatenate([p[keep], np.array(e)]) if e else p[keep] for p, e in zip(parts, extra)]
    return parts


def relief(name, to, strength):
    """Una imagen del modelo, con el relieve que sugiere: lo claro sobresale."""
    b = open(os.path.join(SRC, 'Piezas', '06_Balcones_poniente.glb'), 'rb').read()
    n, = struct.unpack('<I', b[12:16])
    j = json.loads(b[20:20 + n])
    v = j['bufferViews'][next(i for i in j['images'] if i['name'] == name)['bufferView']]
    im = Image.open(io.BytesIO(b[28 + n + v.get('byteOffset', 0):][:v['byteLength']])).convert('RGB')
    y = np.asarray(im, float) @ [.3, .59, .11] / 255
    g = np.stack([(np.roll(y, 1, 1) - np.roll(y, -1, 1)) * strength, (np.roll(y, -1, 0) - np.roll(y, 1, 0)) * strength, np.ones_like(y)], 2)
    im.save(os.path.join(os.path.dirname(OUT), 'map', to + '_map.jpg'), quality=88)
    Image.fromarray(((g / np.linalg.norm(g, axis=2, keepdims=True) * .5 + .5) * 255).round().astype(np.uint8)).save(os.path.join(os.path.dirname(OUT), 'map', to + '_normal.jpg'), quality=88)


placed, drawn, shops, count = {}, {}, [], 0
for zone, parts in zones.items():
    t, n, c, uv, mat = (np.concatenate([p[k] for p in parts]) for k in range(5))
    area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
    t, n, c, uv, mat, area = (a[area > 1e-7] for a in (t, n, c, uv, mat, area))
    flat = t.reshape(-1, 3)
    placed[zone] = flat, np.zeros_like(flat), np.zeros_like(flat), np.zeros((len(flat), 2))
    # Fuera lo que nadie puede ver: lo que mira al suelo, lo que queda dentro de otro edificio y lo repetido.
    mean = n.mean(1)
    hidden = (mean[:, 1] < -.9) & (t[:, :, 1].max(1) < .05)
    if zone == 'square':
        # La losa de arriba del escalonado está a ras de la calle: la dibuja el suelo del juego.
        hidden |= (mean[:, 1] > .9) & (np.abs(t[:, :, 1]).max(1) < .004)
    if zone == 'cimborrio':
        hidden |= t[:, :, 1].max(1) < NAVE
    if zone != 'square':
        # Cada cara, por sus puntas, metidas un poco hacia su centro y sacadas dos dedos hacia fuera.
        ends = np.concatenate([t * .98 + t.mean(1, keepdims=True) * .02, t.mean(1, keepdims=True)], 1) + mean[:, None] * .02
        for r, high in prisms:
            near = np.flatnonzero((t[:, :, 0].max(1) > r[:, 0].min()) & (t[:, :, 0].min(1) < r[:, 0].max()) & (t[:, :, 2].max(1) > r[:, 1].min()) & (t[:, :, 2].min(1) < r[:, 1].max()) & (t[:, :, 1].max(1) < high - .03))
            if len(near):
                hidden[near] |= (away(r, ends[near][:, :, [0, 2]].reshape(-1, 2)).reshape(-1, 4) < -.005).all(1)
    key = np.sort((t.reshape(-1, 3) * 500).round().astype(int).reshape(-1, 3, 3).view('i8,i8,i8').reshape(-1, 3), 1)
    seen = np.unique(np.concatenate([key.view('i8').reshape(len(t), -1), (mean * 4).round().astype(int)], 1), axis=0, return_index=True)[1]
    twice = np.ones(len(t), bool)
    twice[seen] = False
    on = ~(hidden | twice)
    here = list(stalls(t, mat))
    shops += here
    skin = np.array([OF.get(m, 'paint') for m in mat], 'U8')
    # La piedra lisa hace de sillar en las paredes grandes; en molduras y marcos se queda sin juntas.
    skin[(mat == 'piedra') & (area > 3) & (np.abs(mean[:, 1]) < .2)] = 'ashlar'
    e, f = (uv[:, 1] - uv[:, 0]).T, (uv[:, 2] - uv[:, 0]).T
    own = np.isin(mat, list(SCALE)) & (np.abs(turn(e, f)) > area * .3)
    uv = np.where(own[:, None, None], uv, level(t))
    # Cada luna queda un poco torcida, como las de verdad: así no reflejan todas lo mismo.
    pane = np.flatnonzero(skin == 'glass')
    if len(pane):
        label = pieces(t[pane])
        n[pane] += np.random.default_rng(7).uniform(-.03, .03, (label.max() + 1, 3))[label][:, None]
        n[pane] /= np.linalg.norm(n[pane], axis=2, keepdims=True)
    if zone == 'square':
        skin[:] = 'floor'
    t, n, c, uv, skin = carve([a[on] for a in (t, n, c, uv, skin)], here)
    for k in np.unique(skin):
        drawn[f'{zone}_{k}'] = t[skin == k].reshape(-1, 3), n[skin == k].reshape(-1, 3), np.repeat(c[skin == k], 3, 0), uv[skin == k].reshape(-1, 2)
    count += len(t)
    print(f'{zone:10} {len(on):7} triángulos, {len(t):7} a la vista, {len(here)} locales')
write(os.path.join(SRC, 'placed.glb'), placed, False)
write(OUT, drawn, True)
with open(os.path.join(SRC, 'stalls.json'), 'w') as f:
    json.dump(dict(stalls=shops, walls=walls), f)
relief('ladrillo', 'brick', 5)
relief('madera', 'timber', 3)
print(f"{count} triángulos en {len(drawn)} mallas, {len(shops)} locales, {os.path.getsize(OUT) / 1e6:.1f} MB")
