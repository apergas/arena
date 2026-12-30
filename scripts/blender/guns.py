"""Hace la UMP, la SPAS-12, la AK-47 y los brazos del soldado que las sujetan.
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


# --- UMP: cajón alto de polímero, raíl encima, cargador recto inclinado, empuñadura delantera y culata plegable en triángulo.
BORE = .036
upper = bar('upper', oval(.0190, .0180, .0750, .0065), -.078, .336, polymer, .0014)
cut(upper, box('t', .010, .03, .062, .116, .0400, .0580, black, 0),
    *[box('t', s * .0190 - .0022, s * .0190 + .0022, y0, y1, .0560, .0615, black, 0) for s in (-1, 1) for y0, y1 in ((.268, .312), (.190, .240))],
    box('t', -.03, -.0170, .130, .165, .0440, .0500, black, 0))
seam = [box('seam', s * .0192 - .0010, s * .0192 + .0010, -.074, .330, .0375, .0395, polymer, .0004) for s in (-1, 1)]
lower = slab('lower', [(-.074, .0220), (-.070, .0060), (-.052, -.0020), (-.030, -.0068), (.092, -.0068), (.108, -.0040), (.120, .0220)], .0165, polymer, .0014)
well = slab('well', [(.112, .0240), (.1160, -.0260), (.1700, -.0200), (.1720, .0240)], .0170, polymer, .0016)
front = bar('front', oval(.0205, .0040, .0400, .0080), .176, .352, polymer, .0020)
mag = slab('mag', [(.1210, -.0100), (.1610, -.0100), (.1960, -.1660), (.1570, -.1720)], .0125, polymer, .0016)
cut(mag, *[slab('t', [(.1385, -.034), (.1425, -.034), (.1690, -.150), (.1650, -.150)], .0008, black, 0, x) for x in (-.0125, .0125)])
fore = [rod('fore', (0, .334, .004), (0, .334, -.074), .0122, polymer, 24, .0012), box('foot', -.0125, .0125, .318, .350, -.0060, .0060, polymer, .0012),
        *[rod('rib', (0, .334, z), (0, .334, z - .0040), .0134, grain, 24, .0008) for z in (-.030, -.038, -.046, -.054, -.062)], rod('end', (0, .334, -.072), (0, .334, -.080), .0136, polymer, 24, .0014)]
hider = ring('hider', .366, .408, .0112, BORE, steel, 28, .0009)
cut(hider, ring('t', .380, .43, .0068, BORE, black, 20, 0), *[box('t', -.02, .02, .380, .400, BORE - .0016, BORE + .0016, black, 0), box('t', -.0016, .0016, .380, .400, BORE - .02, BORE + .02, black, 0)])
rail = box('rail', -.0105, .0105, -.012, .196, .0740, .0850, polymer, .0008)
cut(rail, *[box('t', -.03, .03, y, y + .0046, .0800, .10, black, 0) for y in (-.006 + k * .0098 for k in range(20))])
stock = slab('stock', [(-.080, .0560), (-.110, .0500), (-.282, .0500), (-.290, .0460), (-.290, -.0380), (-.276, -.0400), (-.120, .0100), (-.080, .0200)], .0120, polymer, .0026)
cut(stock, slab('t', [(-.186, .0390), (-.268, .0390), (-.268, -.0230), (-.206, -.0040)], .03, black, 0), slab('t', [(-.142, .0370), (-.172, .0370), (-.172, .0160), (-.150, .0190)], .03, black, 0))
hold, trigger = handle()
smg = [upper, *seam, lower, well, front, *hold, mag, *fore, hider, rail, stock,
       ring('barrel', .180, .390, .0086, BORE, steel, 24, .0004), ring('nut', .350, .368, .0135, BORE, steel, 24, .0010),
       slab('foot', [(.1545, -.1700), (.1975, -.1630), (.1990, -.1710), (.1555, -.1790)], .0142, polymer, .0014),
       box('slot', -.0100, .0140, .060, .118, .0390, .0590, black, 0),
       box('hinge', -.0175, .0175, -.094, -.070, .0140, .0640, polymer, .0020), slab('pad', [(-.286, .0510), (-.2935, .0500), (-.2935, -.0400), (-.286, -.0410)], .0140, grain, .0020),
       # Miras: alza dentro de un bloque alto y punto dentro de un aro.
       slab('hump', [(.002, .0740), (-.004, .0930), (-.018, .0960), (-.040, .0900), (-.066, .0740)], .0125, polymer, .0016),
       *[box('ear', x - .0016, x + .0016, -.018, -.006, .0930, .1010, polymer, .0006) for x in (-.0062, .0062)],
       slab('tower', [(.284, .0740), (.332, .0740), (.324, .0860), (.306, .0880)], .0075, polymer, .0012),
       *[slab('post', [(.306, .0850), (.320, .0850), (.320, .0905), (.306, .0905)], .0011, steel, .0002)],
       rod('dot', (0, .3052, .0895), (0, .3062, .0895), .0010, white, 12, 0)]
hood = ring('hood', .304, .322, .0098, .0920, polymer, 28, .0008)
cut(hood, ring('t', .29, .34, .0072, .0920, black, 28, 0))
smg += [hood,
        # Selector, pasadores y retén del cargador.
        *[rod('axis', (s * .0160, -.022, .0080), (s * .0188, -.022, .0080), .0056, polymer, 18, .0006) for s in (-1, 1)],
        *[slab('paddle', [(-.024, .0065), (.004, .0040), (.006, .0070), (-.022, .0105)], .0009, bright, .0003, s * .0184) for s in (-1, 1)],
        *[rod('pin', (-.0200, y, z), (.0200, y, z), .0030, steel, 14, .0004) for y, z in ((.326, .0470), (.182, .0470), (.150, .0120), (-.060, .0230))],
        slab('catch', [(.1000, .0060), (.1130, .0060), (.1080, -.0300), (.1030, -.0290)], .0060, polymer, .0008)]
bolt = [box('bolt', .0040, .0172, .064, .114, .0410, .0570, bright, .0006)]

# --- SPAS-12: chapa ranurada sobre el cañón, corredera gruesa con estrías, boca moleteada y empuñadura sin culata.
BARREL, TUBE = .0425, .0165
case = slab('case', [(-.092, .0465), (.150, .0465), (.150, -.0010), (.130, -.0070), (-.030, -.0070), (-.086, .0010), (-.100, .0140), (-.100, .0420)], .0195, polymer, .0024)
cut(case, box('t', .010, .03, .040, .102, .032, .050, black, 0), box('t', -.0115, .0115, .086, .136, -.02, .001, black, 0))
roof = bar('roof', [(-.0185, .0440), (.0185, .0440), (.0185, .0530), (.0120, .0610), (-.0120, .0610), (-.0185, .0530)], -.086, .168, steel, .0014)
cut(roof, box('t', .010, .03, .040, .102, .030, .0510, black, 0))
sleeve = bar('sleeve', oval(.0215, .0040, .0560, .0080), .150, .204, steel, .0016)
cut(sleeve, *[box('t', s * .0215 - .0026, s * .0215 + .0026, y0, y1, z, z + .0052, black, 0) for s in (-1, 1) for z, y0, y1 in ((.0400, .158, .196), (.0290, .158, .176), (.0290, .182, .198), (.0150, .162, .196))])
shield = bar('shield', [(-.0175, .0440), (.0175, .0440), (.0170, .0560), (.0100, .0650), (-.0100, .0650), (-.0170, .0560)], .200, .432, steel, .0012)
cut(shield, *[box('t', -.03, .03, y, y + .0240, .0490, .0545, black, 0) for y in (.212 + k * .0360 for k in range(6))], *[box('t', -.0030, .0030, y, y + .0240, .055, .07, black, 0) for y in (.212 + k * .0360 for k in range(6))])
pump = bar('pump', oval(.0245, -.0095, .0400, .0115), .214, .384, polymer, .0024)
nose = slab('nose', [(.380, .0400), (.380, -.0095), (.404, -.0040), (.428, .0030), (.428, .0330), (.418, .0400)], .0200, polymer, .0034)
for o in (pump, nose):
    cut(o, ring('t', .2, .44, .0138, TUBE, black, 24, 0), ring('t', .2, .44, .0128, BARREL, black, 24, 0))
cut(pump, *[box('t', x - .0022, x + .0022, y, y + .0052, -.0060, .0360, black, 0) for x in (-.0245, .0245) for y in (.2280 + k * .0110 for k in range(13))],
    *[box('t', -.0150, .0150, y, y + .0052, -.02, -.0073, black, 0) for y in (.2280 + k * .0110 for k in range(13))])
pipe = ring('pipe', .130, .586, .0112, BARREL, steel, 28, .0006)
cut(pipe, ring('t', .55, .65, .0092, BARREL, black, 28, 0))
choke = ring('choke', .552, .590, .0146, BARREL, steel, 32, .0010)
cut(choke, ring('t', .54, .65, .0094, BARREL, black, 28, 0), *[box('t', -.02, .02, y, y + .0016, BARREL + .0132, BARREL + .03, black, 0) for y in (.558, .564, .570, .576, .582)])
hold2, trigger2 = handle()
shotgun = [case, roof, sleeve, shield, *hold2, pipe, choke,
           ring('tube', .130, .560, .0118, TUBE, steel, 28, .0010),
           # Tuercas moleteadas del tubo y abrazadera.
           *[ring('nut', y, y + .0080, r, TUBE, steel, 12, .0010) for y, r in ((.434, .0152), (.446, .0136), (.456, .0152))],
           bar('clamp', oval(.0065, .0165, .0425, .002), .436, .450, steel, .0008), ring('band', .432, .452, .0140, BARREL, steel, 28, .0008),
           # Donde se engancharía la culata: un lóbulo con su botón.
           rod('lobe', (-.0205, -.084, .0400), (.0205, -.084, .0400), .0195, polymer, 32, .0022), *[rod('button', (s * .0190, -.084, .0400), (s * .0265, -.084, .0400), .0065, steel, 20, .0012) for s in (-1, 1)],
           box('bolt', -.012, .0165, .038, .104, .0305, .0505, bright, .0005), box('lifter', -.0110, .0110, .088, .134, -.0052, -.0035, bright, .0004),
           slab('rear', [(.146, .0600), (.170, .0600), (.166, .0640), (.158, .0740), (.154, .0740), (.152, .0640)], .0060, steel, .0006),
           slab('blade', [(.520, .0520), (.546, .0520), (.542, .0740), (.534, .0740)], .0022, steel, .0005), box('foot', -.0055, .0055, .518, .548, .0510, .0550, steel, .0008),
           rod('dot', (0, .5335, .0715), (0, .5345, .0715), .0018, white, 14, .0003),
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

GUNS = [('Smg', smg, 'Bolt', bolt, trigger, (0, .410, BORE), (.022, .090, .048)), ('Shotgun', shotgun, 'Pump', [pump, nose], trigger2, (0, .592, BARREL), (.022, .072, .042)), ('Ak', ak, 'Bolt', slider, trigger3, (0, .590, BORE), (.020, .094, .041))]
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
