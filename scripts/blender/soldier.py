"""Prepara el soldado: cierra las manos, marca el color de equipo, lo aligera, le pasa el detalle a texturas y las animaciones.
blender -b --factory-startup -P scripts/blender/soldier.py -- assets/source assets/source/soldier/soldier.glb"""
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

SRC, OUT = sys.argv[sys.argv.index('--') + 1:]
TRIS, MASK, FPS = 18000, 1024, 30
LOOPS = ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop']
CLIPS = ['Idle_Loop', *LOOPS, 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Pistol_Idle_Loop', 'Pistol_Shoot', 'Pistol_Aim_Up', 'Pistol_Aim_Neutral', 'Pistol_Aim_Down', 'Hit_Chest', 'Hit_Head', 'Death01']


def load(path):
    objects, actions = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in objects], [a for a in bpy.data.actions if a not in actions]


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def over(a, b):
    """1 si `a` pasa de `b`, con un borde de 6 mm para que no salgan dientes."""
    return np.clip((a - b) / .006 + .5, 0, 1)


def turn(v, axis, angle):
    """Gira cada fila de `v` su propio ángulo alrededor de `axis`."""
    c, s = np.cos(angle)[:, None], np.sin(angle)[:, None]
    return v * c + np.cross(axis, v) * s + axis * (v @ axis)[:, None] * (1 - c)


def grip(p, near, side):
    """Cierra los dedos como si agarraran una empuñadura. `side`: 1, la derecha, con el índice en el gatillo; -1, la izquierda."""
    wrist = np.array(rest[('Right' if side > 0 else 'Left') + 'Hand'].translation)
    hand = p[near]
    tip = hand[np.argsort(np.linalg.norm(hand - wrist, axis=1))[-60:]].mean(0)
    d = (tip - wrist) / np.linalg.norm(tip - wrist)
    # La palma mira hacia delante (-y); lo que sobra va hacia el pulgar.
    n = np.array([0, -1.0, 0]) - d * (d @ [0, -1.0, 0])
    n /= np.linalg.norm(n)
    # `s` apunta al lado del pulgar en las dos manos.
    s = np.cross(d, n)
    t0 = (hand - wrist) @ d
    far = (hand - wrist)[(t0 > .03) & (t0 < .11)]
    if abs((far @ s).max()) < abs((far @ s).min()):
        s = -s
    q = p - wrist
    t, a, b = q @ d, q @ n, q @ s
    length = t[near].max()
    knuckle = length - .094
    middle = np.median(b[near & (t > knuckle)])
    thumb = near & (b > middle + .046) & (t > .02) & (t < knuckle + .045)
    index = near & ~thumb & (b > middle + .012 + (t - knuckle) * .12) & (t > knuckle)
    bend = np.where(index & (side > 0), np.radians(50), np.radians(195))
    f = near & ~thumb & (t > knuckle)
    # Doblar por la línea de la palma: los dedos se enrollan sin estirarse.
    u = (t[f] - knuckle) / .094
    steps = 40
    k = np.linspace(0, 1, steps + 1)
    out = np.zeros((f.sum(), 3))
    for row, (uu, total, aa, bb) in enumerate(zip(u, bend[f], a[f], b[f])):
        g = total * k * uu
        x, y = np.trapezoid(np.cos(g), k) * uu * .094, np.trapezoid(np.sin(g), k) * uu * .094
        e = total * uu
        out[row] = wrist + d * (knuckle + x - np.sin(e) * aa) + n * (y + np.cos(e) * aa) + s * bb
    p[f] = out
    base = wrist + d * .035 + s * (middle + .035)
    w = smooth((b[thumb] - middle - .046) / .02)
    frames['Right' if side > 0 else 'Left'] = (d, s)
    p[thumb] = base + turn(p[thumb] - base, d * (1 if np.dot(np.cross(d, s), n) > 0 else -1), np.radians(48) * w)
    return p


frames = {}


def paint(mesh, p, image):
    """Máscara de chaleco y casco, calculada píxel a píxel para que el borde siga la prenda."""
    iw, ih = image.size
    pixels = np.empty(iw * ih * 4, np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(ih, iw, 4)
    tri = np.empty(len(mesh.loop_triangles) * 3, np.int64)
    mesh.loop_triangles.foreach_get('loops', tri)
    vert = np.empty(len(mesh.loops), np.int64)
    mesh.loops.foreach_get('vertex_index', vert)
    uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers.active.uv.foreach_get('vector', uv)
    uv, tri = uv.reshape(-1, 2) % 1.000001, tri.reshape(-1, 3)
    names = [g.name for g in body.vertex_groups]
    kind = np.zeros(len(mesh.vertices), np.int8)
    for v in mesh.vertices:
        top = names[max(v.groups, key=lambda g: g.weight).group] if v.groups else ''
        kind[v.index] = 1 if top.startswith(('Spine', 'Hips')) or top.endswith('Shoulder') or (top.endswith('Arm') and not top.endswith('ForeArm') and abs(p[v.index][0]) < .172) else 2 if top in ('Head', 'head_end', 'headfront', 'neck') else 0
    mask = np.zeros((MASK, MASK), np.float32)
    done = np.zeros((MASK, MASK), bool)
    corner = vert[tri]
    for k in range(len(tri)):
        c = uv[tri[k]] * MASK - .5
        lo, hi = np.floor(c.min(0)).astype(int), np.ceil(c.max(0)).astype(int)
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        m = np.array([c[1] - c[0], c[2] - c[0]]).T
        if abs(np.linalg.det(m)) < 1e-9:
            continue
        w = np.linalg.solve(m, np.array([gx.ravel() - c[0, 0], gy.ravel() - c[0, 1]]))
        w = np.vstack([1 - w.sum(0), w])
        inside = (w > -.02).all(0)
        if not inside.any():
            continue
        px, py = gx.ravel()[inside] % MASK, gy.ravel()[inside] % MASK
        done[py, px] = True
        if (kind[corner[k]] > 0).sum() < 2:
            continue
        x, y, z = p[corner[k]].T @ w[:, inside]
        ax = np.abs(x)
        if (kind[corner[k]] == 2).sum() >= 2:
            r, g, _, _ = pixels[(py * ih // MASK), (px * iw // MASK)].T
            brow = np.where((y < -.07) & (ax < .085), 1.686, 1.63)
            on = over(z, brow) * ~(r > g * 1.22)
        else:
            plate = over(.137, ax) * over(z, 1.062) * over(1.43, z)
            pouch = over(z, 1.062) * over(1.222, z)
            strap = over(z, 1.4) * over(1.535, z) * over(ax, .076) * over(.17, ax)
            on = np.maximum(np.maximum(plate, pouch), strap)
        mask[py, px] = on
    for _ in range(4):
        # Ensancha los bordes de cada trozo para que no asomen costuras.
        total, count = np.zeros_like(mask), np.zeros_like(mask)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            near = np.roll(done, (dy, dx), (0, 1))
            total += np.roll(mask, (dy, dx), (0, 1)) * near
            count += near
        new = ~done & (count > 0)
        mask[new] = total[new] / count[new]
        done |= new
    out = bpy.data.images.new('team', MASK, MASK)
    out.pixels.foreach_set(np.dstack([mask, mask, mask, np.ones_like(mask)]).astype(np.float32).ravel())
    out.pack()
    return out


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
made, old = load(f'{SRC}/soldier/soldier-rigged.glb')
rig = next(o for o in made if o.type == 'ARMATURE')
body = next(o for o in made if o.type == 'MESH' and o.find_armature())
for o in made:
    if o not in (rig, body):
        bpy.data.objects.remove(o)
rig.animation_data_clear()
for a in old:
    bpy.data.actions.remove(a)
for b in rig.pose.bones:
    b.rotation_mode = 'QUATERNION'
    b.matrix_basis = Matrix()

world = rig.matrix_world.copy()
order = []


def walk(bone):
    order.append(bone.name)
    for c in bone.children:
        walk(c)


for b in rig.data.bones:
    if not b.parent:
        walk(b)
rest = {n: world @ rig.data.bones[n].matrix_local for n in order}

mesh = body.data
bm = bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5 / body.matrix_world.to_scale().x)
bm.to_mesh(mesh)
bm.free()
if mesh.has_custom_normals:
    bpy.context.view_layer.objects.active = body
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
mesh.shade_smooth()
mesh.calc_loop_triangles()
to = np.array(body.matrix_world)
p = np.empty(len(mesh.vertices) * 3)
mesh.vertices.foreach_get('co', p)
p = p.reshape(-1, 3) @ to[:3, :3].T + to[:3, 3]
for side, name in ((1, 'RightHand'), (-1, 'LeftHand')):
    g = body.vertex_groups[name].index
    near = np.array([any(x.group == g and x.weight > .5 for x in v.groups) for v in mesh.vertices])
    p = grip(p, near, side)
back = np.linalg.inv(to)
mesh.vertices.foreach_set('co', (p @ back[:3, :3].T + back[:3, 3]).ravel())
mesh.update()

# La textura original está en miles de trozos y no aguanta que se aligere la malla: se hace otra y se le pasa el detalle.
tree = mesh.materials[0].node_tree
shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
for link in list(shader.inputs['Metallic'].links):
    tree.links.remove(link)
shader.inputs['Metallic'].default_value = 0

fine = body
body = fine.copy()
body.data = fine.data.copy()
body.name = 'Soldier'
scene.collection.objects.link(body)
fine.modifiers.clear()
# Las manos de cerca se hacen con esta malla, sin aligerar: las usa hands.py.
bpy.data.libraries.write(f'{SRC}/soldier/fine.blend', {fine}, compress=True)
keep = body.vertex_groups.new(name='keep')
groups = {body.vertex_groups[n].index for n in ('LeftHand', 'RightHand', 'Head', 'headfront')}
for v in body.data.vertices:
    keep.add([v.index], .75 if any(g.group in groups and g.weight > .5 for g in v.groups) else 0, 'REPLACE')
bpy.context.view_layer.objects.active = body
m = body.modifiers.new('lite', 'DECIMATE')
m.ratio, m.vertex_group, m.invert_vertex_group, m.vertex_group_factor = TRIS / len(mesh.loop_triangles), 'keep', True, 1
bpy.ops.object.modifier_move_to_index(modifier='lite', index=0)
bpy.ops.object.modifier_apply(modifier='lite')
body.vertex_groups.remove(body.vertex_groups['keep'])
mesh = body.data
for o in bpy.data.objects:
    o.select_set(o == body)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=.003)
bpy.ops.object.mode_set(mode='OBJECT')

skin = bpy.data.materials.new('soldier')
skin.use_nodes = True
mesh.materials.clear()
mesh.materials.append(skin)
tree = skin.node_tree
shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
fine.select_set(True)
bake = scene.render.bake
bake.use_selected_to_active, bake.margin = True, 0
bake.use_pass_direct, bake.use_pass_indirect, bake.use_pass_color = False, False, True
sheets = {}
for kind, side in (('DIFFUSE', 2048), ('NORMAL', 1024), ('ROUGHNESS', 1024)):
    best = None
    # Cerca primero, para no coger el dedo de al lado; lo que no encuentra nada, desde más lejos.
    for reach in (.004, .012, .03):
        image = bpy.data.images.new(kind.lower(), side, side, alpha=True)
        if kind != 'DIFFUSE':
            image.colorspace_settings.name = 'Non-Color'
        image.generated_color = (0, 0, 0, 0)
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        tree.nodes.active = node
        bake.cage_extrusion, bake.max_ray_distance = reach, reach * 2.5
        bpy.ops.object.bake(type=kind)
        now = np.empty(side * side * 4, np.float32)
        image.pixels.foreach_get(now)
        now = now.reshape(side, side, 4)
        if kind == 'DIFFUSE':
            # El negro puro es el revés de la malla: tampoco vale.
            now[..., 3] *= now[..., :3].max(-1) > .012
        if kind == 'NORMAL':
            # Mirando hacia dentro, es que ha dado en el revés.
            now[..., 3] *= now[..., 2] > .55
        best = now if best is None else np.where(best[..., 3:] > .5, best, now)
    print('CUBIERTO', kind, round(float((best[..., 3] > .5).mean()), 3))
    # Lo que falte, y el margen de cada trozo, se rellena con lo de al lado.
    have = best[..., 3] > .5
    for _ in range(24):
        total, count = np.zeros_like(best), np.zeros((side, side, 1), np.float32)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            near = np.roll(have, (dy, dx), (0, 1))[..., None]
            total += np.roll(best, (dy, dx), (0, 1)) * near
            count += near
        new = ~have & (count[..., 0] > 0)
        best[new] = total[new] / count[new]
        have |= new
    best[..., 3] = 1
    image.pixels.foreach_set(best.ravel())
    image.pack()
    sheets[kind] = node
tree.links.new(sheets['DIFFUSE'].outputs['Color'], shader.inputs['Base Color'])
bump = tree.nodes.new('ShaderNodeNormalMap')
tree.links.new(sheets['NORMAL'].outputs['Color'], bump.inputs['Color'])
tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
split = tree.nodes.new('ShaderNodeSeparateColor')
tree.links.new(sheets['ROUGHNESS'].outputs['Color'], split.inputs['Color'])
tree.links.new(split.outputs['Green'], shader.inputs['Roughness'])
shader.inputs['Metallic'].default_value = 0
# La máscara de equipo viaja en el hueco de la luz propia; el juego la lee de ahí y no brilla.
mesh.calc_loop_triangles()
p = np.empty(len(mesh.vertices) * 3)
mesh.vertices.foreach_get('co', p)
p = p.reshape(-1, 3) @ to[:3, :3].T + to[:3, 3]
mark = tree.nodes.new('ShaderNodeTexImage')
mark.image = paint(mesh, p, sheets['DIFFUSE'].image)
tree.links.new(mark.outputs['Color'], shader.inputs['Emission Color'])
shader.inputs['Emission Strength'].default_value = 1
bpy.data.objects.remove(fine)

extra, actions = load(f'{SRC}/anim/UAL1_Standard.glb')
model = next(o for o in extra if o.type == 'ARMATURE')
PAIR = {'Hips': 'pelvis', 'Spine02': 'spine_01', 'Spine01': 'spine_02', 'Spine': 'spine_03', 'neck': 'neck_01', 'Head': 'Head'}
AIM = {}
for s, l in (('Left', 'l'), ('Right', 'r')):
    PAIR.update({s + a: f'{b}_{l}' for a, b in (('Shoulder', 'clavicle'), ('Arm', 'upperarm'), ('ForeArm', 'lowerarm'), ('Hand', 'hand'), ('UpLeg', 'thigh'), ('Leg', 'calf'), ('Foot', 'foot'), ('ToeBase', 'ball'))})
    AIM.update({s + 'Arm': s + 'ForeArm', s + 'ForeArm': s + 'Hand', s + 'UpLeg': s + 'Leg', s + 'Leg': s + 'Foot'})
there = model.matrix_world.copy()
rot = lambda x: x.to_quaternion().normalized()
still = {n: there @ model.data.bones[m].matrix_local for n, m in PAIR.items()}
align = {}
for n in order:
    if n in AIM:
        # Los dos esqueletos descansan en posturas distintas: se iguala hacia dónde apunta cada hueso.
        align[n] = (rest[AIM[n]].translation - rest[n].translation).rotation_difference(still[AIM[n]].translation - still[n].translation)
    elif n.endswith('Hand'):
        align[n] = align[n.replace('Hand', 'ForeArm')]
    else:
        align[n] = Quaternion()
for s, l in (('Left', 'l'), ('Right', 'r')):
    # Uno descansa con las palmas hacia abajo y el otro hacia delante: se casan, con medio giro en el antebrazo.
    bone = lambda n: (there @ model.data.bones[f'{n}_{l}'].matrix_local).translation
    d = (bone('middle_01') - bone('hand')).normalized()
    k = bone('index_01') - bone('pinky_01')
    k = (k - d * k.dot(d)).normalized()
    d0, k0 = (Vector(x).normalized() for x in frames[s])
    basis = lambda a, b: Matrix((a, b, a.cross(b))).transposed()
    align[s + 'Hand'] = (basis(d, k) @ basis(d0, k0).inverted()).to_quaternion()
    twist = align[s + 'Hand'] @ align[s + 'ForeArm'].inverted()
    axis = (still[s + 'Hand'].translation - still[s + 'ForeArm'].translation).normalized()
    angle = 2 * np.arctan2(Vector((twist.x, twist.y, twist.z)).dot(axis), twist.w)
    angle = (angle + np.pi) % (2 * np.pi) - np.pi
    print('GIRO', s, round(np.degrees(angle)))
    align[s + 'ForeArm'] = Quaternion(axis, angle / 2) @ align[s + 'ForeArm']
size = rest['Hips'].translation.z / still['Hips'].translation.z

ready = []
for name in CLIPS:
    source = next(a for a in actions if a.name.split('.')[0] == name)
    model.animation_data_create()
    model.animation_data.action = source
    if source.slots:
        model.animation_data.action_slot = source.slots[0]
    first, last = (round(x) for x in source.frame_range)
    count, shift = last - first, 0
    if name in LOOPS:
        # Todas las zancadas empiezan con el pie izquierdo en lo más adelantado: así se mezclan sin tropezar.
        gap = []
        for f in range(count):
            scene.frame_set(first + f)
            at = lambda n: (there @ model.pose.bones[n].matrix).translation.y
            gap.append(at('foot_r') - at('foot_l'))
        shift = max(range(count), key=lambda f: gap[f])
    action = bpy.data.actions.new('S_' + name)
    rig.animation_data_create()
    rig.animation_data.action = action
    before = {}
    for f in range(count + 1):
        scene.frame_set(first + ((f + shift) % count if name in LOOPS else f))
        pose = {}
        for n in order:
            bone = rig.data.bones[n]
            base = pose[bone.parent.name] @ bone.parent.matrix_local.inverted() @ bone.matrix_local if bone.parent else world @ bone.matrix_local
            basis = Matrix()
            if n in PAIR:
                now = there @ model.pose.bones[PAIR[n]].matrix
                basis = (rot(base).inverted() @ rot(now) @ rot(still[n]).inverted() @ align[n] @ rot(rest[n])).to_matrix().to_4x4()
                if n == 'Hips':
                    basis = Matrix.Translation(base.inverted() @ (now.translation * size)) @ basis
            pose[n] = base @ basis
            q = basis.to_quaternion()
            if n in before and before[n].dot(q) < 0:
                q.negate()
            before[n] = q
            target = rig.pose.bones[n]
            target.rotation_quaternion = q
            target.keyframe_insert('rotation_quaternion', frame=f)
            if n == 'Hips':
                target.location = basis.translation
                target.keyframe_insert('location', frame=f)
    ready.append(action)

# Las posturas de arma larga salen de las de pistola: solo cambian los brazos.
RIGHT, LEFT = Vector((-.135, -.215, -.085)), Vector((-.075, -.475, -.075))
TILT = {'Neutral': 0., 'Down': -1.35, 'Up': 1.2}
stand = rig.matrix_world.copy()
where = lambda n: stand @ rig.pose.bones[n].matrix


def bend(side, goal, turn, pole):
    """Brazo de dos huesos: lleva la muñeca a `goal`, con el codo hacia `pole`, y deja la mano con el giro `turn`."""
    up, low, hand = (rig.pose.bones[side + n] for n in ('Arm', 'ForeArm', 'Hand'))
    a, b, c = (where(x.name).translation for x in (up, low, hand))
    u, l = (b - a).length, (c - b).length
    d = goal - a
    far = min(d.length, (u + l) * .998)
    d.normalize()
    goal = a + d * far
    k = (u * u + far * far - l * l) / (2 * u * far)
    out = (pole - d * pole.dot(d)).normalized()
    elbow = a + d * (u * k) + out * (u * (1 - k * k) ** .5)
    for bone, tip, to in ((up, low, elbow), (low, hand, goal)):
        m = where(bone.name)
        s = (where(tip.name).translation - m.translation).rotation_difference(to - m.translation)
        bone.matrix = stand.inverted() @ Matrix.Translation(m.translation) @ s.to_matrix().to_4x4() @ Matrix.Translation(-m.translation) @ m
        bpy.context.view_layer.update()
    m = where(hand.name)
    hand.matrix = stand.inverted() @ Matrix.LocRotScale(m.translation, turn, m.to_scale())
    bpy.context.view_layer.update()


palms = None
for name, tilt in TILT.items():
    source = next(a for a in ready if a.name == f'S_Pistol_Aim_{name}')
    rig.animation_data.action = source
    if source.slots:
        rig.animation_data.action_slot = source.slots[0]
    scene.frame_set(0)
    bpy.context.view_layer.update()
    # Sin soltarla, Blender vuelve a la postura de la acción al recalcular.
    rig.animation_data.action = None
    bpy.context.view_layer.update()
    palms = palms or {s: where(s + 'Hand').to_quaternion() for s in ('Left', 'Right')}
    middle = (where('LeftArm').translation + where('RightArm').translation) / 2
    q = Quaternion((1, 0, 0), -tilt)
    bend('Right', middle + q @ RIGHT, q @ palms['Right'], Vector((-.5, .1, -1)))
    bend('Left', middle + q @ LEFT, q @ palms['Left'], Vector((.5, 0, -1)))
    action = bpy.data.actions.new(f'S_Long_Aim_{name}')
    rig.animation_data.action = action
    for n in order:
        rig.pose.bones[n].keyframe_insert('rotation_quaternion', frame=0)
    rig.pose.bones['Hips'].keyframe_insert('location', frame=0)
    ready.append(action)

for o in extra:
    bpy.data.objects.remove(o)
for a in actions:
    bpy.data.actions.remove(a)
for a in ready:
    a.name = a.name[2:]
for o in bpy.data.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_image_format='JPEG', export_image_quality=88)
print('LISTO', len(mesh.polygons), 'triángulos')
