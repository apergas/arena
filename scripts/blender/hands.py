"""Hace lo que se ve en primera persona: la Desert Eagle, de modelado propio, y los brazos del soldado agarrándola.
blender -b --factory-startup -P scripts/blender/hands.py -- assets/source assets/source/soldier/soldier.glb assets/hands.glb
Antes hay que pasar soldier.py, que deja la malla sin aligerar. Se modela con el cañón hacia +y, que en el juego es hacia delante."""
import os
import sys
import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from shop import SIDE, black, box, bright, chrome, count, cut, dress, final, handle, join, new, pick, polymer, rod, scene, sheet, sheets, shine, slab, sleeves, steel, unwrap, white

SRC, SOLDIER, OUT = sys.argv[sys.argv.index('--') + 1:]
ARMS = 16500
# Dónde queda la pistola respecto a la muñeca derecha, con el soldado apuntando.
HOLD = Vector((-.012, .060, .051))

# Desert Eagle: el cañón es fijo y va arriba, con su raíl; la corredera es el bloque de atrás y dos costados que llegan casi a la boca.
AXIS = .0345


def prism(name, outline, y0, y1, skin, soft=.0008):
    """Contorno de frente, en (x, z), alargado de `y0` a `y1`."""
    bm = bmesh.new()
    a, b = ([bm.verts.new((x, y, z)) for x, z in outline] for y in (y0, y1))
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for k in range(len(outline)):
        n = (k + 1) % len(outline)
        bm.faces.new((a[n], a[k], b[k], b[n]))
    return new(name, bm, skin, soft)


slide = prism('Slide', [(-.0158, .0110), (.0158, .0110), (.0158, .0320), (.0098, .0480), (-.0098, .0480), (-.0158, .0320)], -.046, .052, chrome, .0010)
cut(slide, box('t', .0, .03, .030, .06, .0300, .06, black, 0), *[slab('t', [(y, .0135), (y + .0018, .0135), (y + .0068, .046), (y + .0050, .046)], .0022, black, 0, x) for x in (-.0165, .0165) for y in (-.0420 + k * .0044 for k in range(9))])
sides = [slab('side', [(.050, .0110), (.050, .0290), (.196, .0290), (.198, .0260), (.190, .0110)], .0030, chrome, .0008, x) for x in (-.0128, .0128)]
moving = [
    slide, *sides,
    slab('rear', [(-.044, .0475), (-.028, .0475), (-.031, .0545), (-.044, .0545)], .0092, steel, .0005),
    # Seguro: disco y palanca.
    *[rod('safety', (s * .0150, -.016, .0290), (s * .0182, -.016, .0290), .0062, bright, 20, .0006) for s in (-1, 1)],
    *[slab('lever', [(-.017, .0320), (-.013, .0270), (.004, .0225), (.006, .0260)], .0011, bright, .0004, s * .0178) for s in (-1, 1)],
]
cut(moving[3], box('t', -.0021, .0021, -.06, 0, .0508, .06, black, 0))
for x, y, z in ((-.0054, -.0442, .0526), (.0054, -.0442, .0526)):
    moving.append(rod('dot', (x, y - .0002, z), (x, y + .0006, z), .00125, white, 12, 0))

barrel = prism('barrel', [(-.0096, .0220), (.0096, .0220), (.0150, .0300), (.0150, .0350), (.0088, .0475), (-.0088, .0475), (-.0150, .0350), (-.0150, .0300)], .054, .208, chrome, .0010)
# El morro cae hacia atrás por abajo, en cuña.
cut(barrel, slab('t', [(.2085, .06), (.2085, .0400), (.1980, .0150), (.23, .0150), (.23, .06)], .03, black, 0), rod('t', (0, .17, AXIS), (0, .23, AXIS), .0064, black, 28, 0),
    *[box('t', -.03, .03, y, y + .0030, .0462, .06, black, 0) for y in (.070 + k * .0085 for k in range(13))])
# Armazón, guardamonte y empuñadura en una pieza.
frame = slab('frame', [(-.052, .0060), (-.046, .0125), (.189, .0125), (.182, -.0010), (.172, -.0050), (.084, -.0050), (.030, -.0065), (-.022, -.0065), (-.040, -.0040)], .0140, chrome, .0014)
hold, trigger = handle()
for o in (hold[0], hold[4], trigger):
    o.data.materials[0] = chrome
still = [frame, *hold, barrel,
         rod('bore', (0, .06, AXIS), (0, .200, AXIS), .0062, black, 20, 0), box('core', -.0098, .0098, .040, .184, .0118, .0240, steel, .0005),
         slab('front', [(.186, .0465), (.202, .0465), (.202, .0530), (.194, .0530)], .0018, steel, .0003), rod('dot', (0, .1905, .0512), (0, .1930, .0512), .00125, white, 12, 0),
         # Martillo, cola sobre la mano, retenes y pasadores.
         slab('hammer', [(-.040, .0060), (-.052, .0080), (-.055, .0220), (-.063, .0400), (-.058, .0440), (-.049, .0330), (-.0465, .0200)], .0042, chrome, .0008), slab('tail', [(-.034, .0040), (-.050, .0085), (-.068, .0065), (-.067, .0035), (-.052, -.0010), (-.034, -.0070)], .0100, chrome, .0018),
         box('stop', -.0166, -.0138, .004, .044, .0050, .0096, bright, .0007), rod('release', (-.0168, .0225, -.017), (-.012, .0225, -.017), .0046, chrome, 18, .0008),
         *[rod('pin', (-.0147, y, z), (.0147, y, z), r, bright, 16, .0003) for y, z, r in ((.0635, .0030, .0026), (.082, .0040, .0034), (-.008, .0030, .0020))],
         box('inside', -.0100, .0100, -.040, .048, .0118, .0200, black, 0), box('chamber', -.0090, .0120, .028, .056, .0240, .0420, bright, .0005)]


slide, gun, trigger = join('Slide', moving), join('Gun', still), join('Trigger', [trigger])
pieces = [gun, slide, trigger]

arms = sleeves('Arms', SRC, SOLDIER, 'Pistol_Aim_Neutral', HOLD)

for o in pieces:
    for layer in list(o.data.uv_layers):
        o.data.uv_layers.remove(layer)
unwrap(pieces, .004)
normal = sheet('gun_normal', pieces, 'NORMAL', SIDE, False, 8)
for m in sheets:
    shine(m, 'colour')
colour = sheet('gun_colour', pieces, 'EMIT', SIDE, True, 24)
for m in sheets:
    shine(m, 'orm')
orm = sheet('gun_orm', pieces, 'EMIT', SIDE, False, 24)
final('gun', colour, orm, normal, pieces)

dress(arms, ARMS)
arms.vertex_groups.clear()

for name, at in (('Muzzle', (0, .210, AXIS)), ('Eject', (.016, .044, .040)), ('Grip', -HOLD)):
    e = bpy.data.objects.new(name, None)
    e.location = at
    scene.collection.objects.link(e)
    e.parent = gun
slide.parent = trigger.parent = gun
pick(gun, *gun.children, arms)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=False, export_skins=False, export_image_format='JPEG', export_image_quality=90)
print('LISTO', {o.name: count(o) for o in (gun, slide, trigger, arms)})
