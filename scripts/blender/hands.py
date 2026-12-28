"""Hace lo que se ve en primera persona: la pistola, de diseño propio, y los brazos del soldado agarrándola.
blender -b --factory-startup -P scripts/blender/hands.py -- assets/source assets/source/soldier/soldier.glb assets/hands.glb
Antes hay que pasar soldier.py, que deja la malla sin aligerar. Se modela con el cañón hacia +y, que en el juego es hacia delante."""
import os
import sys
import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from shop import SIDE, black, box, bright, count, cut, dress, final, handle, join, new, pick, polymer, rod, scene, sheet, sheets, shine, slab, sleeves, steel, unwrap, white

SRC, SOLDIER, OUT = sys.argv[sys.argv.index('--') + 1:]
ARMS = 16500
# Dónde queda la pistola respecto a la muñeca derecha, con el soldado apuntando.
HOLD = Vector((-.012, .060, .051))

# Corredera: perfil con los hombros rebajados, estrías inclinadas y ventana de expulsión.
top = [(-.0128, .0125), (.0128, .0125), (.0128, .0335), (.0088, .0405), (-.0088, .0405), (-.0128, .0335)]
bm = bmesh.new()
a = [bm.verts.new((x, -.030, z)) for x, z in top]
b = [bm.verts.new((x, .152, z)) for x, z in top]
bm.faces.new(a)
bm.faces.new(b[::-1])
for k in range(6):
    n = (k + 1) % 6
    bm.faces.new((a[n], a[k], b[k], b[n]))
slide = new('Slide', bm, steel, .0007)
tools = [rod('t', (0, .10, .0262), (0, .2, .0262), .0079, black, 28, 0), box('t', .002, .03, .052, .088, .0245, .06, black, 0), box('t', -.03, .03, .1515, .16, .0, .0165, black, 0)]
for x in (-.0137, .0137):
    for k in range(8):
        y = -.0235 + k * .0042
        tools.append(slab('t', [(y, .008), (y + .0019, .008), (y + .0079, .045), (y + .006, .045)], .0017, black, 0, x))
    for k in range(5):
        y = .119 + k * .0042
        tools.append(slab('t', [(y, .0185), (y + .0019, .0185), (y + .0054, .045), (y + .0035, .045)], .0017, black, 0, x))
cut(slide, *tools)
moving = [
    slide,
    slab('front', [(.138, .0402), (.147, .0402), (.147, .0452), (.1405, .0452)], .0017, steel, .0003),
    slab('rear', [(-.026, .0402), (-.013, .0402), (-.017, .0462), (-.026, .0462)], .0085, steel, .0004),
    rod('extractor', (.0116, .09, .029), (.0116, .106, .029), .0022, bright, 10, 0),
]
cut(moving[2], box('t', -.0021, .0021, -.05, 0, .0428, .06, black, 0))
for x, y, z in ((-.0052, -.0262, .0445), (.0052, -.0262, .0445), (0, .1382, .0436)):
    moving.append(rod('dot', (x, y - .0002, z), (x, y + .0006, z), .00125, white, 12, 0))

barrel = rod('barrel', (0, .02, .0262), (0, .157, .0262), .0073, bright, 28, .0005)
cut(barrel, rod('t', (0, .13, .0262), (0, .2, .0262), .0046, black, 24, 0))
# Armazón, guardamonte y empuñadura en una pieza.
frame = slab('frame', [(-.034, .0045), (-.028, .0125), (.143, .0125), (.143, -.001), (.139, -.0045), (.084, -.0045), (.030, -.0065), (-.022, -.0065)], .0118, polymer, .0012)
cut(frame, *[box('t', -.03, .03, y, y + .0045, -.01, -.0012, black, 0) for y in (.103, .114, .125)])
hold, trigger = handle()
still = [frame, *hold, barrel,
         box('stop', -.0146, -.0118, .012, .044, .0046, .0092, steel, .0006), box('lock', -.0132, .0132, .074, .081, .0022, .0068, steel, .0005),
         rod('release', (-.0162, .0225, -.017), (-.012, .0225, -.017), .0042, polymer, 16, .0008),
         rod('pin1', (-.0123, .0635, .0045), (.0123, .0635, .0045), .0018, bright, 12, .0002), rod('pin2', (-.0123, -.008, .0035), (.0123, -.008, .0035), .0016, bright, 12, .0002),
         box('inside', -.0095, .0095, -.026, .12, .0118, .0185, black, 0), box('chamber', -.0088, .0098, .05, .09, .0195, .0332, bright, .0005)]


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

for name, at in (('Muzzle', (0, .160, .0262)), ('Eject', (.013, .070, .034)), ('Grip', -HOLD)):
    e = bpy.data.objects.new(name, None)
    e.location = at
    scene.collection.objects.link(e)
    e.parent = gun
slide.parent = trigger.parent = gun
pick(gun, *gun.children, arms)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=False, export_skins=False, export_image_format='JPEG', export_image_quality=90)
print('LISTO', {o.name: count(o) for o in (gun, slide, trigger, arms)})
