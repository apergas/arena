"""Los jardines, las plantas en maceta y los muebles de la plaza que ha hecho el usuario. Deja dos ficheros:
`yard.glb`, lo que se dibuja: lo que va suelto, ya en su sitio (`zona_material`), y los modelos que se repiten (`modelo__detalle__material`), las plantas con tres detalles según la distancia;
y `yard.json`, dónde va cada copia y con qué se choca, que lee `scripts/place.ts`.
Los naranjos, limoneros, setos, rosales, bancos, pilares y verjas son los mismos que ya están en `plants.glb` y `street.glb`: de ellos solo se saca el sitio.
No usa Blender: solo numpy y Pillow.
python3 -P scripts/blender/yard.py assets/source/virgen assets/yard.glb"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb import OF, SHIFT, level, load, parts, pieces, placed, read, ring, where, write  # noqa: E402

SRC, OUT = sys.argv[1:]
dice = np.random.default_rng(7)
# El albero del jardín está cinco centímetros por encima de la calle: se baja casi a ras, para no andar con los pies dentro.
SINK = np.array([0, -.038, 0])
OF = OF | {'arena': 'earth', 'tierra': 'earth', 'granito': 'slab', 'bark': 'bark', 'fibra': 'bark', 'calle': 'setts', 'Agua en movimiento.001': 'fall', 'Espuma.001': 'foam', 'Reflejo.001': 'gleam', 'seto': 'leaf'}
KNOWN = ('Naranjo_Alto', 'Naranjo_CopaAncha', 'Limonero', 'Rosal', 'Seto', 'Banco', 'Pilar', 'Verja')
stills, models, spots, guards = {}, {}, [], []


def path(name):
    return where(SRC, name)


def skin(mat):
    return 'leaf' if mat.startswith(('Palmito', 'Pino')) else OF.get(mat, 'paint')


def keep(where, mat, t, n, tone, uv):
    where.setdefault(skin(mat), []).append((t.reshape(-1, 3), n.reshape(-1, 3), np.broadcast_to(tone, (len(t) * 3, 3)), uv.reshape(-1, 2)))


def still(zone, mat, t, n, tone, uv):
    """Lo que va suelto. El dibujo de los adoquines y del agua es el suyo; lo demás se mide en metros."""
    keep(stills.setdefault(zone, {}), mat, t, n, tone, uv if skin(mat) == 'setts' else uv * (1, -1) if skin(mat) in ('fall', 'foam', 'gleam') else level(t))


def split(t):
    label = pieces(t)
    return [t[label == k] for k in range(label.max() + 1)]


def box(p, least=.05):
    """El rectángulo más ajustado, girado como haga falta. `least`: lo que mide como poco cada lado."""
    p = p.reshape(-1, 3)[:, [0, 2]]
    best = None
    for a in np.arange(90) * np.pi / 180:
        u = np.array([np.cos(a), np.sin(a)])
        m = np.stack([p @ u, p @ [-u[1], u[0]]], 1)
        lo, hi = m.min(0), m.max(0)
        if best is None or np.prod(hi - lo + .01) < best[0]:
            best = np.prod(hi - lo + .01), u, lo, hi
    _, u, lo, hi = best
    mid, half = (lo + hi) / 2, np.maximum((hi - lo) / 2, least / 2)
    return [(u * (mid[0] + x * half[0]) + np.array([-u[1], u[0]]) * (mid[1] + z * half[1])).tolist() for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


def disc(p, r=None):
    p = p.reshape(-1, 3)[:, [0, 2]]
    mid = (p.min(0) + p.max(0)) / 2
    r = r or np.ptp(p, axis=0).max() / 2
    a = (np.arange(8) + .5) * np.pi / 4
    return (mid + np.stack([np.cos(a), np.sin(a)], 1) * r).tolist()


def guard(rings, low, high, kind, walk=False):
    """Algo con lo que se choca, en las coordenadas del juego."""
    guards.append(dict(rings=[[[round(float(x), 3), round(float(z), 3)] for x, z in r] for r in rings], low=round(float(low), 3), high=round(float(high), 3), kind=kind, walk=walk))


def outline(t):
    """El borde de lo llano de arriba de una losa: sus contornos, el de fuera el primero."""
    top = t[:, :, 1].max()
    t = t[(np.abs(t[:, :, 1] - top) < .004).all(1)]
    v, ix = np.unique((t.reshape(-1, 3)[:, [0, 2]] * 500).round().astype(int), axis=0, return_inverse=True)
    e = ix.ravel().reshape(-1, 3)[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
    e = e[e[:, 0] != e[:, 1]]
    have = {tuple(p) for p in e.tolist()}
    follow = {a: b for a, b in have if (b, a) not in have}
    loops = []
    while follow:
        first, at = next(iter(follow.items()))
        loop = [first]
        while at != first and at in follow:
            loop.append(at)
            at = follow.pop(at)
        follow.pop(first, None)
        p = v[loop] / 500
        # Fuera los puntos que no hacen esquina.
        a, b = p - np.roll(p, 1, 0), np.roll(p, -1, 0) - p
        loops.append(p[np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) > 1e-4 * np.hypot(*a.T) * np.hypot(*b.T)])
    size = [abs(np.sum(p[:, 0] * np.roll(p[:, 1], -1) - p[:, 1] * np.roll(p[:, 0], -1))) for p in loops]
    return [loops[k] for k in np.argsort(size)[::-1] if size[k] > .02]


def melt(t, n, cell):
    """Junta los puntos de cada casilla y quita los triángulos que se quedan en nada."""
    key = np.floor(t.reshape(-1, 3) / cell).astype(int)
    _, ix = np.unique(key, axis=0, return_inverse=True)
    ix = ix.ravel()
    mid = np.stack([np.bincount(ix, t.reshape(-1, 3)[:, k]) for k in range(3)], 1) / np.bincount(ix)[:, None]
    f = ix.reshape(-1, 3)
    on = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    return mid[f[on]], n[on]


def bushy(t, n, tone, per, share, grow, heart, reach):
    """Hojas sueltas de `per` triángulos: se queda una parte, más grandes, con la luz del bulto de la copa y no la de cada hoja."""
    q, m = t.reshape(-1, per * 3, 3), n.reshape(-1, per * 3, 3)
    pick = np.sort(dice.permutation(len(q))[:max(1, round(len(q) * share))])
    q, m = q[pick], m[pick]
    mid = q.mean(1, keepdims=True)
    q = mid + (q - mid) * grow
    out = (mid - heart) / reach
    far = np.linalg.norm(out, axis=2, keepdims=True)
    out = out / np.maximum(far, 1e-6)
    m = m * np.where((m * out).sum(2, keepdims=True) < 0, -1, 1) * .45 + out * .55 + [0, .15, 0]
    m /= np.linalg.norm(m, axis=2, keepdims=True)
    shade = np.clip(.45 + .65 * far, .45, 1.1) * (.85 + .3 * dice.random((len(q), 1, 1)))
    return q.reshape(-1, 3, 3), m.reshape(-1, 3, 3), np.broadcast_to(tone * shade, q.shape).reshape(-1, 3)


def plant(name, list_, inst=None):
    """Una planta con tres detalles: de cerca entera; de lejos, menos hojas y más grandes."""
    green = np.concatenate([t.reshape(-1, 3) for mat, t, *_ in list_ if skin(mat) == 'leaf'])
    lo, hi = green.min(0), green.max(0)
    heart, reach, palm = (lo + hi) / 2, (hi - lo) / 2, name.startswith('Palmera')
    # Las hojas del modelo salen demasiado claras con el sol del juego.
    list_ = [(mat, t, n, tone * (.5 if mat.startswith('Palmito') else 1), uv) for mat, t, n, tone, uv in list_]
    if palm:
        heart, reach = heart - [0, .6, 0], reach + [0, .6, 0]
    for k in range(3):
        to = models.setdefault(f'{name}__{k}', {})
        for mat, t, n, tone, uv in list_:
            per = 2 if mat.startswith('Pino') else 4 if mat.startswith('Palmito') and not palm else 0
            if per:
                share, grow = (((1, 1), (.4, 1.6), (.13, 2.7)) if per == 2 else ((1, 1), (.3, 1.8), (.09, 3.2)))[k]
                p, m, c = bushy(t, n, tone, per, share, grow, heart, reach)
                to.setdefault('leaf', []).append((p.reshape(-1, 3), m.reshape(-1, 3), c, np.zeros((len(c), 2))))
                continue
            # La caja de una jardinera ya es sencilla: se queda como está.
            if mat == 'seto' or k and (palm or name == 'Pino'):
                t, n = melt(t, n, (.03 if palm else .3 if name == 'Pino' else .12, .05 if palm else .5 if name == 'Pino' else .16, .12 if palm else .8 if name == 'Pino' else .25)[k])
            if not len(t):
                continue
            if skin(mat) == 'leaf':
                if palm:
                    # Cada penacho, algo más claro por fuera.
                    out = (t - heart) / reach
                    far = np.linalg.norm(out, axis=2, keepdims=True)
                    n = np.where((n * out).sum(2, keepdims=True) < 0, -n, n) * .6 + out / np.maximum(far, 1e-6) * .4 + [0, .2, 0]
                    n = n / np.linalg.norm(n, axis=2, keepdims=True)
                    c = np.broadcast_to(tone * np.clip(.55 + .5 * far, .55, 1.1), t.shape).reshape(-1, 3)
                else:
                    # El bulto oscuro de dentro, que tapa los claros.
                    t = t.mean((0, 1)) + (t - t.mean((0, 1))) * .97 if name != 'Pino' else t
                    c = np.broadcast_to(np.array([.022, .05, .014]), t.shape).reshape(-1, 3)
                to.setdefault('leaf', []).append((t.reshape(-1, 3), n.reshape(-1, 3), c, np.zeros((len(c), 2))))
            else:
                keep(to, mat, t, n, tone, level(t))


# Lo que se repite: dónde va, y el modelo, si no lo tenía ya el juego.
for name in ('10_Jardin', '11_Arbolado', '12_Farolas_y_mobiliario', '13_Terrazas', '15_Palmeras_en_maceta', '18_Jardin_Escolania', '19_Almoina', '24_Acceso_Reina'):
    j, get, picture = load(path(name))
    for node in j['nodes']:
        if 'mesh' not in node or not placed(node):
            continue
        kind = node['name'].split('.')[0]
        base = next((k for k in KNOWN if kind == k), None)
        q, s = node.get('rotation', [0, 0, 0, 1]), node.get('scale', [1, 1, 1])
        at = np.array(node.get('translation', [0, 0, 0])) + SHIFT + (SINK if name == '10_Jardin' else 0)
        if base is None:
            # Las copias de un modelo llevan números detrás; el modelo es el mismo.
            base = next((k for k in ('Farola_CincoBrazos', 'Terraza_Mesa', 'Terraza_Silla_Lima', 'Terraza_Silla_Verde', 'Terraza_Sombrilla', 'Palmera_1', 'Palmera_2', 'Palmera_3', 'Jardinera_Madera_0', 'Jardinera_Madera_1') if kind.startswith(k)))
            if not any(m.split('__')[0] == base for m in models):
                list_ = list(parts(j, get, picture, node['mesh']))
                if base.startswith(('Palmera', 'Jardinera')):
                    plant(base, list_)
                else:
                    for mat, t, n, tone, uv in list_:
                        keep(models.setdefault(f'{base}__0', {}), mat, t, n, tone, level(t))
        spots.append(dict(model=base, at=[round(float(v), 3) for v in at], yaw=round(float(-2 * np.arctan2(q[1], q[3])), 4), size=[round(float(v), 3) for v in s]))

# El jardín del Palau: la explanada de albero, los parterres con su bordillo y el banco de piedra.
seat = {}
for node, mat, t, n, tone, uv in read(path('10_Jardin')):
    if node == 'Pino':
        # Un solo pino: va como los demás árboles, con sus tres detalles, desde el pie del tronco.
        foot = np.array([-53.06, 0, -33.45])
        seat.setdefault('pine', []).append((mat, t - foot, n, tone, uv))
        continue
    t = t + SINK
    still('garden', mat, t, n, tone, uv)
    if mat == 'arena':
        sand = [r.round(3).tolist() for r in outline(t)]
    for p in split(t) if mat in ('tierra', 'piedra', 'crema', 'sillar') else ():
        lo, hi = p.reshape(-1, 3).min(0), p.reshape(-1, 3).max(0)
        if mat == 'tierra':
            guard(outline(p), 0, .1, 'step', True)
        elif mat == 'piedra' and hi[1] < .2:
            guard([box(p)], 0, .1, 'step', True)
        elif mat == 'crema':
            guard([box(p)], 0, hi[1], 'crate', True)
        elif mat == 'piedra' and lo[1] > .4:
            guard([box(p)], 0, hi[1], 'crate')
plant('Pino', seat['pine'])
spots.append(dict(model='Pino', at=[-53.06, 0, -33.45], yaw=0, size=[1, 1, 1]))
bark = np.concatenate([t.reshape(-1, 3) for mat, t, *_ in seat['pine'] if mat == 'bark']) + foot
for a, b in ((0, 1.3), (1.3, 2.8), (2.8, 4.2), (4.2, 6)):
    p = bark[(bark[:, 1] > a - .5) & (bark[:, 1] < b + .5)]
    guard([disc(p, .42)], a, b, 'trunk')

# Alcorques, papeleras y bolardos.
for node, mat, t, n, tone, uv in read(path('11_Arbolado')):
    still('pits', mat, t, n, tone, uv)
for node, mat, t, n, tone, uv in read(path('12_Farolas_y_mobiliario')):
    still('fixtures', mat, t, n, tone, uv)
    for p in split(t):
        lo, hi = p.reshape(-1, 3).min(0), p.reshape(-1, 3).max(0)
        if hi[1] - lo[1] > .5:
            guard([disc(p)], lo[1], hi[1], 'fence')

# El acceso del norte: la calzada curva con sus bordes y sus pasos, los aparcabicis, las señales y los bolardos.
TIGHT = (40.72, -38.67)
road = []
for node, mat, t, n, tone, uv in read(path('16_Acceso_norte')):
    flat = np.ptp(t[:, :, 1], axis=1) < .01
    ground = flat & (t[:, :, 1].max(1) < .03)
    if mat == 'calle':
        road = [p[:, [0, 2]].round(2).tolist() for p in t[ground & (n[:, 0, 1] > .5)]]
    if mat in ('calle', 'Forja', 'Albero'):
        up = ground & (n[:, 0, 1] > .5)
        still('road', mat, t[up], n[up], tone, uv[up])
        if mat != 'Forja':
            continue
        t, n, uv = (a[~ground] for a in (t, n, uv))
    # Un bolardo cae pegado a la esquina de una casa real y deja un bolsillo del que no se sale: se quita.
    away = np.hypot(*(t[:, :, [0, 2]].mean(1) - TIGHT).T) > .4
    t, n, uv = t[away], n[away], uv[away]
    still('signs', mat, t, n, tone, uv)
    for p in split(t):
        lo, hi = p.reshape(-1, 3).min(0), p.reshape(-1, 3).max(0)
        if hi[1] - lo[1] < .2 or mat == 'Lona':
            continue
        if mat == 'Forja':
            guard([box(p, .06)], 0, hi[1], 'bars')
        elif hi[1] < 1.5 or mat == 'Verde':
            guard([disc(p)], 0, hi[1], 'fence')
        else:
            guard([box(p, .08)], lo[1], hi[1], 'fence')

# El jardín de la Escolanía: bordillos con su verja baja, bancos, la fuente de piedra y las farolas de un brazo, que siguen por l'Almoina.
lamps = []
for name in ('18_Jardin_Escolania', '19_Almoina'):
    for node, mat, t, n, tone, uv in read(path(name)):
        choir = node == 'Jardin_Escolania'
        lone = []
        for p, k in zip(split(t), range(10 ** 6)):
            lo, hi = p.reshape(-1, 3).min(0), p.reshape(-1, 3).max(0)
            tall, size = hi[1] - lo[1], hi - lo
            if mat == 'hierro' and len(p) == 188:
                lamps.append(p)
                guard([disc(p, .16)], lo[1], hi[1] + 1, 'fence')
            if mat in ('hierro', 'Opalina', 'Reja') and hi[1] < 6 and (len(p) in (188, 76, 80) or mat != 'hierro'):
                lone.append(k)
            if not choir:
                continue
            if mat == 'tierra':
                guard(outline(p), 0, max(.02, hi[1]), 'step', True)
            elif mat == 'piedra' and len(p) == 12 and lo[1] < .005 and hi[1] < .2:
                guard([box(p)], 0, hi[1], 'step', True)
                # Encima de cada bordillo, la verja, que es más fina.
                r = np.array(box(p))
                e = r[1] - r[0], r[2] - r[1]
                long, wide = (e[0], e[1]) if np.hypot(*e[0]) > np.hypot(*e[1]) else (e[1], e[0])
                mid, w = r.mean(0), wide / np.hypot(*wide) * .03
                guard([[mid - long / 2 - w, mid + long / 2 - w, mid + long / 2 + w, mid - long / 2 + w]], hi[1], .81, 'bars')
            elif mat == 'crema':
                guard([box(p)], 0, hi[1], 'crate', True)
            elif mat == 'piedra' and len(p) == 12 and .3 < lo[1] < .4 and size[[0, 2]].min() > .4:
                guard([box(p)], 0, hi[1], 'crate', True)
            elif mat == 'sillar' and len(p) == 140:
                guard([ring(p.reshape(-1, 3)[:, [0, 2]])], 0, hi[1], 'stone')
            elif mat == 'piedra' and len(p) == 124:
                guard([disc(p)], 0, hi[1], 'stone', True)
        label = pieces(t)
        on = np.ones(len(t), bool) if choir else np.isin(label, lone)
        if on.any():
            still('choir' if choir else 'lamps', mat, t[on], n[on], tone, uv[on])

# La calle del Micalet: su pavimento, las farolas y los bolardos, y los alcorques de la plaza de la Reina.
for node, mat, t, n, tone, uv in read(path('21_Carrer_del_Micalet')):
    if node == 'Enlosado_Micalet':
        up = n[:, :, 1].mean(1) > .9
        still('street', mat, t[up], n[up], tone, uv[up])
        if mat == 'losas':
            street = [p[:, [0, 2]].round(2).tolist() for p in t[up]]
        continue
    still('lights', mat, t, n, tone, uv)
    for p in split(t):
        lo, hi = p.reshape(-1, 3).min(0), p.reshape(-1, 3).max(0)
        if lo[1] < 1.8 and hi[1] > .4:
            guard([disc(p)], 0 if lo[1] < .3 else lo[1], hi[1], 'fence')
for node, mat, t, n, tone, uv in read(path('24_Acceso_Reina')):
    if mat == 'tierra':
        still('pits', mat, t, n, tone, uv)
# El seto que separa las capillas de la catedral de la calle: el modelo no lo trae, y va como estaba.
for k in range(19):
    spots.append(dict(model='Seto', at=[round(-7.04 - 1.2322 * k, 3), 0, round(45.08 + 1.6724 * k, 3)] if k < 18 else [-6.18, 0, 44.36], yaw=2.21 if k < 18 else 3.08, size=[.99 if k < 18 else .5, 1, 1]))

# Los surtidores de los lados de la fuente.
for node, mat, t, n, tone, uv in read(path('14_Fuente_Turia')):
    if node == 'Surtidores':
        still('jets', mat, t, n, tone, uv)

meshes = {f'{z}_{k}': tuple(np.concatenate(a) for a in zip(*v)) for z, d in stills.items() for k, v in d.items()} | {f'{m}__{k}': tuple(np.concatenate(a) for a in zip(*v)) for m, d in models.items() for k, v in d.items()}
write(OUT, meshes, True)
with open(os.path.join(SRC, 'yard.json'), 'w') as f:
    json.dump(dict(spots=spots, guards=guards, sand=sand, road=road, street=street), f)
weigh = {}
for m, v in meshes.items():
    k = '__'.join(m.split('__')[:2]) if '__' in m else m.split('_')[0]
    weigh[k] = weigh.get(k, 0) + len(v[0]) // 3
print(', '.join(f'{k} {v}' for k, v in weigh.items()))
print(f'{len(spots)} copias, {len(guards)} choques, {len(lamps)} farolas de un brazo, {os.path.getsize(OUT) / 1e6:.1f} MB')
