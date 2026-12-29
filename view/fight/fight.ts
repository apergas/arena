/** Lo que se ve de la pelea: reparte los avisos entre los rivales, los brazos y los efectos. */
import * as T from 'three';
import { facing } from '../../sim/game.ts';
import type { Fighter, Happening } from '../../sim/game.ts';
import type { Arena, Vec } from '../../sim/map.ts';
import type { Weapon } from '../../sim/weapons.ts';
import { LOOK } from './armoury.ts';
import type { Kit } from '../assets.ts';
import { makeEffects } from './effects.ts';
import { makeHands } from './hands.ts';
import { LOOKS, makeSoldier } from './soldier.ts';
import type { Soldier } from './soldier.ts';
import { sound } from '../sound/sound.ts';
import { settle as smooth } from '../hall/round.ts';
import { stopShot, surfaceAt } from '../surface.ts';

/** `sunAt` dice cuánto sol da en un punto, de 0 a 1. `settle` lleva la marca de un tiro a la superficie que se ve, o dice que allí no hay ninguna. */
export const makeFight = (
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  kit: Kit,
  arena: Arena,
  sunAt: (p: Vec) => number,
  settle?: (from: Vec, p: Vec, normal: Vec) => { at: Vec; normal: Vec } | null,
) => {
  const CORPSE = 5,
    hands = makeHands(kit, camera),
    effects = makeEffects(scene, arena.boxes, arena.blocks);
  /** Dos cuerpos por rival: mientras uno sigue en el suelo, el otro ya ha vuelto. */
  const squad = new Map<number, { pair: [Soldier, Soldier]; on: 0 | 1; gone: [number, number]; fall: number }>();
  const crew = (id: number) => {
    let c = squad.get(id);
    if (!c) {
      const pair: [Soldier, Soldier] = [
        makeSoldier(kit, LOOKS[id % LOOKS.length]!),
        makeSoldier(kit, LOOKS[id % LOOKS.length]!),
      ];
      for (const s of pair) {
        s.root.visible = false;
        scene.add(s.root);
      }
      squad.set(id, (c = { pair, on: 0, gone: [0, 0], fall: 0 }));
    }
    return c;
  };
  /** Cartuchos por salir: las que se bombean los echan entonces, no al disparar. */
  let hulls: { who: number; weapon: Weapon; wait: number }[] = [];
  const a = new T.Vector3(),
    b = new T.Vector3(),
    dir = new T.Vector3(),
    side = new T.Vector3(),
    vel = new T.Vector3();
  let sun = 1,
    look = 0;

  /** Hacia la derecha de quien dispara, y algo hacia arriba. Usa `dir` y `side`. */
  const toss = (speed: number): T.Vector3 =>
    vel
      .copy(side)
      .multiplyScalar(speed + Math.random() * speed * 0.45)
      .addScaledVector(dir, -0.4)
      .setY(1.7 + Math.random() * 0.7);

  return {
    effects,
    hands,
    /** Partida nueva: fuera los cuerpos y las marcas de la anterior. */
    reset(): void {
      effects.reset();
      hulls = [];
      for (const c of squad.values()) {
        c.gone = [0, 0];
        for (const s of c.pair) s.root.visible = false;
      }
    },
    /** Para las pruebas en el navegador. */
    soldier(id: number): Soldier {
      const c = crew(id);
      return c.pair[c.on];
    },
    shot(n: Extract<Happening, { type: 'shot' }>, me: number): void {
      const { from, who, weapon } = n,
        mine = who === me,
        first = n.rays[0]!;
      let loud = 0;
      const bled = new Set<number>();
      dir.set(first.to[0] - from[0], first.to[1] - from[1], first.to[2] - from[2]).normalize();
      side.crossVectors(dir, camera.up).normalize();
      if (mine) {
        hands.shoot();
        hands.muzzle(a);
      } else {
        const c = crew(who),
          s = c.pair[c.on];
        s.shoot();
        s.muzzle(a);
      }
      effects.muzzle(a, dir, mine);
      for (const r of n.rays) {
        let { to, normal } = r;
        if (r.hit === null && !normal && !arena.sky) {
          const end = stopShot(from, to, arena.half);
          if (end) ({ to, normal } = end);
        }
        // La propia empieza algo más allá: pegada a la vista sería un tablón.
        b.set(...to);
        if (mine) vel.copy(a).lerp(b, Math.min(1, 2.5 / a.distanceTo(b)));
        effects.trace(mine ? vel : a, b);
        if (r.hit !== null) {
          if (r.hit !== me && !bled.has(r.hit)) {
            bled.add(r.hit);
            const c = crew(r.hit);
            c.pair[c.on].flinch(r.head);
            effects.blood(to, dir);
          }
        }
        // De los perdigones, los tres primeros levantan polvo y suenan; los demás solo dejan marca.
        else if (normal) {
          const s = to[1] > arena.top ? 'metal' : surfaceAt(arena.boxes, to, arena.blocks),
            quiet = loud++ >= 3,
            spot = settle ? settle(from, to, normal) : smooth(arena, to, normal);
          if (!spot) continue;
          effects.impact(spot.at, spot.normal, s, quiet);
          if (!quiet) sound.impact(to, s);
        }
      }
      const { pump } = LOOK[weapon];
      if (pump) {
        hulls.push({ who, weapon, wait: pump.wait });
        return;
      }
      if (mine) hands.eject(a);
      else crew(who).pair[crew(who).on].eject(a);
      effects.casing(a, toss(2.2), sound.casing, false);
    },
    /** Polvo de una caída. `force` va de 0 a 1. */
    land(at: Vec, force: number): void {
      if (surfaceAt(arena.boxes, at, arena.blocks) === 'concrete') effects.dust(at, force);
    },
    /** `at` da dónde está cada uno en este instante, entre dos pasos. */
    frame(
      fighters: Fighter[],
      me: number,
      at: (f: Fighter) => Vec,
      dt: number,
      yaw: number,
      pitch: number,
      speed: number,
      ground: boolean,
      dip: number,
    ): void {
      for (const f of fighters)
        if (f.id !== me) {
          const c = crew(f.id);
          // Se cae una sola vez, aunque siga muerto cuando se acabe la cuenta: sin vidas, en pausa o al final de la partida.
          if (f.dead) {
            if (!c.pair[c.on].fallen && c.pair[c.on].root.visible) {
              c.pair[c.on].die();
              c.gone[c.on] = CORPSE;
            }
          } else {
            if (c.gone[c.on]) {
              c.on = c.on ? 0 : 1;
              c.gone[c.on] = 0;
            }
            const s = c.pair[c.on];
            if (!s.root.visible || s.fallen) {
              s.rise();
              s.root.visible = true;
            }
          }
          if (f.body.ground) {
            if (c.fall < -6 && !f.dead) this.land(f.body.pos, Math.min(1, -c.fall / 18));
            c.fall = 0;
          } else c.fall = f.body.vel[1];
          c.pair.forEach((s, k) => {
            const mine = k === c.on;
            if (c.gone[k]) {
              c.gone[k] = Math.max(0, c.gone[k]! - dt);
              if (!c.gone[k] && !(mine && f.dead)) s.root.visible = false;
            }
            if (s.root.visible) s.frame(f, mine && !f.dead ? at(f) : null, dt);
          });
        }
      if ((look += dt) > 0.06) {
        look = 0;
        const p = camera.position;
        sun = sunAt([p.x, p.y - 0.2, p.z]);
      }
      hands.show(!fighters[me]!.dead);
      hands.wield(fighters[me]!.arms);
      hands.frame(dt, yaw, pitch, speed, ground, dip, sun);
      for (const h of hulls)
        if ((h.wait -= dt) <= 0) {
          // Si ha muerto o ha soltado el arma mientras tanto, no hay cartucho que echar.
          const f = fighters[h.who]!;
          if (f.dead || f.arms.held !== h.weapon) continue;
          dir.set(...facing(f.id === me ? yaw : f.look, 0));
          side.crossVectors(dir, camera.up).normalize();
          if (f.id === me) hands.eject(a);
          else crew(f.id).pair[crew(f.id).on].eject(a);
          effects.casing(a, toss(0.9), () => {}, true);
        }
      hulls = hulls.filter(h => h.wait > 0);
      effects.frame(dt);
    },
  };
};
