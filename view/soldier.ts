/** Un soldado: las piernas siguen lo que se mueve y el torso, lo que apunta. */
import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Fighter } from '../sim/game.ts';
import type { Vec } from '../sim/map.ts';
import type { Kit } from './assets.ts';
import { gait } from './gait.ts';

export interface Soldier {
  root: T.Group; readonly fallen: boolean;
  /** `at` es dónde está; sin él, el cuerpo se queda donde cayó. */
  frame(f: Fighter, at: Vec | null, dt: number): void;
  shoot(): void; flinch(head: boolean): void; die(): void; rise(): void;
  muzzle(out: T.Vector3): T.Vector3; bone(name: string): T.Object3D;
}

const LEGS = /^(Hips|(Left|Right)(UpLeg|Leg|Foot|ToeBase))\./, UP = new T.Vector3(0, 1, 0), SIDE = new T.Vector3(1, 0, 0);
const STEPS = ['Pistol_Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Loop', 'Jump_Land'] as const, AIMS = ['Pistol_Aim_Down', 'Pistol_Aim_Neutral', 'Pistol_Aim_Up'] as const;
/** Segundos de la flexión al caer y de cada sacudida. */
const LAND = .3;

const makeGun = (): T.Group => {
  const g = new T.Group(), steel = new T.MeshStandardMaterial({ color: 0x24272b, metalness: .7, roughness: .45 }), grip = new T.MeshStandardMaterial({ color: 0x17181a, roughness: .85 });
  const part = (w: number, h: number, d: number, y: number, z: number, skin: T.Material): void => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), skin); m.position.set(0, y, z); m.castShadow = true; g.add(m); };
  part(.028, .034, .19, .045, .055, steel); part(.026, .02, .15, .018, .045, steel); part(.028, .1, .042, -.03, -.012, grip); part(.02, .006, .05, -.012, .045, steel); return g;
};

/** El color va solo donde dice la máscara, que viaja en el hueco de la luz propia. */
const paint = (from: T.MeshStandardMaterial, team: number): T.MeshStandardMaterial => {
  const m = from.clone(); m.emissive.set(0xffffff);
  m.onBeforeCompile = s => {
    s.uniforms.team = { value: new T.Color(team) };
    s.fragmentShader = `uniform vec3 team;\n${s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat cloth = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, team * (.5 + cloth * 5.), texture2D(emissiveMap, vEmissiveMapUv).g * .88); diffuseColor.rgb *= 1.25;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vec3(0.);')}`;
  };
  return m;
};
const skins = new Map<number, T.MeshStandardMaterial>();

export const makeSoldier = (kit: Kit, team: number): Soldier => {
  const root = new T.Group(), model = clone(kit.soldier.scene) as T.Group, bones = new Map<string, T.Object3D>(); root.add(model);
  model.traverse(o => {
    bones.set(o.name, o); const m = o as T.SkinnedMesh; if (!m.isSkinnedMesh) return;
    let skin = skins.get(team); if (!skin) skins.set(team, skin = paint(m.material as T.MeshStandardMaterial, team));
    m.material = skin; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  });
  const bone = (n: string): T.Object3D => { const b = bones.get(n); if (!b) throw new Error(`El soldado no tiene ${n}`); return b; };
  const hips = bone('Hips'), spine = bone('Spine02'), hand = bone('RightHand'), body = hips.parent!, arms = [bone('LeftArm'), bone('RightArm')];
  const mixer = new T.AnimationMixer(model);
  const clip = (n: string, legs: boolean | null, add = false): T.AnimationAction => {
    const c = T.AnimationClip.findByName(kit.soldier.animations, n)?.clone(); if (!c) throw new Error(`El soldado no sabe ${n}`);
    if (legs !== null) c.tracks = c.tracks.filter(t => LEGS.test(t.name) === legs); c.name = `${n}/${legs}`;
    if (add) T.AnimationUtils.makeClipAdditive(c); const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); return a;
  };
  const legs = STEPS.map(n => clip(n, true)), aims = AIMS.map(n => clip(n, false)), kick = clip('Pistol_Shoot', false, true), chest = clip('Hit_Chest', false, true), skull = clip('Hit_Head', false, true), death = clip('Death01', null);
  /** El tiempo de cada animación lo ponemos nosotros: el mezclador solo mezcla. */
  const put = (a: T.AnimationAction, weight: number, time: number): void => { a.setEffectiveWeight(weight); a.time = Math.min(time, a.getClip().duration - 1e-4); };
  const gun = makeGun(), tip = new T.Object3D(); tip.position.set(0, .045, .16); gun.add(tip);
  const base = new T.Quaternion(), q = new T.Quaternion(), r = new T.Quaternion(), s = new T.Quaternion(), v = new T.Vector3(), w = new T.Vector3();

  // Postura de apuntar: de ella salen la orientación del torso, el sitio de la pistola y cuánto suben las otras dos.
  const pose = (k: number): number => { aims.forEach((a, i) => put(a, Number(i === k), 0)); put(legs[0]!, 1, 0); mixer.update(0); root.updateMatrixWorld(true); hand.getWorldPosition(v); bone('RightArm').getWorldPosition(w); return Math.atan2(v.y - w.y, Math.hypot(v.x - w.x, v.z - w.z)); };
  const low = pose(0), high = pose(2), level = pose(1); body.getWorldQuaternion(base);
  const aimed = spine.getWorldQuaternion(new T.Quaternion());
  hand.getWorldPosition(v); hand.add(gun); hand.updateWorldMatrix(true, false); new T.Matrix4().copy(hand.matrixWorld).invert().multiply(new T.Matrix4().makeTranslation(v.x + .028, v.y + .012, v.z + .088)).decompose(gun.position, gun.quaternion, gun.scale);

  // El mezclador no reescribe un hueso si su animación no cambia: antes de mezclar se quita lo que se le añadió la vez anterior.
  const moved = [hips, spine, ...arms].map(b => ({ b, clean: b.quaternion.clone() }));
  const blend = (): void => { for (const m of moved) m.b.quaternion.copy(m.clean); mixer.update(0); for (const m of moved) m.clean.copy(m.b.quaternion); };
  const mix = [1, 0, 0, 0, 0, 0]; let phase = 0, back = false, turn = 0, idle = 0, fall = 0, landed = LAND, shot = 9, hurt = 9, struck = false, dead = -1, look = 0, tilt = 0;
  const near = (from: number, to: number, k: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
  return {
    root, bone, get fallen() { return dead >= 0; },
    shoot() { shot = 0; }, flinch(head) { hurt = 0; struck = head; },
    die() { dead = 0; }, rise() { dead = -1; mix.fill(0); mix[0] = 1; turn = 0; back = false; landed = LAND; shot = hurt = 9; fall = 0; },
    muzzle(out) { return tip.getWorldPosition(out); },
    frame(f, at, dt) {
      if (dead >= 0) {
        dead += dt * 1.6; for (const a of [...legs, ...aims, kick, chest, skull]) a.setEffectiveWeight(0); put(death, 1, dead); blend(); return;
      }
      death.setEffectiveWeight(0); if (at) root.position.set(at[0], at[1], at[2]);
      const b = f.body, g = gait(b.vel[0], b.vel[2], f.look, back), air = !b.ground && b.air > .08; back = g.back;
      if (air) fall = Math.min(fall, b.vel[1]); else { if (fall < -6) landed = 0; fall = 0; } landed += dt;
      const soft = 1 - Math.exp(-dt * 12), dip = air ? 0 : Math.max(0, 1 - landed / LAND) * .8, goal = air ? [0, 0, 0, 0, 1, 0] : [g.idle, g.walk, g.jog, g.sprint, 0, 0].map((x, k) => k === 5 ? dip : x * (1 - dip));
      goal.forEach((x, k) => { mix[k]! += (x - mix[k]!) * (k === 5 ? Math.min(1, dt * 25) : soft); }); const sum = mix.reduce((x, y) => x + y, 0);
      phase = (phase + g.beat * dt + 1) % 1; idle += dt; if (!air) turn = near(turn, g.turn, soft); else turn *= 1 - soft; look = f.look; tilt = f.pitch;
      legs.forEach((a, k) => { const long = a.getClip().duration; put(a, mix[k]! / sum, k === 0 || k === 4 ? idle % long : k === 5 ? .05 + landed * .8 : phase * long); });
      // La postura de mirar arriba echa la cabeza fuera de donde cuenta el impacto: se usa a medias. Lo que falte se dobla abajo.
      const want = tilt, reach = want > 0 ? high - level : level - low, share = reach > .05 ? Math.min(want > 0 ? .4 : 1, Math.abs(want) / reach) : 0;
      put(aims[0]!, want < 0 ? share : 0, 0); put(aims[1]!, 1 - share, 0); put(aims[2]!, want > 0 ? share : 0, 0);
      shot += dt; hurt += dt; const once = (a: T.AnimationAction, t: number, on: boolean, force: number): void => { const long = a.getClip().duration; put(a, on && t < long ? force : 0, Math.min(t, long)); };
      once(kick, shot, true, 1); once(chest, hurt, !struck, 1); once(skull, hurt, struck, 1);
      blend(); root.rotation.y = look + Math.PI;
      // Todo en el espacio del soldado: la cadera gira hacia donde va y el torso se queda apuntando.
      r.copy(base).multiply(hips.quaternion); s.copy(r).multiply(spine.quaternion); r.premultiply(q.setFromAxisAngle(UP, turn)); hips.quaternion.copy(q.copy(base).invert()).multiply(r);
      const sway = .15 * Math.max(0, Math.cos(turn)); q.copy(aimed).slerp(s, sway);
      const rest = want - Math.sign(want) * share * reach, bend = Math.max(-.45, Math.min(.1, rest)); q.premultiply(s.setFromAxisAngle(SIDE, -bend)); spine.quaternion.copy(r.invert()).multiply(q);
      // La espalda dobla poco: lo demás lo ponen los dos hombros a la vez, y las manos siguen juntas.
      for (const arm of arms) { r.identity(); for (let o = arm.parent; o && o !== root; o = o.parent) r.premultiply(o.quaternion); q.copy(r).invert().multiply(s.setFromAxisAngle(SIDE, bend - rest)).multiply(r); arm.quaternion.premultiply(q); }
    },
  };
};
