"""Hace la ametralladora y la escopeta, de diseño propio, la AK-47 y los brazos del soldado que las sujetan.
blender -b --factory-startup -P scripts/blender/guns.py -- assets/source assets/source/soldier/soldier.glb assets/guns.glb
Antes hay que pasar soldier.py. Se modela como la pistola: cañón hacia +y y el origen en la empuñadura."""
import os
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
from shop import SIDE, black, box, bright, count, cut, dress, final, grain, handle, join, pick, polymer, rod, scene, sheet, sheets, shine, slab, sleeves, steel, unwrap, white, wood

SRC, SOLDIER, OUT = sys.argv[sys.argv.index('--') + 1:]
ARMS = 16500
# La misma empuñadura y la misma palma que con la pistola: el arma queda en el mismo sitio de la muñeca.
HOLD = Vector((-.012, .060, .051))


def ring(name, y0, y1, r, z, skin, sides=24, soft=.0006):
    return rod(name, (0, y0, z), (0, y1, z), r, skin, sides, soft)


def oval(half, low, high, bevel):
    """Contorno de frente, en (x, z), con las cuatro esquinas matadas."""
    return [(-half + bevel, low), (half - bevel, low), (half, low + bevel), (half, high - bevel), (half - bevel, high), (-half + bevel, high), (-half, high - bevel), (-half, low + bevel)]


def bar(name, outline, y0, y1, skin, soft=.0006):
    """Contorno de frente alargado de `y0` a `y1`."""
    o = slab(name, [(x, z) for x, z in outline], (y1 - y0) / 2, skin, soft, 0)
    # `slab` alarga a lo ancho: un cuarto de vuelta lo pone a lo largo.
    o.data.transform(Matrix(((0, 1, 0, 0), (1, 0, 0, (y0 + y1) / 2), (0, 0, 1, 0), (0, 0, 0, 1))))
    o.data.flip_normals()
    return o


# --- Ametralladora: cajón de chapa, funda ranurada, cargador recto y culata de dos varillas.
BORE = .036
upper = bar('upper', oval(.018, .020, .056, .006), -.100, .200, steel, .0008)
cut(upper, box('t', .008, .03, .066, .112, .030, .047, black, 0), box('t', .012, .03, .118, .176, .0385, .0425, black, 0),
    *[box('t', s * .0185 - .0012, s * .0185 + .0012, y, y + .016, .026, .0285, black, 0) for s in (-1, 1) for y in (-.085, -.060, -.035)])
lower = slab('lower', [(-.100, .021), (-.100, .006), (-.092, -.002), (-.030, -.0065), (.084, -.0065), (.090, -.020), (.130, -.020), (.134, -.004), (.200, .004), (.200, .021)], .0165, polymer, .0012)
shroud = bar('shroud', oval(.0205, .004, .052, .009), .190, .330, polymer, .0012)
cut(shroud, *[box('t', -.03, .03, y, y + .010, .030, .040, black, 0) for y in (.203, .223, .243, .263, .283, .303)],
    *[box('t', -.03, .03, y, y + .003, .0, .0062, black, 0) for y in (.215, .232, .249, .266, .283, .300)])
muzzle = ring('muzzle', .378, .402, .0118, BORE, steel, 24, .0009)
cut(muzzle, ring('t', .385, .42, .0062, BORE, black, 20, 0), *[box('t', -.02, .02, y, y + .003, BORE + .004, BORE + .02, black, 0) for y in (.384, .391)])
mag = slab('mag', [(.0975, -.010), (.1225, -.010), (.1245, -.080), (.1300, -.172), (.1050, -.174), (.0995, -.080)], .0125, steel, .0012)
cut(mag, *[slab('t', [(.1045 + k * .008, -.034), (.1065 + k * .008, -.034), (.1130 + k * .008, -.160), (.1110 + k * .008, -.160)], .0006, black, 0, x) for k in range(2) for x in (-.0125, .0125)])
hold, trigger = handle()
smg = [upper, lower, *hold, shroud, mag, muzzle,
       ring('barrel', .180, .390, .0085, BORE, steel, 24, .0004), ring('collar', .328, .337, .0145, BORE, steel, 24, .0008),
       slab('foot', [(.1030, -.171), (.1325, -.169), (.1325, -.176), (.1025, -.178)], .0142, polymer, .0012),
       box('bolt', -.013, .0135, .064, .114, .028, .0475, bright, .0005),
       box('slot', -.013, .0150, .116, .178, .037, .044, black, 0),
       # Culata: dos varillas, travesaño y cantonera.
       rod('wire', (-.0135, -.095, .041), (-.0135, -.284, .034), .0036, steel, 14), rod('wire', (.0135, -.095, .041), (.0135, -.284, .034), .0036, steel, 14),
       box('hinge', -.0185, .0185, -.110, -.092, .010, .052, steel, .0012), box('cross', -.0155, .0155, -.205, -.198, .0345, .0415, steel, .0010),
       slab('butt', [(-.281, .044), (-.290, .046), (-.290, -.052), (-.284, -.054), (-.279, -.040), (-.278, .030)], .0170, polymer, .0020),
       # Miras: alza con orejas y punto dentro de otras dos.
       box('rail', -.0090, .0090, -.080, .185, .0555, .0590, steel, .0006),
       *[box('ear', x - .0014, x + .0014, -.074, -.058, .0585, .0735, steel, .0007) for x in (-.0085, .0085)], box('notch', -.0075, .0075, -.068, -.064, .0585, .0665, steel, .0004),
       box('base', -.0085, .0085, .300, .322, .0510, .0560, steel, .0007), *[box('ear', x - .0013, x + .0013, .304, .318, .0555, .0725, steel, .0006) for x in (-.0082, .0082)], rod('post', (0, .311, .055), (0, .311, .0670), .0013, steel, 12, .0002),
       rod('dot', (0, .3094, .0655), (0, .3102, .0655), .0011, white, 12, 0),
       box('paddle', .0160, .0185, -.004, .016, .006, .0095, steel, .0006), rod('pin', (-.0170, .072, .006), (.0170, .072, .006), .0024, bright, 14, .0003), rod('pin', (-.0170, -.060, .010), (.0170, -.060, .010), .0024, bright, 14, .0003),
       box('catch', -.0070, .0070, .1310, .1375, -.024, -.006, steel, .0008)]
bolt = [rod('stem', (.013, .168, .0405), (.0265, .168, .0405), .0032, steel, 14, .0003), rod('knob', (.0245, .168, .0405), (.0400, .168, .0405), .0058, grain, 18, .0012)]

# --- Escopeta: caja de acero, cañón largo con el tubo debajo, corredera estriada y culata maciza.
BARREL, TUBE = .0425, .0165
case = slab('case', [(-.100, .0540), (-.092, .0575), (.128, .0575), (.140, .0555), (.140, -.0010), (.130, -.0070), (-.030, -.0070), (-.088, .0010), (-.100, .0080)], .020, steel, .0022)
cut(case, box('t', .010, .03, .040, .102, .032, .050, black, 0), box('t', -.0115, .0115, .086, .136, -.02, .001, black, 0))
pump = bar('pump', oval(.0225, -.0075, .0350, .0105), .225, .375, polymer, .0016)
cut(pump, ring('t', .2, .4, .0138, TUBE, black, 24, 0), ring('t', .2, .4, .0128, BARREL, black, 24, 0),
    *[box('t', x - .0016, x + .0016, y, y + .0062, -.02, .0300, black, 0) for x in (-.0225, .0225) for y in (.2405 + k * .0160 for k in range(8))])
pipe = ring('pipe', .130, .600, .0115, BARREL, steel, 28, .0006)
cut(pipe, ring('t', .55, .65, .0092, BARREL, black, 28, 0))
stock = slab('stock', [(-.092, .0520), (-.092, .0030), (-.135, -.0060), (-.200, -.0260), (-.322, -.0640), (-.326, .0330), (-.200, .0420), (-.135, .0470)], .0175, polymer, .0060)
hold2, trigger2 = handle()
shotgun = [case, *hold2, stock, pipe,
           slab('pad', [(-.320, .0340), (-.340, .0320), (-.338, -.0660), (-.318, -.0655)], .0172, grain, .0040),
           ring('tube', .130, .530, .0125, TUBE, steel, 28, .0005), ring('cap', .526, .544, .0142, TUBE, steel, 28, .0014),
           bar('clamp', oval(.0065, .0165, .0425, .002), .505, .521, steel, .0008), ring('band', .505, .521, .0145, BARREL, steel, 28, .0008), ring('band', .505, .521, .0152, TUBE, steel, 28, .0008),
           ring('collar', .136, .150, .0160, BARREL, steel, 28, .0010),
           box('bolt', -.012, .0165, .038, .104, .0305, .0505, bright, .0005), box('lifter', -.0110, .0110, .088, .134, -.0052, -.0035, bright, .0004),
           box('rib', -.0032, .0032, -.080, .136, .0568, .0592, steel, .0005),
           rod('bead', (0, .588, .0530), (0, .588, .0575), .0014, bright, 12, .0002), rod('dot', (0, .588, .0583), (0, .5895, .0583), .0022, white, 14, .0004),
           rod('pin', (-.0206, .060, .004), (.0206, .060, .004), .0026, bright, 14, .0003), rod('pin', (-.0206, -.046, .006), (.0206, -.046, .006), .0026, bright, 14, .0003), rod('safety', (-.0215, .0790, .001), (.0215, .0790, .001), .0030, bright, 14, .0005)]

# --- AK-47: cajón de chapa con tapa redonda, cargador curvo, madera en culata y guardamanos, tubo de gases encima del cañón y punto de mira alto.
GAS = .0600


def curve(y, z, turn, n=9):
    """Los dos cantos del cargador: baja `turn` metros echándose hacia delante, cada vez más."""
    t = [k / n for k in range(n + 1)]
    back = [(y + .062 * k ** 1.7, z - turn * k) for k in t]
    front = [(y + .049 + .058 * k ** 1.7, z - turn * k + .020 * k) for k in t]
    return back + front[::-1]


frame = slab('frame', [(-.104, .0400), (-.104, .0040), (-.094, -.0040), (-.030, -.0068), (.086, -.0068), (.090, -.0100), (.146, -.0100), (.180, .0040), (.180, .0400)], .0165, steel, .0014)
cut(frame, box('t', .012, .03, .066, .124, .0290, .0410, black, 0))
lid = bar('lid', [(-.0160, .0385), (.0160, .0385), (.0160, .0500), (.0125, .0590), (.0060, .0635), (-.0060, .0635), (-.0125, .0590), (-.0160, .0500)], -.100, .150, steel, .0010)
cut(lid, box('t', .010, .03, .062, .126, .0370, .0500, black, 0))
guard = bar('guard', oval(.0225, -.0020, .0400, .0100), .184, .338, wood, .0030)
cut(guard, *[box('t', s * .0225 - .0016, s * .0225 + .0016, .204, .322, .0170, .0215, black, 0) for s in (-1, 1)])
upper3 = bar('upper3', oval(.0165, .0470, .0745, .0085), .200, .326, wood, .0024)
rifle = ring('rifle', .170, .560, .0083, BORE, steel, 28, .0005)
brake = ring('brake', .552, .588, .0112, BORE, steel, 28, .0010)
cut(brake, ring('t', .570, .60, .0062, BORE, black, 20, 0), slab('t', [(.572, .0380), (.60, .0380), (.60, .06), (.584, .06)], .03, black, 0))
clip = slab('clip', curve(.094, -.004, .182), .0118, steel, .0016)
cut(clip, *[slab('t', [(y + .0115 + k, z) for y, z in curve(.094, -.030, .135)[:10]] + [(y + .0145 + k, z) for y, z in curve(.094, -.030, .135)[:10]][::-1], .0006, black, 0, x) for k in (0, .0130) for x in (-.0118, .0118)])
butt = slab('butt', [(-.098, .0390), (-.098, -.0010), (-.130, -.0070), (-.205, -.0310), (-.330, -.0720), (-.338, .0250), (-.205, .0330), (-.135, .0400)], .0185, wood, .0065)
hold3, trigger3 = handle()
# La empuñadura es la de todas, forrada de madera.
for o in hold3[2:4]:
    o.data.materials[0] = wood
ak = [frame, lid, *hold3, guard, upper3, rifle, brake, clip, butt,
      slab('plate', [(-.329, -.0735), (-.336, -.0740), (-.3440, .0255), (-.337, .0265)], .0180, steel, .0014),
      box('tang', -.0150, .0150, -.112, -.092, .0050, .0420, steel, .0012),
      box('ferrule', -.0215, .0215, .176, .187, -.0010, .0420, steel, .0014), box('cap', -.0205, .0205, .336, .350, .0010, .0430, steel, .0014),
      ring('gas', .185, .404, .0088, GAS, steel, 24, .0005), slab('block', [(.386, .0260), (.410, .0260), (.410, .0560), (.404, .0700), (.386, .0700)], .0100, steel, .0012),
      ring('sleeve', .383, .412, .0125, BORE, steel, 24, .0008), rod('clean', (0, .345, .0220), (0, .545, .0220), .0026, steel, 12, .0003),
      # Miras: alza sobre el cajón y punto alto entre dos orejas.
      box('leaf', -.0135, .0135, .150, .200, .0400, .0660, steel, .0016), slab('ramp', [(.128, .0700), (.194, .0655), (.194, .0690), (.128, .0735)], .0065, steel, .0005),
      *[box('tooth', x - .0022, x + .0022, .128, .132, .0725, .0785, steel, .0003) for x in (-.0045, .0045)],
      ring('band', .494, .524, .0128, BORE, steel, 24, .0008), slab('tower', [(.496, .0420), (.522, .0420), (.516, .0700), (.502, .0700)], .0062, steel, .0008),
      *[slab('ear', [(.500, .0680), (.518, .0680), (.516, .0850), (.502, .0850)], .0012, steel, .0004, x) for x in (-.0075, .0075)], box('shelf', -.0087, .0087, .500, .518, .0670, .0700, steel, .0004),
      rod('post', (0, .509, .0690), (0, .509, .0790), .0012, steel, 12, .0002), rod('dot', (0, .5074, .0776), (0, .5082, .0776), .0010, white, 12, 0),
      # Palanca del seguro, remaches y retén del cargador.
      slab('lever', [(-.036, .0080), (-.030, .0040), (.052, .0205), (.060, .0270), (.052, .0285), (-.030, .0130)], .0010, steel, .0004, .0178), rod('pivot', (.0160, -.032, .0085), (.0200, -.032, .0085), .0050, steel, 16, .0005),
      *[rod('rivet', (-.0175, y, z), (.0175, y, z), .0026, steel, 12, .0005) for y, z in ((-.084, .0110), (-.084, .0290), (.154, .0040), (.166, .0270), (.072, .0010))],
      box('catch', -.0060, .0060, .080, .0885, -.0300, -.0080, steel, .0008), box('slot', -.0100, .0140, .064, .125, .0300, .0480, black, 0)]
# Lo que se mueve: el portacierres y su palanca.
slider = [box('slider', .0080, .0158, .078, .124, .0310, .0475, bright, .0006), rod('stem', (.0140, .116, .0420), (.0330, .116, .0420), .0036, bright, 14, .0004), rod('knob', (.0300, .116, .0420), (.0420, .119, .0450), .0052, steel, 16, .0014)]

GUNS = [('Smg', smg, 'Bolt', bolt, trigger, (0, .404, BORE), (.020, .090, .040)), ('Shotgun', shotgun, 'Pump', [pump], trigger2, (0, .602, BARREL), (.022, .072, .042)), ('Ak', ak, 'Bolt', slider, trigger3, (0, .590, BORE), (.020, .094, .041))]
sets = []
for name, still, part, moving, pull, mouth, port in GUNS:
    body, move, pull = join(name, still), join(name + part, moving), join(name + 'Trigger', [pull])
    move.parent = pull.parent = body
    for tag, at in (('Muzzle', mouth), ('Eject', port), ('Grip', -HOLD)):
        e = bpy.data.objects.new(name + tag, None)
        e.location = at
        scene.collection.objects.link(e)
        e.parent = body
    sets.append((name, [body, move, pull]))

# La mano izquierda, con la palma hacia arriba bajo el guardamanos. Direcciones vistas desde el arma: x a la derecha, y adelante.
FINGERS, PALM = Vector((.70, .70, .10)), Vector((-.12, 0, 1))
FOREARM, INNER = Vector((.42, .82, .34)), Vector((.45, 0, .9))
# Centro de lo que abarca el puño: el del guardamanos.
FIST = Vector((0, .262, .019))


def cup(rig):
    """Gira el antebrazo y la mano izquierdos. En reposo los dos están estirados y con la palma hacia -y."""
    world, turn = rig.matrix_world, Matrix.Rotation(np.pi, 3, 'Z')
    rest = {n: world @ rig.data.bones[n].matrix_local for n in ('LeftForeArm', 'LeftHand')}

    def basis(along, inner):
        x = along.normalized()
        y = (inner - x * inner.dot(x)).normalized()
        return Matrix((x, y, x.cross(y))).transposed()

    flat = basis(rest['LeftHand'].translation - rest['LeftForeArm'].translation, Vector((0, -1, 0)))
    for n, along, inner in (('LeftForeArm', FOREARM, INNER), ('LeftHand', FINGERS, PALM)):
        now = world @ rig.pose.bones[n].matrix
        spin = basis(turn @ along, turn @ inner) @ flat.inverted() @ rest[n].to_quaternion().to_matrix()
        rig.pose.bones[n].matrix = world.inverted() @ Matrix.LocRotScale(now.translation, spin, now.to_scale())
        bpy.context.view_layer.update()
    at = lambda n: (world @ rig.pose.bones[n].matrix).translation
    left.append(turn @ (at('LeftHand') - at('RightHand')) - HOLD)


def side(arms, name):
    """Los vértices de un brazo."""
    own = {g.index for g in arms.vertex_groups if g.name.startswith(name)}
    return [v.index for v in arms.data.vertices if v.groups and max(v.groups, key=lambda g: g.weight).group in own]


left = []
arms = sleeves('Arms', SRC, SOLDIER, 'Long_Aim_Neutral', HOLD, cup)
# El brazo izquierdo va suelto: se lleva entero hasta que el puño abarca el guardamanos.
d = FINGERS.normalized()
up = (PALM - d * PALM.dot(d)).normalized()
move = FIST - (left[0] + d * .092 + up * .030)
for k in side(arms, 'Left'):
    arms.data.vertices[k].co += move

# Texturas: una hoja por arma. El relieve va antes que nada, porque `shine` cambia los materiales.
for name, parts in sets:
    for o in parts:
        for layer in list(o.data.uv_layers):
            o.data.uv_layers.remove(layer)
    unwrap(parts, .004)
paper = {name: [sheet(name + '_normal', parts, 'NORMAL', SIDE, False, 8)] for name, parts in sets}
for socket, colour in (('colour', True), ('orm', False)):
    for m in sheets:
        shine(m, socket)
    for name, parts in sets:
        paper[name].append(sheet(f'{name}_{socket}', parts, 'EMIT', SIDE, colour, 24))
for name, parts in sets:
    normal, colour, orm = paper[name]
    final(name, colour, orm, normal, parts)
dress(arms, ARMS)

# Cada brazo, una malla: el izquierdo se mueve con la corredera.
other = arms.copy()
other.data = arms.data.copy()
scene.collection.objects.link(other)
for o, keep in ((arms, 'Right'), (other, 'Left')):
    drop = set(range(len(o.data.vertices))) - set(side(o, keep))
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[k] for k in drop], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    o.vertex_groups.clear()
    o.name = o.data.name = 'Long' + keep

every = [o for _, parts in sets for o in (parts[0], *parts[0].children)] + [arms, other]
pick(*every)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=False, export_skins=False, export_image_format='JPEG', export_image_quality=90)
print('LISTO', {o.name: count(o) for o in every if o.type == 'MESH'})
