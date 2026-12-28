"""Prepara a los tres personajes: les quita el arma, los lleva al esqueleto del soldado y los aligera.
blender -b --factory-startup -P scripts/blender/squad.py -- assets/source assets/squad.glb
Antes hay que pasar soldier.py: de él salen el esqueleto y las animaciones."""
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SRC, OUT = sys.argv[sys.argv.index('--') + 1:]
TRIS = 26000


def run(name, first, last):
    return {f'{name}.{k:03d}' if k else name for k in range(first, last + 1)}


# Por cada uno: el arma, que se quita; las manos; y los tubos de brazos y piernas, de los que salen las articulaciones. `barrel` y `grip` son del arma.
CAST = {
    'Police': dict(file='Antiterrorista', barrel='Goma.039', grip='Goma.034',
                   gun=run('Acero', 5, 10) | run('Cordura', 84, 88) | run('Fosfatado', 13, 47) | run('Goma', 33, 50) | {'Óptica'},
                   right=run('Cordura', 90, 94) | run('Goma', 51, 55) | run('Guantes', 37, 39), left=run('Cordura', 96, 100) | run('Goma', 56, 61) | run('Guantes', 40, 42) | {'Acero.011', 'Bordado.004'},
                   legs=(('Ripstop.002', 'Ripstop.003'), ('Ripstop.009', 'Ripstop.010')), arms=(('Ripstop.016', 'Ripstop.020'), ('Ripstop.024', 'Ripstop.028')), chest=set(), cuffs={'Cordura.090', 'Goma.051', 'Cordura.096', 'Goma.056', 'Goma.057', 'Acero.011', 'Bordado.004'}),
    'Assault': dict(file='Asalto', barrel='Goma.034', grip='Goma.032',
                    gun=run('Acero', 5, 32) | run('Cordura', 54, 55) | run('Goma', 30, 45) | run('Pavonado', 15, 22) | run('Óptica', 1, 2) | {'Cerámica.017', 'Identificación.007'},
                    right=run('Cordura', 57, 60) | run('Goma', 46, 50) | run('Tejido elástico', 20, 22), left=run('Cordura', 62, 65) | run('Goma', 51, 55) | run('Tejido elástico', 23, 25),
                    legs=(('Uniforme.001', 'Uniforme.002'), ('Uniforme.005', 'Uniforme.006')), arms=(('Uniforme.025', 'Uniforme.027'), ('Uniforme.028', 'Uniforme.030')), chest={'Pavonado', 'Goma.013'}, cuffs={'Goma.046', 'Goma.051'}),
    'Rebel': dict(file='Irregular', barrel='Goma.011', grip='Nogal',
                  gun=run('Acero', 1, 5) | run('Fosfatado', 0, 12) | run('Goma', 11, 28) | run('Nogal', 0, 3),
                  right=run('Cordura', 23, 26) | run('Goma', 29, 33) | run('Guantes', 49, 51), left=run('Cordura', 27, 30) | run('Goma', 34, 39) | run('Guantes', 52, 54) | {'Acero.006', 'Bordado.004'},
                  legs=(('Denim.001', 'Denim.002'), ('Denim.009', 'Denim.010')), arms=(('Ripstop.003', 'Piel.002'), ('Ripstop.008', 'Piel.003')), chest=set(), cuffs={'Goma.029', 'Goma.034', 'Goma.035', 'Acero.006', 'Bordado.004'}),
}
# La empuñadura respecto a la muñeca derecha, con el soldado apuntando hacia -y: HOLD de guns.py, bajando hasta el centro de la mano.
GRIP = Vector((.012, -.045, .005))


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def ends(p):
    """Los dos extremos de un tubo."""
    m = p.mean(0)
    axis = np.linalg.svd(p - m, full_matrices=False)[2][0]
    t = (p - m) @ axis
    return p[t < np.quantile(t, .04)].mean(0), p[t > np.quantile(t, .96)].mean(0)


def basis(d, n):
    d = d / np.linalg.norm(d)
    n = n - d * (n @ d)
    n /= np.linalg.norm(n)
    return np.array([d, n, np.cross(d, n)]).T


def carry(a, b, n, a2, b2, n2):
    """Lleva el tramo de `a` a `b` al de `a2` a `b2`, estirándolo solo a lo largo. `n` fija el giro."""
    k = np.linalg.norm(b2 - a2) / np.linalg.norm(b - a)
    m = basis(b2 - a2, n2) @ np.diag([k, 1, 1]) @ basis(b - a, n).T
    out = np.eye(4)
    out[:3, :3], out[:3, 3] = m, a2 - m @ a
    return out


def shift(a, b):
    out = np.eye(4)
    out[:3, 3] = b - a
    return out


def past(p, a, joint, b, wide):
    """De 0 a 1 según se cruza una articulación, por el plano que la parte en dos."""
    d = (joint - a) / np.linalg.norm(joint - a) + (b - joint) / np.linalg.norm(b - joint)
    return smooth((p - joint) @ (d / np.linalg.norm(d)) / wide + .5)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=f'{SRC}/soldier/soldier.glb')
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in list(bpy.data.objects):
    if o != rig:
        bpy.data.objects.remove(o)
world = rig.matrix_world.copy()
rest = {b.name: np.array((world @ b.matrix_local).translation) for b in rig.data.bones}
frame = {b.name: world @ b.matrix_local for b in rig.data.bones}
for track in list(rig.animation_data.nla_tracks):
    track.mute = True


def posed(action, bone):
    """Dónde está un hueso en una postura."""
    rig.animation_data.action = bpy.data.actions[action]
    if rig.animation_data.action.slots:
        rig.animation_data.action_slot = rig.animation_data.action.slots[0]
    scene.frame_set(0)
    bpy.context.view_layer.update()
    return rig.matrix_world @ rig.pose.bones[bone].matrix


aim = posed('Long_Aim_Neutral', 'RightHand')
aim_left = posed('Long_Aim_Neutral', 'LeftHand')
rigid = lambda m: np.array(Matrix.LocRotScale(m.translation, m.to_quaternion(), None))
back = {'RightHand': rigid(frame['RightHand']) @ np.linalg.inv(rigid(aim)), 'LeftHand': rigid(frame['LeftHand']) @ np.linalg.inv(rigid(aim_left))}
rig.animation_data.action = None
for b in rig.pose.bones:
    b.rotation_mode = 'QUATERNION'
    b.matrix_basis = Matrix()
bpy.context.view_layer.update()

# Dónde queda el centro de cada puño, en reposo, en cada personaje.
fists = {'Right': [], 'Left': []}
NAMES = [b.name for b in rig.data.bones]
SPINE = [('Hips', .97), ('Spine02', 1.11), ('Spine01', 1.25), ('Spine', 1.389), ('neck', 1.506), ('Head', 1.578)]


def trunk(z):
    """Pesos de la espalda según la altura."""
    w = {}
    left = np.ones(len(z))
    for (name, _), (_, up) in zip(SPINE, SPINE[1:]):
        go = smooth((z - up) / .07 + .5)
        w[name] = left * (1 - go)
        left = left * go
    w['Head'] = left
    return w


def build(name, cast):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/squad/{cast["file"]}.glb')
    bpy.context.view_layer.update()
    parts = {o.name.removesuffix('~'): o for o in bpy.data.objects if o not in before and o.type == 'MESH'}
    spots = {n: np.array([o.matrix_world @ v.co for v in o.data.vertices]) for n, o in parts.items()}
    missing = (cast['gun'] | cast['right'] | cast['left'] | cast['chest']) - set(parts)
    assert not missing, f'{name}: faltan {missing}'

    # Articulaciones del modelo y, a su lado, las nuestras.
    move, joint = {}, {}
    for side, (up, low), (thigh, shin) in zip(('Right', 'Left'), cast['arms'], cast['legs']):
        high = lambda n: sorted(ends(spots[n]), key=lambda p: -p[2])
        near = lambda n, q: sorted(ends(spots[n]), key=lambda p: np.linalg.norm(p - q))
        shoulder, elbow = high(up)
        elbow2, wrist = near(low, elbow)
        elbow = (elbow + elbow2) / 2
        n = np.cross(elbow - shoulder, wrist - elbow)
        n2 = np.cross(rest[side + 'ForeArm'] - rest[side + 'Arm'], rest[side + 'Hand'] - rest[side + 'ForeArm'])
        move[side + 'Arm'] = carry(shoulder, elbow, n, rest[side + 'Arm'], rest[side + 'ForeArm'], n2)
        move[side + 'ForeArm'] = carry(elbow, wrist, n, rest[side + 'ForeArm'], rest[side + 'Hand'], n2)
        move[side + 'Shoulder'] = np.eye(4)
        hip, knee = high(thigh)
        knee2, ankle = high(shin)
        knee = (knee + knee2) / 2
        hip = hip + (knee - hip) * (hip[2] - rest[side + 'UpLeg'][2]) / (hip[2] - knee[2])
        ankle = ankle + (knee - ankle) * (rest[side + 'Foot'][2] - ankle[2]) / (knee[2] - ankle[2])
        ahead = np.array([0, -1.0, 0])
        move[side + 'UpLeg'] = carry(hip, knee, ahead, rest[side + 'UpLeg'], rest[side + 'Leg'], ahead)
        move[side + 'Leg'] = carry(knee, ankle, ahead, rest[side + 'Leg'], rest[side + 'Foot'], ahead)
        move[side + 'Foot'] = move[side + 'ToeBase'] = shift(ankle, rest[side + 'Foot'])
        joint[side] = dict(shoulder=shoulder, elbow=elbow, wrist=wrist, hip=hip, knee=knee, ankle=ankle)
    for n, _ in SPINE:
        move[n] = np.eye(4)
    # Las manos, por el arma: el cañón y la empuñadura suyos, donde van los nuestros.
    a, b = ends(spots[cast['barrel']])
    a, b = (a, b) if a[2] > b[2] else (b, a)
    barrel = (b - a) / np.linalg.norm(b - a)
    was, now = basis(barrel, np.array([0, 0, 1.0])), basis(np.array([0, -1.0, 0]), np.array([0, 0, 1.0]))
    turn = now @ was.T
    grip = spots[cast['grip']]
    fist = lambda s: np.mean([spots[n].mean(0) for n in cast[s] if n not in cast['cuffs']], 0)
    # A lo largo del cañón y en altura manda el puño; de lado, la empuñadura.
    centre = (grip.min(0) + grip.max(0)) / 2
    local = was.T @ fist('right')
    local[2] = (was.T @ centre)[2]
    hold = {'Right': (was @ local, np.array(aim.translation + GRIP))}
    palm = np.concatenate([spots[n] for n in cast['left']])
    palm = (palm.min(0) + palm.max(0)) / 2
    under = a + barrel * ((palm - a) @ barrel)
    # La izquierda: bajo el cañón, y a la altura de él que deje la muñeca en su sitio.
    reach = (turn @ (joint['Left']['wrist'] - under))[1]
    hold['Left'] = (under, np.array([aim.translation.x + .012, aim_left.translation.y - reach, aim.translation.z + .062]))
    for side, (p, q) in hold.items():
        m = np.eye(4)
        m[:3, :3], m[:3, 3] = turn, q - turn @ p
        move[side + 'Hand'] = back[side + 'Hand'] @ m
        end = move[side + 'Hand'] @ np.append(joint[side]['wrist'], 1)
        fists[side].append((move[side + 'Hand'] @ np.append(fist(side.lower()), 1))[:3])
        print('MANO', name, side, 'muñeca a', (np.linalg.norm(end[:3] - rest[side + 'Hand']) * 100).round(1), 'cm de la nuestra')

    tubes = {n for pair in cast['arms'] + cast['legs'] for n in pair}

    def weigh(n, p):
        c = (p.min(0) + p.max(0)) / 2
        side = 'Right' if c[0] < 0 else 'Left'
        j = joint[side]
        one = np.ones(len(p))
        if n in cast['cuffs'] and np.ptp(p, 0).max() > .06:
            # El puño del guante sigue al antebrazo; el reloj, a la mano.
            return {side + 'ForeArm': one}
        for s in ('Right', 'Left'):
            if n in cast[s.lower()]:
                return {s + 'Hand': one}
        if n in cast['chest']:
            return {'Spine': one}
        limb = lambda a, b: np.linalg.norm(c - a - (b - a) * np.clip((c - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1))
        upper, fore = limb(j['shoulder'], j['elbow']), limb(j['elbow'], j['wrist'])
        whole = n in tubes or np.ptp(p, 0).max() > .11 and min(upper, fore) < .02
        if n in tubes and c[2] > 1 or c[2] > 1 and c[2] < 1.5 and abs(c[0]) > .195 and min(upper, fore) < .14:
            q = p if whole else np.repeat(c[None], len(p), 0)
            bent = past(q, j['shoulder'], j['elbow'], j['wrist'], .1)
            hand = smooth(((q - j['wrist']) @ ((j['wrist'] - j['elbow']) / np.linalg.norm(j['wrist'] - j['elbow'])) + .03) / .04) * bent * (n in tubes)
            top = smooth(np.linalg.norm(q - j['shoulder'], axis=1) / .13) * (1 - bent)
            top = np.where(bent > .01, 1 - bent, np.maximum(top, .35))
            return {side + 'Shoulder': 1 - bent - top, side + 'Arm': top, side + 'ForeArm': bent - hand, side + 'Hand': hand}
        if n in tubes or c[2] < .86:
            if c[2] < .2 and n not in tubes:
                leg = smooth((p[:, 2] - .13) / .09)
                toe = smooth((j['ankle'][1] - .115 - p[:, 1]) / .05 + .5) * (1 - leg)
                return {side + 'Leg': leg, side + 'ToeBase': toe, side + 'Foot': 1 - leg - toe}
            q = p if n in tubes or np.ptp(p, 0).max() > .2 else np.repeat(c[None], len(p), 0)
            shin = past(q, j['hip'], j['knee'], j['ankle'], .12)
            hips = smooth((q[:, 2] - .82) / .14) * (1 - shin)
            return {side + 'Leg': shin, 'Hips': hips, side + 'UpLeg': 1 - shin - hips}
        if c[2] > 1.545:
            return {'Head': one}
        # El cuello se dobla; lo que cuelga del pecho no pasa de él.
        z = p[:, 2] if abs(c[0]) < .02 and c[2] > 1.44 or c[2] < 1.2 else np.minimum(p[:, 2], 1.45)
        return trunk(z)

    made, colours, weights, loose = bmesh.new(), [], [], []
    uv = made.loops.layers.uv.new('uv')
    image = None
    for n, o in sorted(parts.items()):
        if n in cast['gun']:
            continue
        skin = o.data.materials[0]
        shader = next(x for x in skin.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
        picture = next((x.image for x in skin.node_tree.nodes if x.type == 'TEX_IMAGE'), None)
        image = image or picture
        rough = 1 if picture else min(.95, max(.12, shader.inputs['Roughness'].default_value))
        tint = (1, 1, 1) if picture else tuple(shader.inputs['Base Color'].default_value)[:3]
        part = bmesh.new()
        part.from_mesh(o.data)
        part.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            bmesh.ops.reverse_faces(part, faces=part.faces)
        bmesh.ops.remove_doubles(part, verts=part.verts, dist=1e-5)
        bmesh.ops.triangulate(part, faces=part.faces)
        if n == 'Parche':
            # El rótulo va pegado al chaleco: al aligerarlo se hundiría.
            bmesh.ops.translate(part, verts=part.verts, vec=(0, -.007, 0))
        p = np.array([v.co for v in part.verts])
        w = {k: v for k, v in weigh(n, p).items() if np.max(v) > .001}
        flat = np.hstack([p, np.ones((len(p), 1))])
        moved = sum(v[:, None] * (flat @ move[k].T)[:, :3] for k, v in w.items()) / sum(w.values())[:, None]
        source = part.loops.layers.uv.active
        verts = [made.verts.new(q) for q in moved]
        for f in part.faces:
            try:
                face = made.faces.new([verts[v.index] for v in f.verts])
            except ValueError:
                continue
            face.smooth = True
            loose.append(n not in tubes)
            if source:
                for to, of in zip(face.loops, f.loops):
                    to[uv].uv = of[source].uv
        colours += [(*tint, rough)] * len(verts)
        for i in range(len(verts)):
            weights.append({k: float(v[i]) for k, v in w.items() if v[i] > .005})
        part.free()
    for o in parts.values():
        bpy.data.objects.remove(o)

    # Fuera lo que está tapado del todo por otras piezas.
    made.verts.index_update()
    made.faces.ensure_lookup_table()
    made.normal_update()
    tree = BVHTree.FromBMesh(made)
    rng = np.random.default_rng(7)
    sky = rng.normal(size=(48, 3))
    sky = [Vector(d / np.linalg.norm(d)) for d in sky]

    def open_to(at, normal, rays, far):
        seen = [d for d in rays if d.dot(normal) > .1]
        return sum(tree.ray_cast(at + normal * .0015, d, far)[0] is None for d in seen) / max(1, len(seen))

    hidden = [f for f, free in zip(made.faces, loose) if free and not any(open_to(q, f.normal, sky[:24], .5) for q in (f.calc_center_median(), *(f.calc_center_median().lerp(v.co, .8) for v in f.verts)))]
    count = len(made.faces)
    print('TAPADAS', name, len(hidden), 'de', count)
    layer = made.verts.layers.int.new('from')
    for i, v in enumerate(made.verts):
        v[layer] = i
    bmesh.ops.delete(made, geom=hidden, context='FACES')
    kept = [v[layer] for v in made.verts]
    made.verts.layers.int.remove(layer)

    mesh = bpy.data.meshes.new(name)
    made.to_mesh(mesh)
    made.free()
    body = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(body)
    groups = {n: body.vertex_groups.new(name=n) for n in NAMES}
    for i, k in enumerate(kept):
        for n, v in weights[k].items():
            groups[n].add([i], v, 'REPLACE')
    tone = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    tone.data.foreach_set('color', np.array([colours[k] for k in kept], np.float32).ravel())
    bpy.context.view_layer.objects.active = body
    lite = body.modifiers.new('lite', 'DECIMATE')
    lite.ratio = min(1, TRIS / len(mesh.polygons))
    bpy.ops.object.modifier_apply(modifier='lite')
    mesh = body.data
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=np.radians(42))

    # Los rincones, más oscuros: la sombra va en el color de cada vértice.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    tree = BVHTree.FromBMesh(bm)
    bm.normal_update()
    shade = np.array([open_to(v.co, v.normal, sky, .16) for v in bm.verts])
    bm.free()
    tone = mesh.color_attributes['Color']
    c = np.empty(len(mesh.vertices) * 4, np.float32)
    tone.data.foreach_get('color', c)
    c = c.reshape(-1, 4)
    c[:, :3] *= (.42 + .58 * shade)[:, None]
    tone.data.foreach_set('color', c.ravel())
    mesh.color_attributes.active_color = tone

    skin = bpy.data.materials.new(name)
    skin.use_nodes = True
    shader = next(x for x in skin.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = .8
    if image:
        node = skin.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        skin.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    mesh.materials.clear()
    mesh.materials.append(skin)
    body.parent = rig
    body.matrix_parent_inverse = rig.matrix_world.inverted()
    body.modifiers.new('rig', 'ARMATURE').object = rig
    print('LISTO', name, len(mesh.polygons), 'triángulos', len(mesh.vertices), 'vértices', 'imagen', image and tuple(image.size))


for who, cast in CAST.items():
    # Los nombres de las piezas se repiten de un modelo a otro: se vacía lo del anterior.
    for m in list(bpy.data.meshes):
        if not m.users:
            bpy.data.meshes.remove(m)
    build(who, cast)

# Con la pistola, la izquierda envuelve a la derecha. Las posturas venían hechas para otras manos: se lleva el brazo izquierdo a su sitio.
WRAP = Vector((.034, -.022, -.016))
where = lambda n: rig.matrix_world @ rig.pose.bones[n].matrix
centre = {s: np.array(frame[s + 'Hand'].inverted()) @ np.append(np.mean(fists[s], 0), 1) for s in fists}


def reach_for(goal, turn):
    """Brazo izquierdo de dos huesos: la muñeca a `goal`, con el codo del lado en que estaba."""
    up, low, hand = (rig.pose.bones['Left' + n] for n in ('Arm', 'ForeArm', 'Hand'))
    a, b, c = (where(x.name).translation for x in (up, low, hand))
    u, l, d = (b - a).length, (c - b).length, goal - a
    far = min(d.length, (u + l) * .998)
    d.normalize()
    pole = b - a
    k = (u * u + far * far - l * l) / (2 * u * far)
    elbow = a + d * (u * k) + (pole - d * pole.dot(d)).normalized() * (u * (1 - k * k) ** .5)
    for bone, tip, to in ((up, low, elbow), (low, hand, a + d * far)):
        m = where(bone.name)
        s = (where(tip.name).translation - m.translation).rotation_difference(to - m.translation)
        bone.matrix = rig.matrix_world.inverted() @ Matrix.Translation(m.translation) @ s.to_matrix().to_4x4() @ Matrix.Translation(-m.translation) @ m
        bpy.context.view_layer.update()
    m = where(hand.name)
    hand.matrix = rig.matrix_world.inverted() @ Matrix.LocRotScale(m.translation, turn, m.to_scale())
    bpy.context.view_layer.update()


pair = None
for tilt in ('Neutral', 'Down', 'Up'):
    action = bpy.data.actions[f'Pistol_Aim_{tilt}']
    posed(action.name, 'LeftHand')
    slot = rig.animation_data.action_slot
    rig.animation_data.action = None
    bpy.context.view_layer.update()
    right, left = where('RightHand'), where('LeftHand')
    if pair is None:
        # Las dos manos, giradas como en el arma larga, que es como están modeladas: apuntando al frente.
        turn = aim_left.to_quaternion()
        lead = right.to_quaternion() @ aim.to_quaternion().inverted()
        mine = right @ Vector(centre['Right'][:3])
        wrist = mine + lead @ WRAP - Matrix.LocRotScale(None, lead @ turn, left.to_scale()) @ Vector(centre['Left'][:3])
        pair = right.inverted() @ Matrix.LocRotScale(wrist, lead @ turn, left.to_scale())
    goal = right @ pair
    reach_for(goal.translation, goal.to_quaternion())
    print('PISTOLA', tilt, 'la muñeca izquierda queda a', round((where('LeftHand').translation - goal.translation).length * 100, 1), 'cm de su sitio y se ha movido', round((goal.translation - left.translation).length * 100, 1))
    bones = [rig.pose.bones['Left' + n] for n in ('Arm', 'ForeArm', 'Hand')]
    turns = [b.matrix_basis.to_quaternion() for b in bones]
    rig.animation_data.action = action
    rig.animation_data.action_slot = slot
    first, last = (round(x) for x in action.frame_range)
    for bone, q in zip(bones, turns):
        for f in range(first, last + 1):
            bone.rotation_quaternion = q
            bone.keyframe_insert('rotation_quaternion', frame=f)
rig.animation_data.action = None
for b in rig.pose.bones:
    b.matrix_basis = Matrix()

for o in bpy.data.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_image_format='JPEG', export_image_quality=88, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
print('GUARDADO', OUT)
