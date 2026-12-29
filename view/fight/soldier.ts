/** Un soldado: las piernas siguen lo que se mueve y el torso, lo que apunta. */
import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BIG } from '../../sim/game.ts';
import type { Fighter } from '../../sim/game.ts';
import type { Vec } from '../../sim/map.ts';
import type { Kit } from '../assets.ts';
import { gunOf, spotOf } from './hands.ts';
import { eachWeapon } from '../../sim/weapons.ts';
import type { Weapon } from '../../sim/weapons.ts';
import { gait } from './gait.ts';

export interface Soldier {
  root: T.Group;
  readonly fallen: boolean;
  /** `at` es dónde está; sin él, el cuerpo se queda donde cayó. */
  frame(f: Fighter, at: Vec | null, dt: number): void;
  shoot(): void;
  flinch(head: boolean): void;
  die(): void;
  rise(): void;
  /** La boca y la ventana del arma que empuña. */
  muzzle(out: T.Vector3): T.Vector3;
  eject(out: T.Vector3): T.Vector3;
  bone(name: string): T.Object3D;
}

const LEGS = /^(Hips|(Left|Right)(UpLeg|Leg|Foot|ToeBase))\./,
  UP = new T.Vector3(0, 1, 0),
  SIDE = new T.Vector3(1, 0, 0);
const STEPS = ['Pistol_Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Loop', 'Jump_Land'] as const,
  AIMS = ['Pistol_Aim_Down', 'Pistol_Aim_Neutral', 'Pistol_Aim_Up'] as const,
  LONG = ['Long_Aim_Down', 'Long_Aim_Neutral', 'Long_Aim_Up'] as const;
/** Segundos de la flexión al caer y de cada sacudida. */
const LAND = 0.3;

/** Cada bot es siempre el mismo personaje. */
export const LOOKS = ['Rebel', 'Assault', 'Police'] as const;
export type Look = (typeof LOOKS)[number];

/** Color, sombra y brillo van en cada vértice; donde el brillo es 1 hay tela, y su color sale de la imagen. */
const dress = (from: T.MeshStandardMaterial): T.MeshStandardMaterial => {
  const m = from.clone();
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        'bool cloth = vColor.a > .985;\n#ifdef USE_MAP\nvec3 weave = texture2D(map, vMapUv).rgb; if (cloth) diffuseColor.rgb *= weave;\n#endif',
      )
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 1.25;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cloth ? .92 : vColor.a;');
  };
  return m;
};
const skins = new Map<Look, T.MeshStandardMaterial>();

export const makeSoldier = (kit: Kit, look: Look): Soldier => {
  const root = new T.Group(),
    model = clone(kit.squad.scene) as T.Group,
    bones = new Map<string, T.Object3D>(),
    others: T.Object3D[] = [];
  root.add(model);
  model.traverse(o => {
    bones.set(o.name, o);
    const m = o as T.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    if (m.name !== look) {
      others.push(m);
      return;
    }
    let skin = skins.get(look);
    if (!skin) skins.set(look, (skin = dress(m.material as T.MeshStandardMaterial)));
    m.material = skin;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
  });
  for (const o of others) o.removeFromParent();
  const bone = (n: string): T.Object3D => {
    const b = bones.get(n);
    if (!b) throw new Error(`El soldado no tiene ${n}`);
    return b;
  };
  const hips = bone('Hips'),
    spine = bone('Spine02'),
    hand = bone('RightHand'),
    body = hips.parent!,
    arms = [bone('LeftArm'), bone('RightArm')];
  const mixer = new T.AnimationMixer(model);
  const clip = (n: string, legs: boolean | null, add = false): T.AnimationAction => {
    const c = T.AnimationClip.findByName(kit.squad.animations, n)?.clone();
    if (!c) throw new Error(`El soldado no sabe ${n}`);
    if (legs !== null) c.tracks = c.tracks.filter(t => LEGS.test(t.name) === legs);
    c.name = `${n}/${legs}`;
    if (add) T.AnimationUtils.makeClipAdditive(c);
    const a = mixer.clipAction(c);
    a.play();
    a.setEffectiveWeight(0);
    return a;
  };
  const legs = STEPS.map(n => clip(n, true)),
    /** El torso y los brazos de quien corre sin nadie a la vista. */ swing = (
      ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop'] as const
    ).map(n => clip(n, false)),
    kick = clip('Pistol_Shoot', false, true),
    chest = clip('Hit_Chest', false, true),
    skull = clip('Hit_Head', false, true),
    death = clip('Death01', null);
  /** El tiempo de cada animación lo ponemos nosotros: el mezclador solo mezcla. */
  const put = (a: T.AnimationAction, weight: number, time: number): void => {
    a.setEffectiveWeight(weight);
    a.time = Math.min(time, a.getClip().duration - 1e-4);
  };
  const guns: Record<Weapon, T.Object3D> = eachWeapon(w => gunOf(kit, w)),
    /** Todas se agarran por el mismo sitio. */ held = spotOf(guns.pistol, 'pistol', 'Grip').position;
  let wielded: Weapon = 'pistol';
  const base = new T.Quaternion(),
    q = new T.Quaternion(),
    r = new T.Quaternion(),
    s = new T.Quaternion(),
    v = new T.Vector3(),
    w = new T.Vector3();

  // Posturas de apuntar, con pistola y con arma larga: de cada una salen el sitio del arma en la mano y cuánto suben y bajan las otras dos.
  const stance = (names: readonly string[]) => {
    const aims = names.map(n => clip(n, false)),
      position = new T.Vector3(),
      quaternion = new T.Quaternion(),
      scale = new T.Vector3();
    const pose = (k: number): number => {
      aims.forEach((a, i) => put(a, Number(i === k), 0));
      put(legs[0]!, 1, 0);
      mixer.update(0);
      root.updateMatrixWorld(true);
      hand.getWorldPosition(v);
      bone('RightArm').getWorldPosition(w);
      return Math.atan2(v.y - w.y, Math.hypot(v.x - w.x, v.z - w.z));
    };
    const low = pose(0),
      high = pose(2),
      level = pose(1);
    hand.getWorldPosition(v);
    new T.Matrix4()
      .copy(hand.matrixWorld)
      .invert()
      .multiply(new T.Matrix4().makeRotationY(Math.PI).setPosition(v.x + held.x, v.y - held.y, v.z + held.z))
      .decompose(position, quaternion, scale);
    // La otra familia se mide con esta a cero.
    for (const a of aims) a.setEffectiveWeight(0);
    return { aims, low, high, level, position, quaternion, scale };
  };
  const long = stance(LONG),
    pistol = stance(AIMS);
  // La orientación del torso es la misma en las dos: se toma de la de pistola, la última medida.
  body.getWorldQuaternion(base);
  const aimed = spine.getWorldQuaternion(new T.Quaternion());
  for (const n of Object.keys(guns) as Weapon[]) {
    const g = guns[n],
      s = n === 'pistol' ? pistol : long;
    g.position.copy(s.position);
    g.quaternion.copy(s.quaternion);
    g.scale.copy(s.scale);
    g.visible = n === wielded;
    hand.add(g);
  }

  root.scale.set(BIG.wide, BIG.tall, BIG.wide);

  // El mezclador no reescribe un hueso si su animación no cambia: antes de mezclar se quita lo que se le añadió la vez anterior.
  const moved = [hips, spine, ...arms].map(b => ({ b, clean: b.quaternion.clone() }));
  const blend = (): void => {
    for (const m of moved) m.b.quaternion.copy(m.clean);
    mixer.update(0);
    for (const m of moved) m.clean.copy(m.b.quaternion);
  };
  const mix = [1, 0, 0, 0, 0, 0];
  let phase = 0,
    back = false,
    turn = 0,
    idle = 0,
    fall = 0,
    landed = LAND,
    shot = 9,
    hurt = 9,
    struck = false,
    dead = -1,
    gaze = 0,
    tilt = 0,
    loose = 0;
  const near = (from: number, to: number, k: number): number =>
    from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
  return {
    root,
    bone,
    get fallen() {
      return dead >= 0;
    },
    shoot() {
      shot = 0;
    },
    flinch(head) {
      hurt = 0;
      struck = head;
    },
    die() {
      dead = 0;
    },
    rise() {
      dead = -1;
      mix.fill(0);
      mix[0] = 1;
      turn = 0;
      back = false;
      landed = LAND;
      shot = hurt = 9;
      fall = 0;
      loose = 0;
    },
    muzzle(out) {
      return spotOf(guns[wielded], wielded, 'Muzzle').getWorldPosition(out);
    },
    eject(out) {
      return spotOf(guns[wielded], wielded, 'Eject').getWorldPosition(out);
    },
    frame(f, at, dt) {
      if (dead >= 0) {
        dead += dt * 1.6;
        for (const a of [...legs, ...pistol.aims, ...long.aims, ...swing, kick, chest, skull]) a.setEffectiveWeight(0);
        put(death, 1, dead);
        blend();
        return;
      }
      const [now, other] = f.arms.held === 'pistol' ? [pistol, long] : [long, pistol],
        { aims, low, high, level } = now;
      for (const a of other.aims) a.setEffectiveWeight(0);
      if (f.arms.held !== wielded) {
        guns[wielded].visible = false;
        guns[(wielded = f.arms.held)].visible = true;
      }
      death.setEffectiveWeight(0);
      if (at) root.position.set(at[0], at[1], at[2]);
      const b = f.body,
        g = gait(b.vel[0] / BIG.wide, b.vel[2] / BIG.wide, f.look, back),
        air = !b.ground && b.air > 0.08;
      back = g.back;
      if (air) fall = Math.min(fall, b.vel[1]);
      else {
        if (fall < -6) landed = 0;
        fall = 0;
      }
      landed += dt;
      const soft = 1 - Math.exp(-dt * 12),
        dip = air ? 0 : Math.max(0, 1 - landed / LAND) * 0.8,
        goal = air
          ? [0, 0, 0, 0, 1, 0]
          : [g.idle, g.walk, g.jog, g.sprint, 0, 0].map((x, k) => (k === 5 ? dip : x * (1 - dip)));
      goal.forEach((x, k) => {
        mix[k]! += (x - mix[k]!) * (k === 5 ? Math.min(1, dt * 25) : soft);
      });
      const sum = mix.reduce((x, y) => x + y, 0);
      phase = (phase + g.beat * dt + 1) % 1;
      idle += dt;
      if (!air) turn = near(turn, g.turn, soft);
      else turn *= 1 - soft;
      gaze = f.look;
      tilt = f.pitch;
      legs.forEach((a, k) => {
        const long = a.getClip().duration;
        put(a, mix[k]! / sum, k === 0 || k === 4 ? idle % long : k === 5 ? 0.05 + landed * 0.8 : phase * long);
      });
      // La postura de mirar arriba echa la cabeza fuera de donde cuenta el impacto: se usa a medias. Lo que falte se dobla abajo.
      const want = tilt,
        reach = want > 0 ? high - level : level - low,
        share = reach > 0.05 ? Math.min(want > 0 ? 0.4 : 1, Math.abs(want) / reach) : 0;
      // Sin nadie a la vista baja el arma y corre con los brazos; al ver a alguien o disparar, apunta enseguida.
      const m = f.mind,
        busy = !m || m.foe !== null || (m.last !== null && m.age < 1.5) || shot < 1,
        move = mix[1]! + mix[2]! + mix[3]!,
        free = busy || air ? 0 : Math.min(1, move / sum);
      loose += (free - loose) * (1 - Math.exp(-dt * (free < loose ? 14 : 5)));
      const firm = 1 - loose;
      swing.forEach((a, k) => put(a, move > 0.01 ? (loose * mix[k + 1]!) / move : 0, phase * a.getClip().duration));
      put(aims[0]!, want < 0 ? share * firm : 0, 0);
      put(aims[1]!, move > 0.01 ? (1 - share) * firm : 1, 0);
      put(aims[2]!, want > 0 ? share * firm : 0, 0);
      shot += dt;
      hurt += dt;
      const once = (a: T.AnimationAction, t: number, on: boolean, force: number): void => {
        const long = a.getClip().duration;
        put(a, on && t < long ? force : 0, Math.min(t, long));
      };
      once(kick, shot, true, 1);
      once(chest, hurt, !struck, 1);
      once(skull, hurt, struck, 1);
      blend();
      root.rotation.y = gaze + Math.PI;
      // Todo en el espacio del soldado: la cadera gira hacia donde va y el torso se queda apuntando.
      r.copy(base).multiply(hips.quaternion);
      s.copy(r).multiply(spine.quaternion);
      r.premultiply(q.setFromAxisAngle(UP, turn));
      hips.quaternion.copy(q.copy(base).invert()).multiply(r);
      const sway = Math.max(0.15 * Math.max(0, Math.cos(turn)), loose * 0.75);
      q.copy(aimed).slerp(s, sway);
      const rest = want - Math.sign(want) * share * reach,
        bend = Math.max(-0.45, Math.min(0.1, rest));
      q.premultiply(s.setFromAxisAngle(SIDE, -bend));
      spine.quaternion.copy(r.invert()).multiply(q);
      // La espalda dobla poco: lo demás lo ponen los dos hombros a la vez, y las manos siguen juntas.
      for (const arm of arms) {
        r.identity();
        for (let o = arm.parent; o && o !== root; o = o.parent) r.premultiply(o.quaternion);
        q.copy(r)
          .invert()
          .multiply(s.setFromAxisAngle(SIDE, bend - rest))
          .multiply(r);
        arm.quaternion.premultiply(q);
      }
    },
  };
};
