/** Lo que se ve de la pelea: reparte los avisos entre los rivales, los brazos y los efectos. */
import * as T from 'three';
import type { Fighter, Happening } from '../sim/game.ts';
import type { Arena, Vec } from '../sim/map.ts';
import type { Kit } from './assets.ts';
import { makeEffects } from './effects.ts';
import { makeHands } from './hands.ts';
import { makeSoldier } from './soldier.ts';
import type { Soldier } from './soldier.ts';
import { sound } from './sound.ts';
import { stopShot, surfaceAt } from './surface.ts';

/** `sunAt` dice cuánto sol da en un punto, de 0 a 1. */
export const makeFight = (scene: T.Scene, camera: T.PerspectiveCamera, kit: Kit, arena: Arena, sunAt: (p: Vec) => number) => {
  const COLORS = [0x3d8ad9, 0xe0561f, 0x7434d8, 0x1d9448], CORPSE = 5, hands = makeHands(kit, camera), effects = makeEffects(scene, arena.boxes);
  /** Dos cuerpos por rival: mientras uno sigue en el suelo, el otro ya ha vuelto. */
  const squad = new Map<number, { pair: [Soldier, Soldier]; on: 0 | 1; gone: [number, number]; fall: number }>();
  const crew = (id: number) => { let c = squad.get(id); if (!c) { const pair: [Soldier, Soldier] = [makeSoldier(kit, COLORS[id % COLORS.length]!), makeSoldier(kit, COLORS[id % COLORS.length]!)]; for (const s of pair) { s.root.visible = false; scene.add(s.root); } squad.set(id, c = { pair, on: 0, gone: [0, 0], fall: 0 }); } return c; };
  const a = new T.Vector3(), b = new T.Vector3(), dir = new T.Vector3(), side = new T.Vector3(), vel = new T.Vector3(); let sun = 1, look = 0;

  return {
    effects, hands,
    /** Partida nueva: fuera los cuerpos y las marcas de la anterior. */
    reset(): void { effects.reset(); for (const c of squad.values()) { c.gone = [0, 0]; for (const s of c.pair) s.root.visible = false; } },
    /** Para las pruebas en el navegador. */
    soldier(id: number): Soldier { const c = crew(id); return c.pair[c.on]; },
    shot(n: Extract<Happening, { type: 'shot' }>, me: number): void {
      const { from, who, weapon } = n, mine = who === me, first = n.rays[0]!; let loud = 0; const bled = new Set<number>();
      dir.set(first.to[0] - from[0], first.to[1] - from[1], first.to[2] - from[2]).normalize(); side.crossVectors(dir, camera.up).normalize();
      if (mine) { hands.shoot(); hands.muzzle(a); } else { const c = crew(who), s = c.pair[c.on]; s.shoot(); s.muzzle(a); }
      effects.muzzle(a, dir, mine);
      for (const r of n.rays) {
        let { to, normal } = r; if (r.hit === null && !normal) { const end = stopShot(from, to, arena.half); if (end) ({ to, normal } = end); }
        // La propia empieza algo más allá: pegada a la vista sería un tablón.
        b.set(...to); if (mine) vel.copy(a).lerp(b, Math.min(1, 2.5 / a.distanceTo(b))); effects.trace(mine ? vel : a, b);
        if (r.hit !== null) { if (r.hit !== me && !bled.has(r.hit)) { bled.add(r.hit); const c = crew(r.hit); c.pair[c.on].flinch(r.head); effects.blood(to, dir); } }
        // De los perdigones, los tres primeros levantan polvo y suenan; los demás solo dejan marca.
        else if (normal) { const s = to[1] > arena.top ? 'metal' : surfaceAt(arena.boxes, to), quiet = loud++ >= 3; effects.impact(to, normal, s, quiet); if (!quiet) sound.impact(to, s); }
      }
      if (mine) hands.eject(a); else a.addScaledVector(dir, -.1);
      effects.casing(a, vel.copy(side).multiplyScalar(2.2 + Math.random()).addScaledVector(dir, -.4).setY(1.7 + Math.random() * .7), weapon === 'shotgun' ? () => {} : sound.casing);
    },
    /** Polvo de una caída. `force` va de 0 a 1. */
    land(at: Vec, force: number): void { if (surfaceAt(arena.boxes, at) === 'concrete') effects.dust(at, force); },
    /** `at` da dónde está cada uno en este instante, entre dos pasos. */
    frame(fighters: Fighter[], me: number, at: (f: Fighter) => Vec, dt: number, yaw: number, pitch: number, speed: number, ground: boolean, dip: number): void {
      for (const f of fighters) if (f.id !== me) {
        const c = crew(f.id);
        if (f.dead) { if (!c.gone[c.on] && c.pair[c.on].root.visible) { c.pair[c.on].die(); c.gone[c.on] = CORPSE; } }
        else { if (c.gone[c.on]) { c.on = c.on ? 0 : 1; c.gone[c.on] = 0; } const s = c.pair[c.on]; if (!s.root.visible || s.fallen) { s.rise(); s.root.visible = true; } }
        if (f.body.ground) { if (c.fall < -6 && !f.dead) this.land(f.body.pos, Math.min(1, -c.fall / 18)); c.fall = 0; } else c.fall = f.body.vel[1];
        c.pair.forEach((s, k) => { const mine = k === c.on; if (c.gone[k]) { c.gone[k] = Math.max(0, c.gone[k]! - dt); if (!c.gone[k] && !(mine && f.dead)) s.root.visible = false; } if (s.root.visible) s.frame(f, mine && !f.dead ? at(f) : null, dt); });
      }
      if ((look += dt) > .06) { look = 0; const p = camera.position; sun = sunAt([p.x, p.y - .2, p.z]); }
      hands.show(!fighters[me]!.dead); hands.wield(fighters[me]!.arms); hands.frame(dt, yaw, pitch, speed, ground, dip, sun); effects.frame(dt);
    },
  };
};
